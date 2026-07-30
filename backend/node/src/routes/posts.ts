/**
 * API endpoints для работы с публикациями (постами)
 */
import express from 'express';
import multer from 'multer';
import { AuthenticatedRequest, authenticateToken, optionalAuthenticateToken } from '../middleware/auth';
import { 
	getUserPosts, 
	getPostLikesMetadata,
	getPostCommentsCountMap,
	likePost,
	unlikePost,
	savePost,
	getPostById,
	deletePost,
	checkDuplicatePost,
} from '../services/postService';
import { transformPostsForFrontend } from '../utils/postTransform';
import { getPublicUsersMapByIds } from '../services/userLookupService';
import { parseLimit, parseCursor } from '../shared/utils/parsers';
import { asyncHandler, requireAuth, successResponse } from '../shared/middleware/route.helpers';
import { logger } from '../shared/logger/logger';
import { postsReadRateLimiter } from '../middleware/rateLimiter';
import { appConfig } from '../shared/config/app.config';
import fs from 'fs';
import path from 'path';

const router = express.Router();

// Настройка multer для загрузки файлов
const upload = multer({
	storage: multer.memoryStorage(),
	limits: {
		fileSize: 50 * 1024 * 1024, // 50MB
	},
	fileFilter: (req, file, cb) => {
		// Разрешаем изображения и видео
		const allowedMimes = [
			'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
			'video/mp4', 'video/webm', 'video/quicktime'
		];
		if (allowedMimes.includes(file.mimetype)) {
			cb(null, true);
		} else {
			cb(new Error('Неподдерживаемый формат файла'));
		}
	},
});

