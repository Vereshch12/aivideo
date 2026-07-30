/**
 * Load Balancer для распределения задач между GPU серверами
 * Учитывает загрузку, приоритет, доступность моделей
 */
import GpuServer, { IGpuServer } from '../models/GpuServer';
import { Types } from 'mongoose';
import { logger } from '../shared/logger/logger';
import axios from 'axios';
import sshTunnelService from './sshTunnelService';
import { appConfig } from '../shared/config/app.config';

// Тип для сервера из БД с _id
type GpuServerWithId = IGpuServer & { _id: Types.ObjectId | string };

export interface TaskRequest {
	model: string; // 'local', 'image', 'text'
	prompt: string;
	parameters?: Record<string, unknown>;
	userId?: string;
	timeout?: number;
}

export interface SelectedServer {
	server: GpuServerWithId;
	proxyUrl: string; // URL для прокси (если нужен SSH туннель)
	estimatedWaitTime?: number; // Ожидаемое время ожидания в очереди (мс)
}

export interface QueueInfo {
	queueLength: number;
	estimatedWaitTime: number; // в миллисекундах
	availableServers: number;
	busyServers: number;
}

class GpuLoadBalancer {
	/**
	 * Выбор лучшего сервера для задачи
	 */
	async selectBestServer(task: TaskRequest): Promise<SelectedServer | null> {
		try {
			// ПРОВЕРКА: Если GPU отключен, не используем GPU серверы
			if (appConfig.gpuServers.disabled) {
				logger.warn('⚠️ GPU functionality is disabled - cannot select GPU server');
				return null;
			}
			
			logger.info('🔍 Selecting best server for task', {
				model: task.model,
				userId: task.userId,
			});
			
			// Сначала получаем ВСЕ серверы для диагностики
			const allServers = await GpuServer.find({}).lean();
			logger.info('📊 All servers in database (for debugging)', {
				total: allServers.length,
				servers: allServers.map((s: any) => ({
					id: String(s._id),
					host: s.host,
					isActive: s.isActive,
					isPaused: s.isPaused,
					isHealthy: s.load?.isHealthy,
					lastDeployStatus: s.lastDeployStatus,
					enabledModels: s.enabledModels || [],
					hasEnabledModels: !!(s.enabledModels && s.enabledModels.length > 0),
				})),
			});
			
			// Получаем все активные, не на паузе, здоровые серверы с нужной моделью
			// Для модели 'local' ищем серверы с любыми включенными моделями (image или text)
			// так как 'local' используется для генерации, но не в списке моделей для выбора
			const query: any = {
				isActive: true,
				// isPaused должен быть не true (то есть false, undefined, или null)
				isPaused: { $ne: true },
				// load.isHealthy должен быть не false (то есть true или undefined)
				'load.isHealthy': { $ne: false },
				lastDeployStatus: 'success',
				// В продакшене ВСЕГДА исключаем тестовые серверы
				// В разработке тоже исключаем по умолчанию (тестовые только для локального тестирования)
				isTest: { $ne: true },
			};
			
			if (task.model === 'local') {
				// Для 'local' ищем серверы с любыми включенными моделями
				query.enabledModels = { $exists: true, $ne: [] };
			} else {
				// Для других моделей ищем точное совпадение
				query.enabledModels = { $in: [task.model] };
			}
			
			logger.info('🔍 MongoDB query for servers', {
				model: task.model,
				query: JSON.stringify(query, null, 2),
			});
			
			const availableServers = await GpuServer.find(query).lean();

			logger.info('📊 Found servers matching query', {
				totalFound: availableServers.length,
				model: task.model,
				servers: availableServers.map((s: any) => ({
					id: String(s._id),
					host: s.host,
					enabledModels: s.enabledModels || [],
					isActive: s.isActive,
					isPaused: s.isPaused,
					isHealthy: s.load?.isHealthy,
					lastDeployStatus: s.lastDeployStatus,
					load: s.load || {},
				})),
			});
			
			// Если не найдено серверов, проверяем почему
			if (availableServers.length === 0 && allServers.length > 0) {
				// Проверяем каждый критерий отдельно (исключаем тестовые серверы)
				const activeServers = await GpuServer.find({ 
					isActive: true,
					isTest: { $ne: true }
				}).lean();
				const notPausedServers = await GpuServer.find({ 
					isActive: true, 
					isPaused: { $ne: true },
					isTest: { $ne: true }
				}).lean();
				const healthyServers = await GpuServer.find({ 
					isActive: true, 
					isPaused: { $ne: true },
					'load.isHealthy': { $ne: false },
					isTest: { $ne: true }
				}).lean();
				const deployedServers = await GpuServer.find({ 
					isActive: true, 
					isPaused: { $ne: true },
					'load.isHealthy': { $ne: false }, 
					lastDeployStatus: 'success',
					isTest: { $ne: true }
				}).lean();
				const withModelsServers = await GpuServer.find({ 
					isActive: true, 
					isPaused: { $ne: true },
					'load.isHealthy': { $ne: false }, 
					lastDeployStatus: 'success',
					enabledModels: { $exists: true, $ne: [] },
					isTest: { $ne: true }
				}).lean();
				
				logger.warn('⚠️ Server filtering breakdown', {
					total: allServers.length,
					active: activeServers.length,
					notPaused: notPausedServers.length,
					healthy: healthyServers.length,
					deployed: deployedServers.length,
					withModels: withModelsServers.length,
					details: allServers.map((s: any) => ({
						id: String(s._id),
						host: s.host,
						passesActive: s.isActive === true,
						passesNotPaused: s.isPaused === false || s.isPaused === undefined,
						passesHealthy: s.load?.isHealthy !== false,
						passesDeployed: s.lastDeployStatus === 'success',
						passesModels: !!(s.enabledModels && s.enabledModels.length > 0),
						enabledModels: s.enabledModels || [],
						lastDeployStatus: s.lastDeployStatus,
						isActive: s.isActive,
						isPaused: s.isPaused,
						load: s.load || {},
					})),
				});
			}

			if (availableServers.length === 0) {
				logger.warn('⚠️ No available servers found', {
					model: task.model,
					reason: 'No servers match criteria (isActive=true, isPaused=false, isHealthy!=false, enabledModels includes model, lastDeployStatus=success)',
				});
				return null;
			}

			// Фильтруем серверы, у которых есть свободное место
			const serversWithCapacity = availableServers
				.map((server) => {
					const serverTyped = server as unknown as GpuServerWithId;
					const load = serverTyped.load || {
						activeTasks: 0,
						maxConcurrentTasks: 1,
						isHealthy: true,
					};
					
					// Вычисляем свободные слоты
					const freeSlots = Math.max(0, (load.maxConcurrentTasks || 1) - (load.activeTasks || 0));
					
					return {
						server: serverTyped,
						freeSlots,
						priority: serverTyped.priority || 0,
						gpuMemory: serverTyped.specs?.gpuMemory || 0,
						currentUtilization: load.currentGpuUtilization || 0,
						averageTaskDuration: load.averageTaskDuration || 300000, // 5 минут по умолчанию
					};
				})
				.filter((s) => s.freeSlots > 0); // Только серверы со свободным местом

			logger.info('📊 Servers with capacity', {
				total: serversWithCapacity.length,
				servers: serversWithCapacity.map(s => ({
					host: s.server.host,
					freeSlots: s.freeSlots,
					maxConcurrentTasks: s.server.load?.maxConcurrentTasks || 1,
					activeTasks: s.server.load?.activeTasks || 0,
				})),
			});

			if (serversWithCapacity.length === 0) {
				logger.warn('⚠️ All servers are at full capacity', {
					model: task.model,
					totalServers: availableServers.length,
				});
				return null; // Все серверы заняты
			}

			// Сортируем по приоритету (свободные слоты, мощность GPU, загрузка)
			serversWithCapacity.sort((a, b) => {
				// 1. Приоритет по количеству свободных слотов (больше = лучше)
				if (b.freeSlots !== a.freeSlots) {
					return b.freeSlots - a.freeSlots;
				}
				
				// 2. Приоритет по мощности GPU (больше памяти = лучше)
				if (b.gpuMemory !== a.gpuMemory) {
					return b.gpuMemory - a.gpuMemory;
				}
				
				// 3. Приоритет по загрузке GPU (меньше загрузка = лучше)
				if (a.currentUtilization !== b.currentUtilization) {
					return a.currentUtilization - b.currentUtilization;
				}
				
				// 4. Приоритет по приоритету сервера (меньше = выше приоритет)
				return a.priority - b.priority;
			});

			const selected = serversWithCapacity[0];
			
			// Вычисляем ожидаемое время ожидания (на основе средней длительности задач и очереди)
			const queueLength = selected.server.load?.queueLength || 0;
			const estimatedWaitTime = queueLength * selected.averageTaskDuration;

			// Создаем SSH туннель для доступа к серверу
			let proxyUrl: string;
			try {
				proxyUrl = await sshTunnelService.getTunnel(
					String(selected.server._id),
					selected.server.host,
					selected.server.port,
					selected.server.username,
					selected.server.password,
					8000 // Порт Python API на удаленном сервере
				);
				logger.info('SSH tunnel created for server', {
					serverId: String(selected.server._id),
					host: selected.server.host,
					proxyUrl,
				});
			} catch (error) {
				logger.error('Failed to create SSH tunnel, trying direct connection', {
					serverId: String(selected.server._id),
					host: selected.server.host,
					error: (error as Error).message,
				});
				// Fallback на прямой доступ (может не работать, но попробуем)
				proxyUrl = `http://${selected.server.host}:8000`;
			}

			logger.info('Server selected for task', {
				serverId: String(selected.server._id),
				host: selected.server.host,
				model: task.model,
				freeSlots: selected.freeSlots,
				estimatedWaitTime,
				proxyUrl,
			});

			return {
				server: selected.server,
				proxyUrl,
				estimatedWaitTime,
			};
		} catch (error) {
			logger.error('Error selecting server', error as Error);
			return null;
		}
	}

