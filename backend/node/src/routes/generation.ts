/**
 * API endpoints для генерации контента (изображений/видео)
 */
import express from 'express';
import multer from 'multer';
import { AuthenticatedRequest, authenticateToken } from '../middleware/auth';
import {
  createGenerationTask,
  getTaskStatus
} from '../services/contentGeneration';
import { validateCreateGenerationRequest } from '../shared/validators/generation.validator';
import { asyncHandler, requireAuth, successResponse } from '../shared/middleware/route.helpers';
import { getGenerationCost } from '../services/generationCostService';

const router = express.Router();

// Настройка multer для загрузки файлов
const upload = multer({
	storage: multer.memoryStorage(),
	limits: {
		fileSize: 50 * 1024 * 1024, // 50MB
	},
	fileFilter: (req, file, cb) => {
		// Проверка для аудиофайлов
		if (file.fieldname === 'audioFile') {
			const allowedMimes = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/m4a', 'audio/aac', 'audio/x-m4a'];
			if (allowedMimes.includes(file.mimetype)) {
				cb(null, true);
			} else {
				cb(new Error('Неподдерживаемый формат аудио. Используйте MP3, WAV, M4A или AAC'));
			}
		} 
		// Проверка для документов
		else if (file.fieldname === 'documentFile') {
			const allowedMimes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
			const allowedExtensions = ['.pdf', '.doc', '.docx', '.txt'];
			const fileExtension = '.' + file.originalname.split('.').pop()?.toLowerCase();
			
			if (allowedMimes.includes(file.mimetype) || allowedExtensions.includes(fileExtension)) {
				cb(null, true);
			} else {
				cb(new Error('Неподдерживаемый формат документа. Используйте PDF, DOC, DOCX или TXT'));
			}
		} else {
			cb(null, true);
		}
	},
});

// POST /api/generation/generate - создание задачи генерации
router.post(
	'/generate',
	authenticateToken,
	upload.fields([
		{ name: 'audioFile', maxCount: 1 },
		{ name: 'documentFile', maxCount: 1 }
	]),
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined
		const audioFile = files?.['audioFile']?.[0]
		const documentFile = files?.['documentFile']?.[0]

		// Валидируем базовые поля
		// video_model опционален - может быть не указан при первой генерации сценария
		const validated = validateCreateGenerationRequest({
			prompt: req.body.prompt,
			llm_model: req.body.llm_model || req.body.model || 'local',  // Поддержка старого формата
			video_model: req.body.video_model, // Опционально - может быть undefined
			parameters: {},
			preferLocal: req.body.preferLocal === 'true',
		})

		// Парсим parameters
		let parameters: Record<string, any> = {}
		try {
			// Если parameters уже объект (из JSON запроса), используем его напрямую
			if (typeof req.body.parameters === 'object' && req.body.parameters !== null) {
				parameters = req.body.parameters
			} else if (typeof req.body.parameters === 'string') {
				// Если это строка, парсим JSON
				parameters = JSON.parse(req.body.parameters || '{}')
			} else {
				parameters = validated.parameters || {}
			}
		} catch {
			parameters = validated.parameters || {}
		}
		
		// Логируем parameters для отладки
		console.log('📊 [Generation Route] Parameters received:', {
			sceneCount: parameters.sceneCount,
			hasScenario: !!parameters.scenario,
			scenarioLength: parameters.scenario?.length,
			allKeys: Object.keys(parameters),
		})

		// Добавляем файлы в parameters если есть
		if (audioFile) {
			parameters.customAudioFile = {
				filename: audioFile.originalname,
				mimetype: audioFile.mimetype,
				size: audioFile.size,
				buffer: audioFile.buffer,
			}
		}
		if (documentFile) {
			parameters.documentFile = {
				filename: documentFile.originalname,
				mimetype: documentFile.mimetype,
				size: documentFile.size,
				buffer: documentFile.buffer,
			}
		}

		const task = await createGenerationTask({
			userId: req.user?.userId,
			prompt: validated.prompt,
			llm_model: validated.llm_model || validated.model,
			video_model: validated.video_model, // Может быть undefined при первой генерации
			parameters,
			preferLocal: validated.preferLocal,
		})

		if (!res.headersSent) {
			successResponse(res, { task })
		}
	})
)

// GET /api/generation/task/:taskId - статус задачи
router.get('/task/:taskId', authenticateToken, asyncHandler(async (req, res) => {
	const status = await getTaskStatus(String(req.params.taskId))
	successResponse(res, { status })
}))

// POST /api/generation/estimate-cost - расчет стоимости генерации
router.post(
	'/estimate-cost',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const { llm_model, video_model, parameters, prompt } = req.body;
		
		// Парсим parameters
		let params: Record<string, any> = {};
		try {
			if (typeof parameters === 'object' && parameters !== null) {
				params = parameters;
			} else if (typeof parameters === 'string') {
				params = JSON.parse(parameters || '{}');
			}
		} catch {
			params = {};
		}
		
		const sceneCount = params.sceneCount || (params.scenario?.length || 4);
		const duration = params.scenario?.[0]?.duration || undefined;
		
		const cost = getGenerationCost({
			llmModel: llm_model || 'local',
			videoModel: video_model,
			sceneCount: sceneCount,
			duration: duration,
			aspectRatio: params.aspectRatio,
			style: params.style,
			mood: params.mood,
			temperature: params.temperature,
			prompt: prompt,
		});
		
		successResponse(res, { cost });
	})
);

export default router;