// POST /api/posts - создание публикации
router.post(
	'/',
	authenticateToken,
	upload.array('media', 10), // Максимум 10 файлов
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		const { caption, description, originalPrompt, originalScenario } = req.body;
		const files = req.files as Express.Multer.File[] | undefined;

		if (!files || files.length === 0) {
			return res.status(400).json({ success: false, error: 'Необходимо загрузить хотя бы один медиа-файл' });
		}

		if (files.length > 10) {
			return res.status(400).json({ success: false, error: 'Максимум 10 медиа-файлов на публикацию' });
		}

		// Парсим originalScenario если это строка JSON (нужно для проверки дубликатов)
		let parsedScenario = null;
		if (originalScenario) {
			try {
				parsedScenario = typeof originalScenario === 'string' 
					? JSON.parse(originalScenario) 
					: originalScenario;
			} catch (e) {
				// Если не JSON, оставляем null
				parsedScenario = null;
			}
		}

		// Проверяем на дубликаты перед сохранением
		const duplicateCheck = await checkDuplicatePost(userId, 'media', {
			originalPrompt: originalPrompt || null,
			originalScenario: parsedScenario,
		});

		if (duplicateCheck.isDuplicate) {
			return res.status(400).json({ success: false, error: duplicateCheck.error || 'Duplicate post detected' });
		}

		// Сохраняем файлы и формируем массив медиа
		const media: Array<{
			mediaType: 'video' | 'image';
			mediaUrl: string;
			thumbnailUrl?: string;
			orderIndex: number;
			durationSeconds?: number;
			fileSizeBytes?: number;
			width?: number;
			height?: number;
			fps?: number;
		}> = [];
		
		// Сортируем файлы по orderIndex из имени файла, если он есть
		// Формат имени: video_${orderIndex}_${timestamp}_${i}.${extension}
		const filesWithOrder = files.map((file, index) => {
			const originalName = file.originalname || '';
			// Пытаемся извлечь orderIndex из имени файла (формат: video_0_... или video_1_...)
			const orderMatch = originalName.match(/video_(\d+)_/);
			const orderIndex = orderMatch ? parseInt(orderMatch[1], 10) : index;
			return { file, orderIndex, originalIndex: index };
		});

		// Сортируем по orderIndex
		filesWithOrder.sort((a, b) => a.orderIndex - b.orderIndex);

		for (let i = 0; i < filesWithOrder.length; i++) {
			const { file, orderIndex } = filesWithOrder[i];
			const isVideo = file.mimetype.startsWith('video/');
			const isImage = file.mimetype.startsWith('image/');

			if (!isVideo && !isImage) {
				continue; // Пропускаем неподдерживаемые файлы
			}

			// Генерируем имя файла, сохраняя оригинальное имя для уникальности
			const extension = file.originalname.split('.').pop() || (isVideo ? 'mp4' : 'jpg');
			// Используем orderIndex и timestamp для уникальности, но сохраняем порядок
			const filename = `${Date.now()}_${orderIndex}_${i}.${extension}`;
			const publicUrl = `/api/media-posts/${filename}`;

			// Сохраняем файл
			const mediaPath = path.join(process.cwd(), 'uploads', 'media_posts');
			if (!fs.existsSync(mediaPath)) {
				fs.mkdirSync(mediaPath, { recursive: true });
			}
			fs.writeFileSync(path.join(mediaPath, filename), file.buffer);

			const mediaType: 'video' | 'image' = isVideo ? 'video' : 'image';
			
			media.push({
				mediaType,
				mediaUrl: publicUrl,
				thumbnailUrl: isVideo ? undefined : publicUrl, // Для изображений превью = само изображение
				orderIndex: orderIndex, // Используем orderIndex из имени файла
				fileSizeBytes: file.size,
				width: undefined, // Можно определить через библиотеку для изображений
				height: undefined,
				durationSeconds: undefined, // Для видео можно определить через ffmpeg
				fps: undefined,
			});
		}

		// parsedScenario уже получен выше для проверки дубликатов

		// Извлекаем связи продуктов из originalScenario, если они там есть
		let productAssociations: Array<{
			productId: string;
			sceneNumber?: number;
			isActive: boolean;
			relevanceScore?: number;
			matchedKeywords?: string[];
		}> = [];
		
		// Проверяем, есть ли productAssociations в originalScenario
		if (parsedScenario && typeof parsedScenario === 'object' && parsedScenario.productAssociations) {
			productAssociations = parsedScenario.productAssociations;
			logger.info('📦 Found productAssociations in originalScenario', {
				count: productAssociations.length,
				associations: productAssociations.map(a => ({
					productId: a.productId,
					sceneNumber: a.sceneNumber,
					relevanceScore: a.relevanceScore,
				})),
			});
		}
		
		// Также проверяем в body, если передано напрямую
		const bodyProductAssociations = req.body.productAssociations;
		if (bodyProductAssociations && Array.isArray(bodyProductAssociations)) {
			productAssociations = bodyProductAssociations;
			logger.info('📦 Found productAssociations in request body', {
				count: productAssociations.length,
			});
		}
		
		if (productAssociations.length === 0) {
			logger.warn('⚠️ No productAssociations found in request');
		}

		const result = await savePost({
			caption: caption || '',
			description: description || null,
			postType: 'media',
			createdByUserId: userId,
			originalPrompt: originalPrompt || null,
			originalScenario: parsedScenario,
			productAssociations: productAssociations.length > 0 ? productAssociations : undefined,
			media,
		});

		successResponse(res, {
			post: {
				id: result.id,
				createdAt: result.createdAt,
			},
		});
	})
);

// GET /api/posts/my - получение публикаций текущего пользователя
// Применяем мягкий rate limiter для чтения постов (обычное поведение пользователя)
router.get('/my', 
	postsReadRateLimiter(appConfig.rateLimit.postsReadMaxRequests, appConfig.rateLimit.postsReadWindowMs),
	authenticateToken, 
	asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req)
	const limit = parseLimit(req.query.limit, 8)
	const cursor = parseCursor(req.query.cursor)
	const postType = req.query.postType as 'media' | 'prompt' | 'scenario' | undefined

	const dbPosts = await getUserPosts(userId, limit, cursor, postType)
	const postIds = dbPosts.map(post => String(post.id))
	const [likesMeta, commentsCountMeta, userMap] = await Promise.all([
		getPostLikesMetadata({ postIds, userId }),
		getPostCommentsCountMap({ postIds }),
		getPublicUsersMapByIds([userId]),
	])

	const protocol = req.protocol
	const host = req.get('host')
	const apiBaseUrl = `${protocol}://${host}`

	const posts = transformPostsForFrontend(dbPosts, {
		baseUrl: apiBaseUrl,
		userMap,
		likesCountMap: likesMeta.likesCountMap,
		likedPostIds: likesMeta.likedPostIds,
		commentsCountMap: commentsCountMeta.commentsCountMap,
	})

	// transformPostsForFrontend уже фильтрует посты без медиа, но для надежности оставляем дополнительную проверку
	const filteredPosts = postType === 'media' 
		? posts.filter(post => {
			const hasValidMedia = post.media && post.media.length > 0 && 
				post.media.some(m => !!m.url && m.url && m.url.trim().length > 0);
			if (!hasValidMedia) {
				logger.warn('Media post without valid media detected in /api/posts/my (should be filtered already)', { postId: post.id });
			}
			return hasValidMedia;
		})
		: posts;

	const nextCursor = filteredPosts.length > 0 
		? Math.min(...filteredPosts.map(p => typeof p.id === 'string' ? parseInt(p.id, 10) : p.id).filter(id => !isNaN(id)))
		: undefined

	successResponse(res, {
		posts: filteredPosts,
		nextCursor,
		hasMore: filteredPosts.length === limit,
	})
}))

