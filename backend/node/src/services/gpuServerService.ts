/**
 * Сервис для работы с GPU серверами пользователей
 */
import GpuServer, { IGpuServer } from '../models/GpuServer';
import { logger } from '../shared/logger/logger';
import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import { resolve } from 'path';
import { Types } from 'mongoose';

const execAsync = promisify(exec);

interface ServerCheckResult {
	success: boolean;
	suitable: boolean;
	specs?: {
		gpuName?: string;
		gpuMemory?: number;
		cudaVersion?: string;
		pythonVersion?: string;
		os?: string;
		totalMemory?: number;
		availableMemory?: number;
		cpuCores?: number;
	};
	error?: string;
}

interface ServerCapacity {
	maxConcurrentTasks: number;
	availableModels: Array<{
		id: string;
		name: string;
		estimatedMemory: number; // GB
		maxInstances: number;
	}>;
}

/**
 * Проверка доступности сервера и получение характеристик
 */
export async function checkServer(
	host: string,
	port: number,
	username: string,
	password: string,
	sudoPassword?: string
): Promise<ServerCheckResult> {
	try {
		// Встроенный скрипт проверки (выполняется на удаленном сервере)
		const checkScript = `bash -c '
set -e

# GPU информация
GPU_NAME=""
GPU_MEMORY=0
CUDA_VERSION=""

if command -v nvidia-smi &> /dev/null; then
    GPU_NAME=$(nvidia-smi --query-gpu=name --format=csv,noheader 2>/dev/null | head -1 | xargs || echo "")
    GPU_MEMORY_MB=$(nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits 2>/dev/null | head -1 | xargs || echo "0")
    GPU_MEMORY=$((GPU_MEMORY_MB / 1024))
    CUDA_VERSION=$(nvidia-smi --query-gpu=cuda_version --format=csv,noheader 2>/dev/null | head -1 | xargs || echo "")
fi

# Python версия
PYTHON_VERSION=""
if command -v python3 &> /dev/null; then
    PYTHON_VERSION=$(python3 --version 2>&1 | awk "{print \\\$2}" | head -1 || echo "")
fi

# OS информация
OS=""
if [ -f /etc/os-release ]; then
    OS=$(grep PRETTY_NAME /etc/os-release | cut -d\\" -f2 || echo "")
fi

# Общая память
TOTAL_MEMORY=0
AVAILABLE_MEMORY=0
if command -v free &> /dev/null; then
    TOTAL_MEMORY=$(free -g 2>/dev/null | awk "/^Mem:/{print \\\$2}" || echo "0")
    AVAILABLE_MEMORY=$(free -g 2>/dev/null | awk "/^Mem:/{print \\\$7}" || echo "0")
fi

# CPU ядра
CPU_CORES=$(nproc 2>/dev/null || echo "0")

# Проверка пригодности
SUITABLE="false"
if [ -n "$GPU_NAME" ] && [ "$GPU_MEMORY" -ge 8 ]; then
    SUITABLE="true"
fi

# Вывод JSON
echo "{\\"success\\":true,\\"suitable\\":$SUITABLE,\\"specs\\":{\\"gpuName\\":\\"$GPU_NAME\\",\\"gpuMemory\\":$GPU_MEMORY,\\"cudaVersion\\":\\"$CUDA_VERSION\\",\\"pythonVersion\\":\\"$PYTHON_VERSION\\",\\"os\\":\\"$OS\\",\\"totalMemory\\":$TOTAL_MEMORY,\\"availableMemory\\":$AVAILABLE_MEMORY,\\"cpuCores\\":$CPU_CORES}}"
'`;

		// Выполняем проверку через SSH
		const sshCommand = `sshpass -p ${JSON.stringify(password)} ssh -o StrictHostKeyChecking=no -o ConnectTimeout=10 -p ${port} ${username}@${host} ${checkScript}`;
		
		const { stdout, stderr } = await execAsync(sshCommand).catch((error: any) => {
			logger.warn('SSH command failed', { error: error.message, stderr: error.stderr?.substring(0, 200) });
			return { stdout: '', stderr: error.stderr || error.message };
		});

		// Игнорируем предупреждения SSH о добавлении ключа
		if (stderr && !stderr.includes('Warning: Permanently added')) {
			if (stderr.includes('Connection refused') || stderr.includes('Connection timed out') || stderr.includes('Permission denied')) {
				return {
					success: false,
					suitable: false,
					error: 'Cannot connect to server. Please check host, port, username and password.',
				};
			}
		}

		// Парсим JSON результат
		const jsonMatch = stdout.match(/\{[\s\S]*\}/);
		if (!jsonMatch) {
			logger.error('No JSON found in server check output', { stdout: stdout.substring(0, 500) });
			return {
				success: false,
				suitable: false,
				error: 'Failed to get server information. Please ensure the server has GPU and required tools.',
			};
		}

		try {
			const result = JSON.parse(jsonMatch[0]);
			return result;
		} catch (parseError) {
			logger.error('Failed to parse server check result', parseError as Error, { json: jsonMatch[0] });
			return {
				success: false,
				suitable: false,
				error: 'Failed to parse server information',
			};
		}
	} catch (error) {
		logger.error('Server check failed', error as Error);
		return {
			success: false,
			suitable: false,
			error: (error as Error).message || 'Unknown error during server check',
		};
	}
}