	/**
	 * Увеличение счетчика активных задач на сервере
	 */
	async incrementActiveTasks(serverId: string): Promise<void> {
		try {
			await GpuServer.updateOne(
				{ _id: serverId },
				{ $inc: { 'load.activeTasks': 1 } }
			);
		} catch (error) {
			logger.error('Error incrementing active tasks', error as Error, { serverId });
		}
	}

	/**
	 * Уменьшение счетчика активных задач на сервере
	 */
	async decrementActiveTasks(serverId: string): Promise<void> {
		try {
			await GpuServer.updateOne(
				{ _id: serverId },
				{ 
					$inc: { 'load.activeTasks': -1 },
					$set: { 'load.lastHealthCheck': new Date() },
				}
			);
		} catch (error) {
			logger.error('Error decrementing active tasks', error as Error, { serverId });
		}
	}

	/**
	 * Обновление максимального количества параллельных задач на сервере
	 */
	async updateMaxConcurrentTasks(serverId: string, maxTasks: number): Promise<void> {
		try {
			await GpuServer.updateOne(
				{ _id: serverId },
				{ $set: { 'load.maxConcurrentTasks': maxTasks } }
			);
		} catch (error) {
			logger.error('Error updating max concurrent tasks', error as Error, { serverId });
		}
	}