// POST /api/posts/:postId/like - лайк публикации
router.post('/:postId/like', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req)
	const postId = String(req.params.postId)
	if (!postId || isNaN(parseInt(postId, 10))) {
		return res.status(400).json({ success: false, error: 'Invalid postId' })
	}
	const result = await likePost(postId, userId)
	successResponse(res, { liked: result.liked, likesCount: result.likesCount })
}))

// DELETE /api/posts/:postId/like - убрать лайк с публикации
router.delete('/:postId/like', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req)
	const postId = String(req.params.postId)
	if (!postId || isNaN(parseInt(postId, 10))) {
		return res.status(400).json({ success: false, error: 'Invalid postId' })
	}
	const result = await unlikePost(postId, userId)
	successResponse(res, { liked: result.liked, likesCount: result.likesCount })
}))

// POST /api/posts/check-duplicate - проверка дубликатов перед публикацией
router.post('/check-duplicate', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const { postType, prompt, scenario, originalPrompt, originalScenario } = req.body;

	if (!postType || !['media', 'prompt', 'scenario'].includes(postType)) {
		return res.status(400).json({ success: false, error: 'Invalid postType' });
	}

	const duplicateCheck = await checkDuplicatePost(userId, postType, {
		prompt: prompt || originalPrompt,
		scenario: scenario || originalScenario,
		originalPrompt,
		originalScenario,
	});

	if (duplicateCheck.isDuplicate) {
		return res.status(400).json({ success: false, error: duplicateCheck.error || 'Duplicate post detected' });
	}

	successResponse(res, { isDuplicate: false });
}));

// POST /api/posts/prompt - публикация промта
router.post('/prompt', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const { prompt } = req.body;

	if (!prompt || !prompt.trim()) {
		return res.status(400).json({ success: false, error: 'Prompt is required' });
	}

	// Проверяем на дубликаты перед публикацией
	const duplicateCheck = await checkDuplicatePost(userId, 'prompt', {
		prompt: prompt.trim(),
		originalPrompt: prompt.trim(),
	});

	if (duplicateCheck.isDuplicate) {
		return res.status(400).json({ success: false, error: duplicateCheck.error || 'Duplicate post detected' });
	}

	const result = await savePost({
		caption: prompt.trim(),
		description: null,
		postType: 'prompt',
		createdByUserId: userId,
		originalPrompt: prompt.trim(), // Сохраняем оригинальный промпт для поиска
		originalScenario: null,
		media: undefined,
	});

	successResponse(res, {
		post: {
			id: result.id,
			createdAt: result.createdAt,
		},
	});
}));

