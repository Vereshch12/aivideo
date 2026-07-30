/**
 * Сервис генерации контента (изображений/видео) с интеграцией matchmaking и AI API
 * Генерирует сценарий с 4 сценами, к каждой сцене - одно изображение
 */
import axios from 'axios';
import path from 'path';
import matchmakingService from './matchmaking';
import { PendingTask } from '../types/common';
import { savePostMediaFile } from './postMediaStorageService';
import { TASK_TYPES } from '../shared/constants';
import { appConfig } from '../shared/config/app.config';
import gpuLoadBalancer from './gpuLoadBalancer';
import { logger } from '../shared/logger/logger';
import { chargeForGeneration } from './generationCostService';
import { selectProductsForVideo, matchProductsForScenes } from './productMatchingService';
import { savePostProducts } from './postProductService';

// PYTHON_API_URL для генерации через Python сервер (в Docker: http://python:8000)
// Используется только если USE_USER_SERVERS=false (тестовый режим)
const PYTHON_API_URL = process.env.PYTHON_API_URL || 'http://python:8000';

// Хранилище результатов задач (в памяти)
interface TaskResult {
	taskId: string
	status: 'pending' | 'processing' | 'completed' | 'failed'
	type: 'local' | 'cloud'
	result?: any
	error?: string
}

const taskResultsStorage = new Map<string, TaskResult>()

/**
 * Проверка доступности Python API
 */
const checkPythonApiHealth = async (apiUrl: string): Promise<boolean> => {
	try {
		const response = await axios.get(`${apiUrl}/health`, {
			timeout: 10000, // Увеличено до 10 секунд для SSH туннеля
		})
		return response.data?.status === 'healthy'
	} catch (error) {
		// Не логируем ошибку, так как health check может быть недоступен через SSH туннель
		return false
	}
}

/**
 * Создание задачи генерации контента
 */