	/**
	 * Оценка времени ожидания в очереди
	 */
	async estimateWaitTime(model: string): Promise<QueueInfo> {
		try {
			// Для модели 'local' ищем серверы с любыми включенными моделями
			const query: any = {
				isActive: true,
				// isPaused должен быть не true (то есть false, undefined, или null)
				isPaused: { $ne: true },
				// load.isHealthy должен быть не false (то есть true или undefined)
				'load.isHealthy': { $ne: false },
				lastDeployStatus: 'success',
				// В продакшене ВСЕГДА исключаем тестовые серверы
				isTest: { $ne: true },
			};
			
			if (model === 'local') {
				query.enabledModels = { $exists: true, $ne: [] };
			} else {
				query.enabledModels = { $in: [model] };
			}
			
			const availableServers = await GpuServer.find(query).lean();

			const busyServers = availableServers.filter(
				(s) => (s.load?.activeTasks || 0) >= (s.load?.maxConcurrentTasks || 1)
			);

			const freeServers = availableServers.filter(
				(s) => (s.load?.activeTasks || 0) < (s.load?.maxConcurrentTasks || 1)
			);

			// Вычисляем общую длину очереди
			const totalQueueLength = availableServers.reduce(
				(sum, s) => sum + (s.load?.queueLength || 0),
				0
			);

			// Оценка времени ожидания на основе средней длительности задач
			const averageTaskDuration = availableServers.reduce(
				(sum, s) => sum + (s.load?.averageTaskDuration || 300000),
				0
			) / Math.max(1, availableServers.length);

			const estimatedWaitTime = totalQueueLength * averageTaskDuration;

			return {
				queueLength: totalQueueLength,
				estimatedWaitTime,
				availableServers: freeServers.length,
				busyServers: busyServers.length,
			};
		} catch (error) {
			logger.error('Error estimating wait time', error as Error);
			return {
				queueLength: 0,
				estimatedWaitTime: 0,
				availableServers: 0,
				busyServers: 0,
			};
		}
	}