/**
 * Расчет производительности сервера и доступных моделей
 */
export function calculateServerCapacity(specs: ServerCheckResult['specs']): ServerCapacity {
	if (!specs || !specs.gpuMemory) {
		return {
			maxConcurrentTasks: 0,
			availableModels: [],
		};
	}

	const gpuMemory = specs.gpuMemory;
	const availableModels: ServerCapacity['availableModels'] = [];

	// Текущая модель - видео генерация (требует много памяти)
	// В будущем будут добавлены другие модели
	const videoModel = {
		id: 'local',
		name: 'Video Generation (AnimateDiff)',
		estimatedMemory: 16, // GB
	};

	const imageModel = {
		id: 'image',
		name: 'Image Generation (Stable Diffusion)',
		estimatedMemory: 6, // GB
	};

	const textModel = {
		id: 'text',
		name: 'Text Generation (Mistral-7B LLM)',
		estimatedMemory: 5, // GB (with 4-bit quantization)
	};

	// Подсчет доступных комбинаций
	if (gpuMemory >= videoModel.estimatedMemory) {
		const maxVideo = Math.floor(gpuMemory / videoModel.estimatedMemory);
		availableModels.push({
			...videoModel,
			maxInstances: maxVideo,
		});
	}

	if (gpuMemory >= imageModel.estimatedMemory) {
		const maxImage = Math.floor(gpuMemory / imageModel.estimatedMemory);
		availableModels.push({
			...imageModel,
			maxInstances: maxImage,
		});
	}

	if (gpuMemory >= textModel.estimatedMemory) {
		const maxText = Math.floor(gpuMemory / textModel.estimatedMemory);
		availableModels.push({
			...textModel,
			maxInstances: maxText,
		});
	}

	// Максимальное количество параллельных задач
	const maxConcurrentTasks = Math.floor(gpuMemory / 8); // Минимум 8GB на задачу

	return {
		maxConcurrentTasks: Math.max(1, maxConcurrentTasks),
		availableModels,
	};
}

/**
 * Добавление GPU сервера пользователя
 */
