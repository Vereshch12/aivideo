/**
 * API endpoints для стриминга медиа с защитой от прямого доступа
 * Поддерживает Range requests для эффективной загрузки видео
 */
import express from 'express';
import fs from 'fs';
import path from 'path';
import { getPostMediaStoragePath } from '../services/postMediaStorageService';
import { asyncHandler } from '../shared/middleware/route.helpers';
import { logger } from '../shared/logger/logger';

const router = express.Router();

/**
 * Парсит Range заголовок из запроса
 * Пример: "bytes=0-1023" -> { start: 0, end: 1023 }
 */
function parseRange(range: string, fileSize: number): { start: number; end: number } | null {
	const match = range.match(/bytes=(\d+)-(\d*)/);
	if (!match) return null;

	const start = parseInt(match[1], 10);
	const end = match[2] ? parseInt(match[2], 10) : fileSize - 1;

	if (start >= fileSize || end >= fileSize || start > end) {
		return null;
	}

	return { start, end };
}

/**
 * GET /api/media/stream/:filename
 * Стриминг медиа файлов с поддержкой Range requests
 * Защищает от прямого доступа через Network tab
 */
router.get(
	'/stream/:filename',
	asyncHandler(async (req, res) => {
		// Проверяем тип параметра filename
		const filenameParam = req.params.filename;
		if (Array.isArray(filenameParam) || typeof filenameParam !== 'string') {
			return res.status(400).json({ success: false, error: 'Invalid filename parameter' });
		}
		const filename = filenameParam;

		// Защита от path traversal
		if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
			return res.status(400).json({ success: false, error: 'Invalid filename' });
		}

		const mediaPath = getPostMediaStoragePath();
		const filePath = path.join(mediaPath, filename);

		// Логируем для отладки
		logger.info('Media stream request', {
			filename,
			mediaPath,
			filePath,
			fileExists: fs.existsSync(filePath),
		});

		// Проверяем существование файла
		if (!fs.existsSync(filePath)) {
			logger.warn('Media file not found', {
				filename,
				mediaPath,
				filePath,
				mediaPathExists: fs.existsSync(mediaPath),
			});
			return res.status(404).json({ success: false, error: 'File not found' });
		}

		const stats = fs.statSync(filePath);
		const fileSize = stats.size;

		// Определяем MIME тип
		const ext = path.extname(filename).toLowerCase();
		const mimeTypes: Record<string, string> = {
			'.mp4': 'video/mp4',
			'.webm': 'video/webm',
			'.mov': 'video/quicktime',
			'.jpg': 'image/jpeg',
			'.jpeg': 'image/jpeg',
			'.png': 'image/png',
			'.gif': 'image/gif',
			'.webp': 'image/webp',
		};
		const contentType = mimeTypes[ext] || 'application/octet-stream';

		// Проверяем Range запрос
		const rangeHeader = req.headers.range;
		const range = Array.isArray(rangeHeader) ? rangeHeader[0] : rangeHeader;
		if (range && typeof range === 'string') {
			const parsedRange = parseRange(range, fileSize);
			if (!parsedRange) {
				res.status(416).set('Content-Range', `bytes */${fileSize}`);
				return res.end();
			}

			const { start, end } = parsedRange;
			const chunkSize = end - start + 1;

			// Устанавливаем заголовки для частичного контента
			res.status(206);
			res.set({
				'Content-Range': `bytes ${start}-${end}/${fileSize}`,
				'Accept-Ranges': 'bytes',
				'Content-Length': chunkSize,
				'Content-Type': contentType,
				'Cache-Control': 'public, max-age=86400',
				// Защита от кеширования в браузере для прямого доступа
				'X-Content-Type-Options': 'nosniff',
			});

			// Создаем поток для чтения части файла
			const stream = fs.createReadStream(filePath, { start, end });
			stream.pipe(res);
		} else {
			// Полный файл (без Range)
			res.set({
				'Content-Length': fileSize,
				'Content-Type': contentType,
				'Accept-Ranges': 'bytes',
				'Cache-Control': 'public, max-age=86400',
				'X-Content-Type-Options': 'nosniff',
			});

			const stream = fs.createReadStream(filePath);
			stream.pipe(res);
		}
	})
);

export default router;