export const createGenerationTask = async (opts: {
	userId?: string
	prompt: string
	llm_model?: string  // Модель для генерации сценария
	video_model?: string  // Модель для генерации видео (опционально - может быть не указан при первой генерации)
	parameters?: Record<string, unknown>
	preferLocal?: boolean
}) => {
    let {
			userId,
			prompt,
			llm_model = 'local',
			video_model, // Опционально - может быть undefined при первой генерации сценария
			parameters = {},
			preferLocal = false,
		} = opts
	// Если предпочтительно локально и LLM модель local, пробуем найти доступный ресурс через matchmaking (старый способ)
	if (preferLocal && !appConfig.gpuServers.useUserServers && llm_model === 'local') {
		const assignment = matchmakingService.addTask({
			userId,
			prompt,
			model: llm_model,
			parameters,
			type: TASK_TYPES.CONTENT_GENERATION,
			id: Date.now().toString(),
		} as PendingTask)

		if (assignment) {
			return {
				taskId: assignment.task.id,
				assignedTo: assignment.assignedTo,
				status: 'assigned',
				type: 'local',
			}
		}
	}

	// Определяем, куда отправлять запрос
	// API запросы (llm-base, llm-pro, llm-ultra) идут на основной сервер
	// Local модель идет на пользовательские серверы (если включено)
	let selectedServer = null;
	let apiUrl = PYTHON_API_URL;  // По умолчанию основной сервер
	
	// Логируем конфигурацию
	logger.info('Content generation request', {
		llm_model,
		video_model,
		gpuDisabled: appConfig.gpuServers.disabled,
		useUserServers: appConfig.gpuServers.useUserServers,
		userId,
		promptLength: prompt?.length || 0,
	});
	
	// ПРОВЕРКА: Если GPU отключен, не используем GPU серверы
	if (appConfig.gpuServers.disabled && llm_model === 'local') {
		logger.warn('GPU functionality is disabled - local model not available, falling back to API models');
		// Переключаем на API модель вместо local
		llm_model = 'llm-base'; // Fallback на базовую API модель
	}
	
	// Для local LLM модели используем пользовательские серверы (если включено И GPU не отключен)
	if (!appConfig.gpuServers.disabled && appConfig.gpuServers.useUserServers && llm_model === 'local') {
		logger.info('Attempting to select user GPU server', { llm_model });
		
		try {
			selectedServer = await gpuLoadBalancer.selectBestServer({
				model: llm_model,
				prompt,
				parameters,
				userId,
			});

			if (selectedServer) {
				apiUrl = selectedServer.proxyUrl;
				// Увеличиваем счетчик активных задач
				await gpuLoadBalancer.incrementActiveTasks(String(selectedServer.server._id));
				
				logger.info('✅ Using user GPU server for generation', {
					serverId: String(selectedServer.server._id),
					host: selectedServer.server.host,
					port: selectedServer.server.port,
					apiUrl,
					estimatedWaitTime: selectedServer.estimatedWaitTime,
					enabledModels: selectedServer.server.enabledModels,
				});
			} else {
				logger.warn('⚠️ No user server selected by load balancer', { llm_model });
				
				// Все серверы заняты - проверяем очередь
				const queueInfo = await gpuLoadBalancer.estimateWaitTime(llm_model);
				
				logger.info('Queue information', {
					queueLength: queueInfo.queueLength,
					availableServers: queueInfo.availableServers,
					busyServers: queueInfo.busyServers,
					estimatedWaitTime: queueInfo.estimatedWaitTime,
				});
				
				if (queueInfo.availableServers === 0 && queueInfo.busyServers > 0) {
					// Все серверы заняты, но есть серверы - ставим в очередь
					throw new Error(
						`All GPU servers are currently busy. Estimated wait time: ${Math.ceil(queueInfo.estimatedWaitTime / 60000)} minutes. ` +
						`Please try again later.`
					);
				} else if (queueInfo.availableServers === 0 && queueInfo.busyServers === 0) {
					// Нет доступных серверов
					// В продакшене всегда используем только пользовательские серверы
					if (appConfig.isProduction) {
						logger.error('❌ No GPU servers available for model in production', {
							llm_model,
							reason: 'No active servers found with this model enabled',
						});
						throw new Error(
							`No GPU servers available for model "${llm_model}". Please add a GPU server or wait for servers to become available.`
						);
					}
					// В разработке можно использовать fallback на тестовый сервер
					logger.warn('⚠️ No GPU servers available for model, falling back to test server (development mode)', {
						llm_model,
						reason: 'No active servers found with this model enabled',
						fallbackToTest: true,
					});
					selectedServer = null;
					apiUrl = PYTHON_API_URL;
				}
			}
		} catch (error: any) {
			// Если ошибка выбора сервера
			if (error.message && (error.message.includes('busy') || error.message.includes('No GPU servers'))) {
				logger.error('❌ Cannot use user servers, throwing error', {
					error: error.message,
				});
				throw error; // Пробрасываем ошибки очереди
			}
			
			// В продакшене не используем fallback на тестовый сервер
			if (appConfig.isProduction) {
				logger.error('❌ Failed to select user server in production, throwing error', {
					error: error.message,
					stack: error.stack,
				});
				throw new Error(
					`Failed to connect to user GPU server: ${error.message}. Please ensure GPU servers are properly configured and available.`
				);
			}
			
			// В разработке можно использовать fallback на тестовый сервер
			logger.warn('⚠️ Failed to select user server, falling back to test server (development mode)', {
				error: error.message,
				stack: error.stack,
			});
			// Продолжаем с тестовым сервером только в разработке
		}
		} else {
			// Для API моделей (gpt-5-nano, gpt-5-mini, gpt-5) всегда используем основной сервер
			logger.info('ℹ️ Using main server for API model', {
				llm_model,
				apiUrl: PYTHON_API_URL,
			});
		}

	// Fallback на тестовый сервер или выбранный сервер пользователя
	let attemptFallback = false;
	
	// Генерируем taskId ДО расчета стоимости (нужен для транзакции)
	const taskId = Date.now().toString() + '_' + Math.random().toString(36).substr(2, 9);
	
	// Умный подбор продуктов на основе контекста сцен
	// Если есть сценарий, сопоставляем продукты для каждой сцены отдельно
	// Если нет сценария, используем общий промпт
	let sceneProductsMap: Map<number, any[]> = new Map();
	let allSelectedProducts: any[] = [];
	
	try {
		const scenario = parameters?.scenario as any[] | undefined;
		
		if (scenario && Array.isArray(scenario) && scenario.length > 0) {
			// Есть сценарий - сопоставляем продукты для каждой сцены отдельно
			// СТРОГИЙ режим: вставляем только продукты, которые реально подходят по контексту
			const matched = await matchProductsForScenes(scenario, 2); // Максимум 2 продукта на сцену
			
			// Собираем все уникальные продукты
			const productMap = new Map<string, any>();
			for (const [sceneNum, matchedProducts] of matched.entries()) {
				sceneProductsMap.set(sceneNum, matchedProducts.map(m => m.product));
				for (const matchedProduct of matchedProducts) {
					const productId = matchedProduct.product._id.toString();
					if (!productMap.has(productId)) {
						productMap.set(productId, matchedProduct.product);
					}
				}
			}
			allSelectedProducts = Array.from(productMap.values());
			
			// Формируем структуру продуктов по сценам для Python
			// Python будет получать products_by_scene: { 1: [...], 2: [...] }
			const productsByScene: Record<number, any[]> = {};
			for (const [sceneNum, products] of sceneProductsMap.entries()) {
				productsByScene[sceneNum] = products.map(p => ({
					_id: p._id.toString(),
					brandName: p.brandName,
					productName: p.productName,
					logoDescription: p.logoDescription,
					visualDescription: p.visualDescription,
					category: p.category || '',
				}));
			}
			
			parameters.products_by_scene = productsByScene;
			parameters.scene_products_map = matched; // Сохраняем для последующего сохранения в БД
			
			logger.info('🔍 DEBUG: products_by_scene structure', {
				productsBySceneKeys: Object.keys(productsByScene),
				productsBySceneCount: Object.keys(productsByScene).length,
				firstSceneProducts: productsByScene[1] ? productsByScene[1].length : 0,
				productsByScene: JSON.stringify(productsByScene).substring(0, 500), // Первые 500 символов для отладки
			});
			
			logger.info('Scene-specific product selection completed', {
				scenesCount: scenario.length,
				scenesWithProducts: sceneProductsMap.size,
				totalProducts: allSelectedProducts.length,
				productsByScene: Object.keys(productsByScene).map(k => ({
					scene: k,
					count: productsByScene[parseInt(k)].length,
				})),
			});
		} else {
			// Нет сценария - используем общий промпт (старый способ, для обратной совместимости)
			const selectedProducts = await selectProductsForVideo(prompt, 5);
			if (selectedProducts.length > 0) {
				allSelectedProducts = selectedProducts;
				// Добавляем продукты в parameters для обратной совместимости
				parameters.products = selectedProducts.map(p => ({
					brandName: p.brandName,
					productName: p.productName,
					logoDescription: p.logoDescription,
					visualDescription: p.visualDescription,
					category: p.category || '',
				}));
				logger.info('General product selection completed', {
					productsCount: selectedProducts.length,
					productBrands: selectedProducts.map(p => `${p.brandName} ${p.productName}`).join(', '),
					promptPreview: prompt.substring(0, 100),
				});
			}
		}
	} catch (error: any) {
		logger.warn('Failed to select products, continuing without product injection', {
			error: error.message,
		});
	}
	
	// Рассчитываем стоимость и списываем поинты ПЕРЕД генерацией
	let costTransaction: { success: boolean; transactionId?: string; cost?: number; error?: string } | null = null;
	if (userId) {
		try {
			const sceneCount = (parameters?.sceneCount as number) || (parameters?.scenario as any[])?.length || 4;
			const duration = (parameters?.scenario as any[])?.[0]?.duration || undefined;
			
			costTransaction = await chargeForGeneration(userId, {
				llmModel: llm_model,
				videoModel: video_model,
				sceneCount: sceneCount,
				duration: duration,
				aspectRatio: parameters?.aspectRatio as string | undefined,
				style: parameters?.style as string | undefined,
				mood: parameters?.mood as string | undefined,
				temperature: parameters?.temperature as number | undefined,
				prompt: prompt, // Передаем промпт для подсчета токенов
			}, taskId);
			
			if (!costTransaction.success) {
				logger.error('❌ Failed to charge for generation', {
					userId,
					error: costTransaction.error,
					cost: costTransaction.cost,
				});
				throw new Error(costTransaction.error || 'Failed to charge for generation');
			}
			
			logger.info('💰 Generation cost charged', {
				userId,
				cost: costTransaction.cost,
				transactionId: costTransaction.transactionId,
			});
		} catch (error: any) {
			logger.error('❌ Error charging for generation', {
				userId,
				error: error.message,
			});
			throw error;
		}
	}

	// Функция для выполнения запроса с retry для ошибки 429
	const executeRequestWithRetry = async (maxRetries = 3, retryDelay = 500): Promise<any> => {
		let lastError: any = null;
		
		for (let attempt = 0; attempt <= maxRetries; attempt++) {
			try {
				// Проверяем доступность Python API перед вызовом (только при первой попытке)
				if (attempt === 0 && process.env.SKIP_HEALTH_CHECK !== 'true' && !selectedServer) {
					const isHealthy = await checkPythonApiHealth(apiUrl)
					if (!isHealthy) {
						logger.warn('Python API health check failed, but continuing anyway', { apiUrl })
						// Не бросаем ошибку, просто предупреждаем - внешний сервер может быть недоступен для health check
					}
				}
				
				// Если есть аудиофайл или документ в parameters, нужно отправить их через FormData
				const hasAudioFile = parameters?.customAudioFile && (parameters.customAudioFile as any).buffer;
				const hasDocumentFile = parameters?.documentFile && (parameters.documentFile as any).buffer;
				
				let response;
				if (hasAudioFile || hasDocumentFile) {
					const FormData = require('form-data');
					const formData = new FormData();
					formData.append('prompt', prompt);
					formData.append('llm_model', llm_model);
					formData.append('video_model', video_model);
					formData.append('parameters', JSON.stringify(parameters));
					
					if (userId) {
						formData.append('user_id', userId);
					}
					
					if (costTransaction?.transactionId) {
						formData.append('transaction_id', costTransaction.transactionId);
					}
					
					if (hasAudioFile) {
						const audioFile = parameters.customAudioFile as any;
						formData.append('audioFile', audioFile.buffer, {
							filename: audioFile.filename,
							contentType: audioFile.mimetype,
						});
					}

					if (hasDocumentFile) {
						const documentFile = parameters.documentFile as any;
						formData.append('documentFile', documentFile.buffer, {
							filename: documentFile.filename,
							contentType: documentFile.mimetype,
						});
					}

					const requestUrl = `${apiUrl}/api/video/generate`
					logger.info('📡 Sending FormData request to Python API', { 
						url: requestUrl,
						hasAudio: !!hasAudioFile,
						hasDocument: !!hasDocumentFile,
						llm_model,
						video_model,
						serverId: selectedServer ? String(selectedServer.server._id) : 'main',
						serverType: selectedServer ? 'user' : 'main',
						attempt: attempt + 1,
					})
					
					response = await axios.post(
						requestUrl,
						formData,
						{
							headers: formData.getHeaders(),
							timeout: 1200000, // 20 минут для генерации видео (чтобы избежать 504)
						}
					);
					
					logger.info('✅ Received response from Python API', { 
						status: response.status,
						serverId: selectedServer ? String(selectedServer.server._id) : 'main',
						serverType: selectedServer ? 'user' : 'main',
					});
				} else {
					// Увеличиваем timeout для генерации видео (может занимать 5-15 минут)
					// ВАЖНО: Увеличиваем до 20 минут (1200000ms) чтобы избежать 504 Gateway Timeout
					const timeout = process.env.NODE_ENV === 'test' ? 600000 : 1200000; // 20 минут для production
					
					const requestUrl = `${apiUrl}/api/video/generate`
					logger.info('📡 Sending request to Python API', {
						url: requestUrl,
						llm_model,
						video_model,
						timeout,
						promptLength: prompt?.length || 0,
						serverId: selectedServer ? String(selectedServer.server._id) : 'main',
						serverType: selectedServer ? 'user' : 'main',
						attempt: attempt + 1,
						sceneCount: parameters?.sceneCount,
						hasScenario: !!parameters?.scenario,
					})
					
					const requestBody: any = {
						prompt,
						llm_model,
						parameters,
						user_id: userId,
						task_id: taskId,  // Передаем taskId в Python
					};
					
					// Добавляем video_model только если он указан
					if (video_model) {
						requestBody.video_model = video_model;
					}
					
					response = await axios.post(
						requestUrl,
						requestBody,
						{
							timeout: timeout,
						}
					);
					
					logger.info('✅ Received response from Python API', { 
						status: response.status,
						serverId: selectedServer ? String(selectedServer.server._id) : 'main',
						serverType: selectedServer ? 'user' : 'main',
					});
				}
				
				// Успешный ответ - возвращаем его
				return response;
			} catch (error: any) {
				lastError = error;
				
				// Проверяем, является ли это ошибкой 429 (Too Many Requests) или 504 (Gateway Timeout)
				const is429Error = error?.response?.status === 429;
				const is504Error = error?.response?.status === 504;
				
				// Для 504 ошибок делаем retry (это временная ошибка Nginx)
				if (is504Error && attempt < maxRetries) {
					const delay = retryDelay * Math.pow(2, attempt);
					logger.warn(`⚠️ Received 504 Gateway Timeout, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`, {
						userId,
						delay,
						attempt: attempt + 1,
					});
					await new Promise(resolve => setTimeout(resolve, delay));
					continue;
				}
				
				if (is429Error) {
					const errorDetail = error?.response?.data?.detail || '';
					// Если ошибка 429 из-за активной генерации, не делаем ретраи
					// Это нормальная ситуация - генерация уже идет, не нужно повторять запрос
					if (errorDetail.includes('Generation already in progress') || errorDetail.includes('already in progress')) {
						logger.warn(`⚠️ Generation already in progress for user ${userId}, not retrying`, {
							userId,
							errorDetail,
						});
						// Пробрасываем ошибку сразу, без ретраев
						throw error;
					}
					
					// Для других типов 429 ошибок (rate limiting) делаем ретраи
					if (attempt < maxRetries) {
						// Вычисляем задержку с экспоненциальным backoff
						const delay = retryDelay * Math.pow(2, attempt);
						logger.warn(`⚠️ Received 429 error (rate limit), retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`, {
							userId,
							delay,
							attempt: attempt + 1,
						});
						
						// Ждем перед повторной попыткой
						await new Promise(resolve => setTimeout(resolve, delay));
						continue; // Повторяем попытку
					}
				}
				
				// Если это не 429 ошибка или мы исчерпали попытки, пробрасываем ошибку
				throw error;
			}
		}
		
		// Если все попытки исчерпаны, пробрасываем последнюю ошибку
		throw lastError;
	};
	
	try {
		const response = await executeRequestWithRetry();

		// Проверяем статус ответа
		if (response.status >= 400) {
			// Освобождаем ресурсы при ошибке
			if (selectedServer) {
				await gpuLoadBalancer.decrementActiveTasks(String(selectedServer.server._id));
			}
			const errorMessage = response.data?.detail || response.data?.error || `HTTP ${response.status}`
			throw new Error(`Python API error: ${errorMessage}`)
		}
		
		if (!response.data || !response.data.success || !response.data.data) {
			// Освобождаем ресурсы при ошибке
			if (selectedServer) {
				await gpuLoadBalancer.decrementActiveTasks(String(selectedServer.server._id));
			}
			throw new Error('Invalid response format from Python API')
		}
		
		const result = response.data.data
		logger.info('Received result from Python API', {
			videosCount: result?.videos?.length || 0,
			scriptLength: result?.script?.length || 0,
			serverId: selectedServer ? String(selectedServer.server._id) : 'main',
		})
		
		// Освобождаем ресурсы после успешного завершения (асинхронно, чтобы не блокировать)
		if (selectedServer) {
			// Освобождаем ресурсы в фоне, не ждем завершения
			gpuLoadBalancer.decrementActiveTasks(String(selectedServer.server._id)).catch((error) => {
				logger.error('Failed to decrement active tasks', error as Error, {
					serverId: String(selectedServer.server._id),
				});
			});
		}
		
		// ВАЖНО: Формируем минимальный результат для немедленного возврата клиенту
		// Все тяжелые операции (обработка script, скачивание изображений) делаем асинхронно
		
		// Упрощаем script максимально быстро (без глубокой обработки)
		const simplifiedScript = Array.isArray(result.script) 
			? result.script.map((s: any) => ({
				scene: s.scene || s.scene_number,
				description: s.description || s.visual_elements || '',
				...(s.image_prompt && { image_prompt: s.image_prompt }),
			}))
			: result.script
		
		// Используем taskId из ответа Python или генерируем новый
		const taskId = result?.task_id || result?.id || Date.now().toString()
		
		// Проверяем есть ли видео для обработки
		const hasVideos = result && result.videos && Array.isArray(result.videos) && result.videos.length > 0
		
		// Обрабатываем видео - если они уже в uploads/media_posts/, используем напрямую
		if (hasVideos) {
			console.log(`📦 Обработка ${result.videos.length} видео...`)
			try {
				const savedMedia = []
				const fs = require('fs')
				
				// Обрабатываем все видео
				for (let i = 0; i < result.videos.length; i++) {
					const videoPath = result.videos[i]
					try {
						let finalPath: string
						let publicUrl: string
						let fileSize: number
						
						// Python теперь возвращает только имя файла (например, "taskId_scene_01.mp4")
						// Или полный путь для обратной совместимости
						let filename: string
						let fullPath: string
						
						if (videoPath.startsWith('uploads/media_posts/')) {
							// Полный путь - извлекаем имя файла
							filename = path.basename(videoPath)
							fullPath = videoPath
							// Файл во временной папке - нужно переместить
							console.log(`📦 Видео ${i + 1} во временной папке, перемещаем...`)
							
							// Читаем файл
							const dockerPath = `/app/${videoPath}`
							const localPath = path.join(process.cwd(), videoPath)
							const sourcePath = fs.existsSync(dockerPath) ? dockerPath : localPath
							
							if (!fs.existsSync(sourcePath)) {
								throw new Error(`Файл не найден: ${sourcePath}`)
							}
							
							const videoBuffer = fs.readFileSync(sourcePath)
							fileSize = videoBuffer.length
							
							// Сохраняем в правильную папку с уникальным именем
							const timestamp = Date.now()
							filename = `video_${timestamp}_${i}.mp4`
							const storageResult = await savePostMediaFile(videoBuffer, filename)
							
							publicUrl = storageResult.publicUrl
							finalPath = storageResult.filePath
							
							// Удаляем временный файл
							try {
								fs.unlinkSync(sourcePath)
								console.log(`🗑️ Временный файл удален: ${sourcePath}`)
							} catch (unlinkError) {
								console.warn(`⚠️ Не удалось удалить временный файл: ${sourcePath}`, unlinkError)
							}
							
							console.log(`✅ Видео ${i + 1} перемещено: ${publicUrl} (${(fileSize / 1024 / 1024).toFixed(2)} MB)`)
						} else if (videoPath.startsWith('http://') || videoPath.startsWith('https://')) {
							// Внешний URL - скачиваем
							console.log(`📥 Скачивание видео ${i + 1} с внешнего URL...`)
							
							const videoResponse = await axios.get(videoPath, { 
								responseType: 'arraybuffer',
								timeout: 300000,
								maxContentLength: 500 * 1024 * 1024,
							})
							const videoBuffer = Buffer.from(videoResponse.data)
							fileSize = videoBuffer.length
							
							const timestamp = Date.now()
							filename = `video_${timestamp}_${i}.mp4`
							const storageResult = await savePostMediaFile(videoBuffer, filename)
							
							publicUrl = storageResult.publicUrl
							finalPath = storageResult.filePath
							
							console.log(`✅ Видео ${i + 1} скачано и сохранено: ${publicUrl} (${(fileSize / 1024 / 1024).toFixed(2)} MB)`)
						} else {
							// Python возвращает только имя файла (новый формат)
							filename = videoPath
							fullPath = path.join('uploads', 'media_posts', filename)
							
							// Проверяем существование файла
							const dockerPath = `/app/${fullPath}`
							const localPath = path.join(process.cwd(), fullPath)
							const filePath = fs.existsSync(dockerPath) ? dockerPath : localPath
							
							if (!fs.existsSync(filePath)) {
								throw new Error(`Файл не найден: ${filePath}`)
							}
							
							// Получаем размер файла
							const stats = fs.statSync(filePath)
							fileSize = stats.size
							
							// Формируем публичный URL
							publicUrl = `/api/media-posts/${filename}`
							finalPath = filePath
							
							console.log(`✅ Видео ${i + 1} готово: ${publicUrl} (${(fileSize / 1024 / 1024).toFixed(2)} MB)`)
						}
						
						const mediaItem = {
							mediaType: 'video' as const,
							mediaUrl: publicUrl,
							thumbnailUrl: publicUrl,
							orderIndex: i,
							fileSizeBytes: fileSize,
						}
						
						savedMedia.push(mediaItem)
					} catch (videoError: any) {
						console.error(`❌ Ошибка обработки видео ${i + 1} (${videoPath}):`, videoError.message)
						// Продолжаем с другими видео
					}
				}
				
				console.log(`📊 Итого обработано видео: ${savedMedia.length} из ${result.videos.length}`)
				
				if (savedMedia.length === 0) {
					throw new Error('Не удалось обработать ни одного видео')
				}
				
				// Формируем описание из сценария
				let description = ''
				if (result.script && Array.isArray(result.script)) {
					description = result.script
						.map((scene: any, index: number) => {
							const sceneNum = scene.scene || scene.scene_number || (index + 1)
							const sceneDesc = scene.description || scene.visual_elements || ''
							return `Сцена ${sceneNum}: ${sceneDesc}`
						})
						.join('\n\n')
				}
				
				const savedVideoUrls = savedMedia.map(m => m.mediaUrl)
				console.log(`🎥 Сохраненные URL видео: ${savedVideoUrls.join(', ')}`)
				
				// Формируем связи продуктов для сохранения
				const productAssociations: Array<{
					productId: string;
					sceneNumber?: number;
					isActive: boolean;
					relevanceScore?: number;
					matchedKeywords?: string[];
				}> = [];
				
				// Извлекаем связи продуктов из scene_products_map (если есть)
				if (parameters?.scene_products_map) {
					const sceneProductsMap = parameters.scene_products_map as Map<number, any[]>;
					for (const [sceneNum, matchedProducts] of sceneProductsMap.entries()) {
						for (const matchedProduct of matchedProducts) {
							productAssociations.push({
								productId: matchedProduct.product._id.toString(),
								sceneNumber: sceneNum,
								isActive: true,
								relevanceScore: matchedProduct.relevanceScore,
								matchedKeywords: matchedProduct.matchedKeywords,
							});
						}
					}
				}
				
				// Формируем результат с правильными URL из /api/media-posts/
				const finalResult = {
					taskId,
					status: 'completed' as const,
					type: 'cloud' as const,
					result: {
						...result,
						caption: prompt,
						// Используем правильные URL из сохраненных файлов
						videos: savedVideoUrls,
						// Упрощенный script
						script: simplifiedScript,
						savedMedia: savedMedia,
						videosPending: false,
						// Сохраняем связи продуктов для последующего сохранения в БД
						productAssociations,
					},
				}
				
				// Сохраняем результат в хранилище
				taskResultsStorage.set(taskId, finalResult)
				
				console.log(`✅ Все видео сохранены, возвращаем результат с ${savedMedia.length} URL из /api/media-posts/`)
				
				// Возвращаем результат с правильными URL
				return finalResult
			} catch (saveError: any) {
				console.error('❌ Ошибка при сохранении сгенерированных видео:', saveError)
				console.error('   Stack:', saveError.stack)
				// В случае ошибки возвращаем результат с временными URL через Python API
				const fallbackUrls = (result.videos || []).map((videoPath: string) => {
					if (videoPath.startsWith('http://') || videoPath.startsWith('https://')) {
						return videoPath
					}
					return `${apiUrl}/api/files/${videoPath}`
				})
				
				const fallbackResult = {
					taskId,
					status: 'completed' as const,
					type: 'cloud' as const,
					result: {
						...result,
						caption: prompt,
						videos: fallbackUrls,
						script: simplifiedScript,
						videosPending: true,
					},
				}
				taskResultsStorage.set(taskId, fallbackResult)
				return fallbackResult
			}
		}
		
		// Если нет видео, возвращаем результат сразу
		// hasVideos уже определен выше
		// Если есть видео, но они еще не обработаны - статус processing
		// Если нет видео - статус completed (только сценарий)
		const immediateStatus: 'processing' | 'completed' = hasVideos ? 'processing' : 'completed'
		
		// Формируем связи продуктов для сохранения
		const productAssociations: Array<{
			productId: string;
			sceneNumber?: number;
			isActive: boolean;
			relevanceScore?: number;
			matchedKeywords?: string[];
		}> = [];
		
		// Извлекаем связи продуктов из scene_products_map (если есть)
		if (parameters?.scene_products_map) {
			const sceneProductsMap = parameters.scene_products_map as Map<number, any[]>;
			for (const [sceneNum, matchedProducts] of sceneProductsMap.entries()) {
				for (const matchedProduct of matchedProducts) {
					productAssociations.push({
						productId: matchedProduct.product._id.toString(),
						sceneNumber: sceneNum,
						isActive: true,
						relevanceScore: matchedProduct.relevanceScore,
						matchedKeywords: matchedProduct.matchedKeywords,
					});
				}
			}
		}
		
		const immediateResult = {
			taskId,
			status: immediateStatus,
			type: 'cloud' as const,
			result: {
				...result,
				caption: prompt,
				videos: hasVideos ? result.videos : [],
				script: simplifiedScript,
				videosPending: hasVideos,
				progress: hasVideos ? {
					completed_scenes: 0,
					total_scenes: 4,
					videos: [null, null, null, null],
					status: 'generating'
				} : undefined,
				// Сохраняем связи продуктов для последующего сохранения в БД
				productAssociations,
			},
		}
		taskResultsStorage.set(taskId, immediateResult)
		return immediateResult
	} catch (error: unknown) {
		// Проверяем, является ли ошибка axios ошибкой
		const isAxiosError = error && typeof error === 'object' && 'isAxiosError' in error && (error as any).isAxiosError
		
		if (isAxiosError || (error && typeof error === 'object' && 'response' in error)) {
			const axiosError = error as any
			const status = axiosError.response?.status
			const detail = axiosError.response?.data?.detail || axiosError.response?.data?.error || axiosError.message
			
			// ПЕРВЫМ ДЕЛОМ проверяем 429 из-за активной генерации - возвращаем информацию о задаче вместо ошибки
			if (status === 429 && (detail?.includes('Generation already in progress') || detail?.includes('already in progress'))) {
				// Извлекаем task_id из сообщения об ошибке
				const taskIdMatch = detail.match(/Active task ID: ([^\s]+)/);
				const activeTaskId = taskIdMatch ? taskIdMatch[1] : null;
				
				// Тихо возвращаем информацию о текущей задаче (без логирования как ошибки)
				// Проверяем, есть ли задача в хранилище
				if (activeTaskId && taskResultsStorage.has(activeTaskId)) {
					const existingTask = taskResultsStorage.get(activeTaskId);
					// Логируем только на уровне info, не как ошибку
					logger.info('Generation in progress, returning existing task info', {
						userId,
						taskId: activeTaskId,
						status: existingTask?.status,
					});
					return existingTask!;
				}
				
				// Если задачи нет в хранилище, возвращаем pending статус
				logger.info('Generation in progress, task not in storage, returning pending status', {
					userId,
					taskId: activeTaskId,
				});
				
				return {
					taskId: activeTaskId || Date.now().toString(),
					status: 'pending' as const,
					type: 'cloud' as const,
					result: {
						caption: prompt,
						script: [],
						videos: [],
						videosPending: true,
						progress: {
							completed_scenes: 0,
							total_scenes: 4,
							videos: [null, null, null, null],
							status: 'generating'
						}
					},
				};
			}
		}
		
		// Освобождаем ресурсы при ошибке (если не 429, так как для 429 мы уже вернули результат)
		const is429Error = error && typeof error === 'object' && 'response' in error && (error as any).response?.status === 429;
		if (selectedServer && !is429Error) {
			await gpuLoadBalancer.decrementActiveTasks(String(selectedServer.server._id)).catch((err) => {
				logger.error('Failed to decrement active tasks on error', err as Error, {
					serverId: String(selectedServer.server._id),
				});
			});
		}
		
		if (isAxiosError || (error && typeof error === 'object' && 'response' in error)) {
			const axiosError = error as any
			const status = axiosError.response?.status
			const detail = axiosError.response?.data?.detail || axiosError.response?.data?.error || axiosError.message
			
			// Логируем только реальные ошибки
			logger.error('Content generation error', error instanceof Error ? error : new Error(String(error)), { apiUrl })
			console.error('   Error type:', error?.constructor?.name)
			console.error('   Axios error details:', {
				code: axiosError.code,
				message: axiosError.message,
				status: axiosError.response?.status,
				statusText: axiosError.response?.statusText,
				data: axiosError.response?.data,
				url: axiosError.config?.url,
			})
			
			if (axiosError.code === 'ECONNREFUSED') {
				throw new Error(`Cannot connect to GPU server at ${apiUrl}. Please ensure the GPU server is running and SSH tunnel is working.`)
			} else if (axiosError.code === 'ETIMEDOUT') {
				throw new Error(`Request to GPU server timed out. GPU generation may take longer than expected.`)
			} else if (axiosError.code === 'ENOTFOUND' || axiosError.code === 'EAI_AGAIN') {
				throw new Error(`Cannot resolve GPU server hostname: ${apiUrl}. Check DNS/network configuration.`)
			} else if (axiosError.response) {
				// Сервер ответил с ошибкой
				const status = axiosError.response.status
				const detail = axiosError.response.data?.detail || axiosError.response.data?.error || axiosError.message
				
				// Если это 429 из-за активной генерации, возвращаем информацию о текущей задаче вместо ошибки
				// НЕ логируем это как ошибку, это нормальная ситуация
				if (status === 429 && (detail.includes('Generation already in progress') || detail.includes('already in progress'))) {
					// Извлекаем task_id из сообщения об ошибке
					const taskIdMatch = detail.match(/Active task ID: ([^\s]+)/);
					const activeTaskId = taskIdMatch ? taskIdMatch[1] : null;
					
					// Тихо возвращаем информацию о текущей задаче (без логирования как ошибки)
					// Проверяем, есть ли задача в хранилище
					if (activeTaskId && taskResultsStorage.has(activeTaskId)) {
						const existingTask = taskResultsStorage.get(activeTaskId);
						// Логируем только на уровне debug, не как ошибку
						logger.info('Generation in progress, returning existing task info', {
							userId,
							taskId: activeTaskId,
							status: existingTask?.status,
						});
						return existingTask!;
					}
					
					// Если задачи нет в хранилище, возвращаем pending статус
					logger.info('Generation in progress, task not in storage, returning pending status', {
						userId,
						taskId: activeTaskId,
					});
					
					return {
						taskId: activeTaskId || Date.now().toString(),
						status: 'pending' as const,
						type: 'cloud' as const,
						result: {
							caption: prompt,
							script: [],
							videos: [],
							videosPending: true,
							progress: {
								completed_scenes: 0,
								total_scenes: 4,
								videos: [null, null, null, null],
								status: 'generating'
							}
						},
					};
				}
				
				const fullError = `Python API error (${status}): ${detail}`
				console.error('   Full error:', fullError)
				throw new Error(fullError)
			} else {
				throw new Error(`Network error: ${axiosError.message || 'Unknown network error'} (code: ${axiosError.code || 'unknown'})`)
			}
		} else if (error instanceof Error) {
			throw new Error(`Generation failed: ${error.message}`)
		} else if (error && typeof error === 'object' && 'message' in error) {
			throw new Error(`Generation failed: ${(error as any).message}`)
		} else {
			throw new Error('Generation failed: Unknown error')
		}
	}
}