export async function addUserGpuServer(
	userId: string,
	data: {
		name: string;
		host: string;
		port: number;
		username: string;
		password: string;
		sudoPassword?: string;
		selectedModels?: string[];
	}
): Promise<IGpuServer> {
	try {
		// Проверяем и преобразуем userId в ObjectId
		let userIdObjectId: Types.ObjectId;
		try {
			if (!Types.ObjectId.isValid(userId)) {
				throw new Error('Invalid user ID format');
			}
			userIdObjectId = new Types.ObjectId(userId);
		} catch (error) {
			logger.error('Invalid userId format', { userId, error: (error as Error).message });
			throw new Error('Invalid user ID format');
		}

		// Нормализуем host (убираем пробелы, приводим к нижнему регистру для сравнения)
		const normalizedHost = data.host.trim().toLowerCase();
		
		// Проверка на дубликат: сервер с таким же host+port+username уже существует (у любого пользователя или у текущего)
		const existingServer = await GpuServer.findOne({
			host: { $regex: new RegExp(`^${normalizedHost.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
			port: data.port,
			username: data.username.trim(),
			isActive: true, // Проверяем только активные серверы
		});

		if (existingServer) {
			// Проверяем, это сервер того же пользователя или другого
			if (String(existingServer.userId) === userId) {
				throw new Error('This server is already added to your account');
			} else {
				throw new Error('This server is already registered by another user');
			}
		}

		// Проверяем лимит серверов на пользователя (защита от злоупотребления)
		const existingServers = await GpuServer.countDocuments({ userId: userIdObjectId, isActive: true });
		const MAX_SERVERS_PER_USER = 10; // Максимум 10 серверов на пользователя
		if (existingServers >= MAX_SERVERS_PER_USER) {
			throw new Error(`You can add maximum ${MAX_SERVERS_PER_USER} servers. Please deactivate or remove some servers first.`);
		}

		const priority = existingServers; // Приоритет = количество существующих серверов

		const server = new GpuServer({
			userId: userIdObjectId,
			name: data.name.trim(),
			host: normalizedHost,
			port: data.port,
			username: data.username.trim(),
			password: data.password,
			sudoPassword: data.sudoPassword || data.password,
			isActive: true,
			isPaused: false,
			isTest: false,
			priority,
			enabledModels: data.selectedModels || [],
			load: {
				activeTasks: 0,
				maxConcurrentTasks: 1, // Будет обновлено после деплоя
				isHealthy: true,
				queueLength: 0,
			},
			lastDeployStatus: 'pending',
		});

		await server.save();

		return server;
	} catch (error: any) {
		// Логируем ошибку для отладки
		logger.error('Error in addUserGpuServer', error as Error, {
			userId,
			host: data.host,
			port: data.port,
			errorName: error.name,
			errorMessage: error.message,
		});

		// Если это ошибка валидации MongoDB, преобразуем в понятное сообщение
		if (error.name === 'ValidationError') {
			const messages = Object.values(error.errors || {}).map((e: any) => e.message).join(', ');
			throw new Error(`Validation error: ${messages}`);
		}

		// Если это ошибка дубликата MongoDB
		if (error.code === 11000 || error.name === 'MongoServerError') {
			throw new Error('This server is already registered');
		}

		// Пробрасываем остальные ошибки как есть
		throw error;
	}
}

/**
 * Получение списка серверов пользователя
 */
export async function getUserGpuServers(userId: string): Promise<any[]> {
	const servers = await GpuServer.find({ userId, isActive: true })
		.sort({ priority: 1, createdAt: 1 })
		.lean();
	return servers as any[];
}

/**
 * Получение информации о сервере пользователя
 */
export async function getUserGpuServer(serverId: string, userId: string): Promise<any | null> {
	const server = await GpuServer.findOne({ _id: serverId, userId, isActive: true }).lean();
	return server as any || null;
}

/**
 * Обновление статуса деплоя сервера
 */
export async function updateServerDeployStatus(
	serverId: string,
	status: 'success' | 'failed' | 'pending',
	error?: string
): Promise<void> {
	await GpuServer.updateOne(
		{ _id: serverId },
		{
			lastDeployStatus: status,
			lastDeployAt: new Date(),
			lastDeployError: error,
		}
	);
}

/**
 * Реальный деплой на GPU сервер
 */
export async function deployToServer(
	serverId: string,
	userId: string
): Promise<{ success: boolean; error?: string; output?: string }> {
	try {
		// Получаем сервер с явным типом
		const serverDoc = await GpuServer.findOne({ _id: serverId, userId, isActive: true }).lean();
		if (!serverDoc || Array.isArray(serverDoc)) {
			return { success: false, error: 'Server not found' };
		}
		const server = serverDoc as unknown as IGpuServer & { _id: any };

		// Сохраняем данные сервера в локальные переменные для использования в обработчиках
		const serverHost = server.host;
		const serverPort = server.port;
		const serverUsername = server.username;
		const serverPassword = server.password;
		const serverSudoPassword = server.sudoPassword || server.password;
		const serverName = server.name || 'GPU Server';

		// Обновляем статус на pending
		await updateServerDeployStatus(serverId, 'pending');

		// Путь к скрипту деплоя
		// В контейнере Docker рабочая директория /app, скрипты монтируются через volume
		let deployScriptPath = resolve(process.cwd(), 'deploy/scripts/deploy-gpu-server.sh');
		
		// Проверяем существование скрипта и альтернативные пути
		const fs = require('fs');
		if (!fs.existsSync(deployScriptPath)) {
			// Пробуем альтернативные пути
			const alternativePaths = [
				'/app/deploy/scripts/deploy-gpu-server.sh',
				resolve('/app', 'deploy/scripts/deploy-gpu-server.sh'),
				resolve(process.cwd(), '../deploy/scripts/deploy-gpu-server.sh'),
			];
			
			let found = false;
			for (const altPath of alternativePaths) {
				if (fs.existsSync(altPath)) {
					deployScriptPath = altPath;
					found = true;
					logger.info('Deployment script found at alternative path', { deployScriptPath });
					break;
				}
			}
			
			if (!found) {
				logger.error('Deployment script not found', { 
					deployScriptPath, 
					cwd: process.cwd(),
					checkedPaths: alternativePaths,
				});
				return { success: false, error: `Deployment script not found. Checked: ${deployScriptPath}` };
			}
		}
		
		// Проверяем права на выполнение скрипта
		try {
			const stats = fs.statSync(deployScriptPath);
			if (!stats.isFile()) {
				logger.error('Deployment script is not a file', { deployScriptPath });
				return { success: false, error: `Deployment script is not a file: ${deployScriptPath}` };
			}
		} catch (err) {
			logger.error('Error accessing deployment script', { deployScriptPath, error: (err as Error).message });
			return { success: false, error: `Cannot access deployment script: ${deployScriptPath}` };
		}

		logger.info('Starting deployment', { serverId, host: serverHost, scriptPath: deployScriptPath });

		// Запускаем деплой через spawn для лучшего контроля (асинхронно, чтобы не блокировать)
		const deployProcess = spawn('bash', [
			deployScriptPath,
			serverHost,
			String(serverPort),
			serverUsername,
			serverPassword,
			serverSudoPassword,
			serverName,
		], {
			cwd: process.cwd(),
			env: { 
				...process.env,
				// Передаем путь к Python коду явно
				PYTHON_CODE_PATH: '/app/backend/python',
			},
			stdio: ['ignore', 'pipe', 'pipe'],
		});

		let stdout = '';
		let stderr = '';

		deployProcess.stdout?.on('data', (data) => {
			const output = data.toString();
			stdout += output;
			// Логируем важные моменты деплоя
			if (output.includes('✅') || output.includes('❌') || output.includes('⚠️')) {
				logger.info('Deployment output', { serverId, host: serverHost, line: output.trim() });
			}
		});

		deployProcess.stderr?.on('data', (data) => {
			const output = data.toString();
			stderr += output;
			// Логируем ошибки сразу
			logger.warn('Deployment stderr', { serverId, host: serverHost, line: output.trim() });
		});

		// Обрабатываем завершение процесса (асинхронно)
		deployProcess.on('close', async (code) => {
			// Логируем полный вывод для отладки
			logger.info('Deployment process finished', { 
				serverId, 
				host: serverHost, 
				exitCode: code,
				stdoutLength: stdout.length,
				stderrLength: stderr.length,
			});
			
			if (code === 0) {
				logger.info('Deployment completed successfully', { serverId, host: serverHost });
				await updateServerDeployStatus(serverId, 'success');
				
				// Обновляем характеристики сервера если доступны
				try {
					const checkResult = await checkServer(
						serverHost,
						serverPort,
						serverUsername,
						serverPassword,
						serverSudoPassword
					);
					
					if (checkResult.success && checkResult.specs) {
						await GpuServer.updateOne(
							{ _id: serverId },
							{ specs: checkResult.specs }
						);
						
						// Автоматически определяем максимальную производительность
						const gpuLoadBalancer = await import('./gpuLoadBalancer');
						await gpuLoadBalancer.default.autoDetectCapacity(serverId);
					}
				} catch (checkError) {
					logger.warn('Failed to update server specs after deployment', {
						serverId,
						error: (checkError as Error).message,
					});
				}
			} else {
				// Логируем последние строки вывода для отладки
				const lastStdout = stdout.split('\n').slice(-10).join('\n');
				const lastStderr = stderr.split('\n').slice(-10).join('\n');
				
				logger.error('Deployment failed', { 
					serverId, 
					host: serverHost, 
					exitCode: code,
					lastStdout,
					lastStderr,
					fullStderr: stderr.substring(0, 1000),
				});
				
				// Сохраняем более подробную информацию об ошибке
				const errorMessage = stderr || stdout || `Deployment failed with exit code ${code}`;
				await updateServerDeployStatus(serverId, 'failed', errorMessage.substring(0, 1000));
			}
		});

		deployProcess.on('error', async (error) => {
			logger.error('Deployment process error', {
				serverId,
				host: serverHost,
				error: error.message,
			});
			await updateServerDeployStatus(serverId, 'failed', error.message);
		});

		// Возвращаем успех сразу, деплой идет в фоне
		return { success: true };
	} catch (error) {
		logger.error('Deployment error', {
			serverId,
			error: (error as Error).message,
		});
		await updateServerDeployStatus(serverId, 'failed', (error as Error).message);
		return { success: false, error: (error as Error).message };
	}
}

/**
 * Активация/деактивация сервера
 */
export async function toggleServerStatus(
	serverId: string,
	userId: string,
	isActive: boolean
): Promise<void> {
	await GpuServer.updateOne(
		{ _id: serverId, userId },
		{ isActive }
	);
}

/**
 * Постановка сервера на паузу / снятие с паузы
 */
export async function toggleServerPause(
	serverId: string,
	userId: string,
	isPaused: boolean
): Promise<void> {
	await GpuServer.updateOne(
		{ _id: serverId, userId },
		{ isPaused }
	);
	logger.info('Server pause toggled', { serverId, userId, isPaused });
}

/**
 * Обновление включенных моделей на сервере
 */
export async function updateServerModels(
	serverId: string,
	userId: string,
	enabledModels: string[]
): Promise<void> {
	logger.info('Updating server models', { serverId, userId, enabledModels });
	
	// Проверяем, что сервер существует и принадлежит пользователю
	const server = await GpuServer.findOne({ _id: serverId, userId }).lean();
	if (!server) {
		logger.error('Server not found or access denied', { serverId, userId });
		throw new Error('Server not found or access denied');
	}
	
	await GpuServer.updateOne(
		{ _id: serverId, userId },
		{ enabledModels }
	);
	
	logger.info('✅ Server models updated successfully', { serverId, userId, enabledModels });
}

/**
 * Деактивация и очистка сервера
 * Удаляет сервер из базы и очищает все установленное на нем
 */
export async function deactivateAndCleanupServer(
	serverId: string,
	userId: string
): Promise<{ success: boolean; error?: string }> {
	try {
		const serverDoc = await GpuServer.findOne({ _id: serverId, userId }).lean();
		if (!serverDoc || Array.isArray(serverDoc)) {
			return { success: false, error: 'Server not found' };
		}
		const server = serverDoc as unknown as IGpuServer & { _id: any };

		const serverHost = server.host;
		const serverPort = server.port;
		const serverUsername = server.username;
		const serverPassword = server.password;
		const serverSudoPassword = server.sudoPassword || server.password;

		// Выполняем очистку на сервере через SSH
		const cleanupScript = `
			set -e
			
			# Останавливаем процесс на порту 8000
			if command -v lsof >/dev/null 2>&1; then
				PID=$(lsof -ti:8000 2>/dev/null || echo "")
				if [ -n "$PID" ]; then
					echo "Stopping process on port 8000 (PID: $PID)..."
					kill "$PID" 2>/dev/null || sudo kill "$PID" 2>/dev/null || true
					sleep 2
					if ps -p "$PID" >/dev/null 2>&1; then
						kill -9 "$PID" 2>/dev/null || sudo kill -9 "$PID" 2>/dev/null || true
					fi
				fi
			fi
			
			# Удаляем директорию с кодом
			CURRENT_USER="${serverUsername}"
			HOME_DIR=$(getent passwd "$CURRENT_USER" 2>/dev/null | cut -d: -f6)
			if [ -z "$HOME_DIR" ]; then
				HOME_DIR="/home/$CURRENT_USER"
			fi
			
			PYTHON_DIR="$HOME_DIR/aivideo/backend/python"
			
			if [ -d "$PYTHON_DIR" ]; then
				echo "Removing Python application directory..."
				rm -rf "$PYTHON_DIR"
			fi
			
			# Удаляем PID и log файлы
			rm -f /tmp/aivideo.pid /tmp/aivideo.log
			
			# Очищаем кеш моделей (опционально - можно оставить для быстрого восстановления)
			# rm -rf "$HOME_DIR/.cache/huggingface"
			
			echo "Cleanup completed"
		`;

		const sshCommand = `sshpass -p "${serverPassword}" ssh -o StrictHostKeyChecking=no -p ${serverPort} ${serverUsername}@${serverHost} "export SUDO_PASSWORD='${serverSudoPassword}' && bash -s" << 'CLEANUP_SCRIPT'
${cleanupScript}
CLEANUP_SCRIPT`;

		const { exec } = require('child_process');
		const { promisify } = require('util');
		const execAsync = promisify(exec);

		try {
			await execAsync(sshCommand);
			logger.info('Server cleanup completed', { serverId, host: serverHost });
		} catch (cleanupError: any) {
			logger.warn('Server cleanup failed, but continuing with deletion', {
				serverId,
				host: serverHost,
				error: cleanupError.message,
			});
			// Продолжаем удаление даже если очистка не удалась
		}

		// Удаляем сервер из базы данных
		await GpuServer.deleteOne({ _id: serverId, userId });

		logger.info('Server deactivated and removed', { serverId, host: serverHost });
		return { success: true };
	} catch (error) {
		logger.error('Error deactivating server', error as Error, { serverId, userId });
		return { success: false, error: (error as Error).message };
	}
}