// POST /api/posts/scenario - публикация сценария
router.post('/scenario', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const { scenario, prompt } = req.body;

	if (!scenario || !Array.isArray(scenario) || scenario.length === 0) {
		return res.status(400).json({ success: false, error: 'Scenario is required and must be an array' });
	}

	// Проверяем на дубликаты перед публикацией
	const duplicateCheck = await checkDuplicatePost(userId, 'scenario', {
		scenario,
		originalScenario: scenario,
		prompt,
		originalPrompt: prompt || null,
	});

	if (duplicateCheck.isDuplicate) {
		return res.status(400).json({ success: false, error: duplicateCheck.error || 'Duplicate post detected' });
	}

	// Форматируем сценарий в текстовое описание
	// Используем index + 1 для гарантии уникальных и последовательных номеров сцен
	const scenarioText = scenario.map((scene: any, index: number) => {
		return `Scene ${index + 1}: ${scene.description || ''}`;
	}).join('\n\n');

	// Если prompt существует и отличается от scenarioText, добавляем его в description
	// Иначе используем только scenarioText, чтобы избежать дублирования
	const description = (prompt && prompt.trim() && prompt.trim() !== scenarioText.trim()) 
		? `Original prompt: ${prompt.trim()}\n\n${scenarioText}` 
		: scenarioText;

	// Для caption используем первую часть scenarioText, если prompt не предоставлен
	const caption = prompt && prompt.trim() && prompt.trim() !== scenarioText.trim()
		? prompt.trim().substring(0, 200)
		: scenarioText.substring(0, 200);

	const result = await savePost({
		caption: caption,
		description: description,
		postType: 'scenario',
		createdByUserId: userId,
		originalPrompt: (prompt && prompt.trim() && prompt.trim() !== scenarioText.trim()) ? prompt.trim() : null,
		originalScenario: scenario, // Сохраняем полный сценарий в JSON
		media: undefined,
	});

	successResponse(res, {
		post: {
			id: result.id,
			createdAt: result.createdAt,
		},
	});
}));

// DELETE /api/posts/:postId - удаление публикации
router.delete('/:postId', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req)
	const postId = String(req.params.postId)
	
	if (!postId || isNaN(parseInt(postId, 10))) {
		return res.status(400).json({ success: false, error: 'Invalid postId' })
	}

	const result = await deletePost(postId, userId)
	
	if (!result.success) {
		return res.status(404).json({ success: false, error: 'Post not found or you do not have permission to delete it' })
	}

	// Удаляем файлы медиа с диска
	if (result.mediaUrls && result.mediaUrls.length > 0) {
		for (const mediaUrl of result.mediaUrls) {
			try {
				// Извлекаем имя файла из URL (например, /api/media-posts/filename.ext -> filename.ext)
				const urlParts = mediaUrl.split('/')
				const filename = urlParts[urlParts.length - 1]
				
				if (filename) {
					const mediaPath = path.join(process.cwd(), 'uploads', 'media_posts', filename)
					if (fs.existsSync(mediaPath)) {
						fs.unlinkSync(mediaPath)
						logger.info('Deleted media file', { filename, postId })
					}
				}
			} catch (fileError: any) {
				// Логируем ошибку, но не прерываем процесс - пост уже удален из БД
				logger.warn('Failed to delete media file', { 
					mediaUrl, 
					postId, 
					error: fileError.message 
				})
			}
		}
	}

	successResponse(res, { message: 'Post deleted successfully' })
}))

// GET /api/posts/:postId - получение публикации по ID (доступен без авторизации)
// Должен быть последним, после всех специфических маршрутов
router.get('/:postId', optionalAuthenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = req.user?.userId || null
	const postId = String(req.params.postId)
	
	if (!postId || isNaN(parseInt(postId, 10))) {
		return res.status(400).json({ success: false, error: 'Invalid postId' })
	}

	const dbPost = await getPostById(postId)
	
	if (!dbPost) {
		return res.status(404).json({ success: false, error: 'Post not found' })
	}

	const protocol = req.protocol
	const host = req.get('host')
	const apiBaseUrl = `${protocol}://${host}`

	const [likesMeta, commentsCountMeta, userMap] = await Promise.all([
		getPostLikesMetadata({ postIds: [postId], userId }),
		getPostCommentsCountMap({ postIds: [postId] }),
		getPublicUsersMapByIds([dbPost.created_by_user_id]),
	])

	const post = transformPostsForFrontend([dbPost], {
		baseUrl: apiBaseUrl,
		userMap,
		likesCountMap: likesMeta.likesCountMap,
		likedPostIds: likesMeta.likedPostIds,
		commentsCountMap: commentsCountMeta.commentsCountMap,
	})[0]

	successResponse(res, { post })
}))

export default router;