/**
 * Получение статуса задачи генерации
 */
export const getTaskStatus = async (taskId: string) => {
  // Проверяем хранилище результатов задач
  const taskResult = taskResultsStorage.get(taskId)
  
  if (taskResult) {
    console.log(`📋 Получен статус задачи ${taskId}: ${taskResult.status}`)
    if (taskResult.result?.savedMedia) {
      console.log(`   Сохранено изображений: ${taskResult.result.savedMedia.length}`)
    }
    
    // Если задача еще выполняется, проверяем прогресс в Python API
    if (taskResult.status === 'processing' && taskResult.type === 'cloud') {
      try {
        const pythonApiUrl = process.env.PYTHON_API_URL || 'http://python:8000'
        const progressResponse = await axios.get(`${pythonApiUrl}/api/video/progress/${taskId}`, {
          timeout: 5000
        })
        
        if (progressResponse.data?.success && progressResponse.data?.data) {
          const progress = progressResponse.data.data
          
          // Формируем массив готовых видео URL
          const readyVideos: string[] = []
          if (progress.videos && Array.isArray(progress.videos)) {
            progress.videos.forEach((filename: string | null, index: number) => {
              if (filename) {
                // Формируем URL для готового видео
                const videoUrl = `/api/media-posts/${filename}`
                readyVideos.push(videoUrl)
              }
            })
          }
          
          // Обновляем результат с прогрессом и готовыми видео
          taskResult.result = {
            ...taskResult.result,
            progress: {
              completed_scenes: progress.completed_scenes,
              total_scenes: progress.total_scenes,
              status: progress.status
            },
            // Добавляем готовые видео в savedMedia для немедленного отображения
            videos: readyVideos.length > 0 ? readyVideos : taskResult.result?.videos || [],
            savedMedia: readyVideos.map((url, index) => ({
              mediaType: 'video' as const,
              mediaUrl: url,
              thumbnailUrl: url, // Для видео используем сам URL как thumbnail
              orderIndex: index,
            }))
          }
          
          // Если генерация завершена, обновляем статус
          if (progress.status === 'completed') {
            taskResult.status = 'completed'
          } else if (progress.status === 'failed') {
            taskResult.status = 'failed'
            taskResult.error = progress.error
          }
        }
      } catch (error: any) {
        // Игнорируем ошибки polling - задача может быть еще не начата или уже завершена
        if (error.response?.status !== 404) {
          console.log(`⚠️ Failed to get progress for task ${taskId}:`, error.message)
        }
      }
    }
    
    return {
      taskId,
      status: taskResult.status,
      result: taskResult.result,
      error: taskResult.error,
    }
  }
  
  // Проверяем локальные задачи через matchmaking
  const stats = matchmakingService.getStats();
  
  // Если задача не найдена, возвращаем pending
  return {
    taskId,
    status: 'pending',
    stats
  };
};