	/**
	 * Проверка здоровья сервера
	 */
	async healthCheck(server: GpuServerWithId): Promise<boolean> {
		try {
			const url = `http://${server.host}:8000/health`;
			const response = await axios.get(url, {
				timeout: 5000,
			});
			
			const isHealthy = response.data?.status === 'healthy';
			
			// Обновляем статус здоровья в БД
			await GpuServer.updateOne(
				{ _id: server._id },
				{
					$set: {
						'load.isHealthy': isHealthy,
						'load.lastHealthCheck': new Date(),
					},
				}
			);
			
			return isHealthy;
		} catch (error) {
			logger.warn('Server health check failed', {
				serverId: String(server._id),
				host: server.host,
				error: (error as Error).message,
			});
			
			// Помечаем сервер как нездоровый
			await GpuServer.updateOne(
				{ _id: server._id },
				{
					$set: {
						'load.isHealthy': false,
						'load.lastHealthCheck': new Date(),
					},
				}
			);
			
			return false;
		}
	}

	/**
	 * Автоматическое определение максимальной производительности сервера
	 */
	async autoDetectCapacity(serverId: string): Promise<void> {
		try {
			const serverDoc = await GpuServer.findById(serverId).lean();
			if (!serverDoc || Array.isArray(serverDoc)) {
				return;
			}
			
			const server = serverDoc as unknown as GpuServerWithId;
			if (!server.specs?.gpuMemory) {
				return;
			}

			const gpuMemory = server.specs.gpuMemory;
			// Минимум 8GB на задачу
			const maxConcurrentTasks = Math.floor(gpuMemory / 8);

			await this.updateMaxConcurrentTasks(
				serverId,
				Math.max(1, maxConcurrentTasks)
			);

			logger.info('Auto-detected server capacity', {
				serverId,
				gpuMemory,
				maxConcurrentTasks: Math.max(1, maxConcurrentTasks),
			});
		} catch (error) {
			logger.error('Error auto-detecting capacity', error as Error, { serverId });
		}
	}
}

export default new GpuLoadBalancer();

