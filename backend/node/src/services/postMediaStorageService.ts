/**
 * Сервис для работы с хранением медиа публикаций (постов)
 */
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'

// Конфигурация хранения медиа постов
const POST_MEDIA_PUBLIC_URL_PREFIX = '/api/media-posts'

/**
 * Определение пути для хранения медиа файлов
 * Использует ту же логику что и index.ts для статической раздачи
 */
export function getPostMediaStoragePath(): string {
	// Если задана переменная окружения - используем её
	if (process.env.POST_MEDIA_STORAGE_PATH) {
		console.log(`📁 Используется POST_MEDIA_STORAGE_PATH из env: ${process.env.POST_MEDIA_STORAGE_PATH}`)
		return process.env.POST_MEDIA_STORAGE_PATH
	}
	
	// Пробуем абсолютный путь для Docker
	const dockerPath = '/app/uploads/media_posts'
	if (fs.existsSync(dockerPath)) {
		console.log(`📁 Используется Docker путь: ${dockerPath}`)
		return dockerPath
	}
	
	// Локальная разработка
	const localPath = path.join(process.cwd(), 'uploads', 'media_posts')
	console.log(`📁 Используется локальный путь: ${localPath} (process.cwd()=${process.cwd()})`)
	return localPath
}

// Определяем путь один раз при загрузке модуля
const POST_MEDIA_STORAGE_PATH = getPostMediaStoragePath()
console.log(`📁 POST_MEDIA_STORAGE_PATH установлен: ${POST_MEDIA_STORAGE_PATH}`)

/**
 * Интерфейс для работы с хранилищем медиа постов
 */
export interface PostMediaStorageResult {
	filePath: string // Локальный путь к файлу
	publicUrl: string // Публичный URL для доступа к файлу
	fileSize: number
	fileHash: string
}

/**
 * Сохранение медиа файла для поста
 * @param fileBuffer - буфер с данными файла
 * @param filename - имя файла (опционально, будет сгенерировано если не указано)
 * @returns результат сохранения с путями и хэшем
 */
export const savePostMediaFile = async (
	fileBuffer: Buffer,
	filename?: string
): Promise<PostMediaStorageResult> => {
	console.log(`💾 savePostMediaFile вызван: filename=${filename || 'не указан'}, buffer size=${fileBuffer.length} bytes`)
	console.log(`📁 POST_MEDIA_STORAGE_PATH: ${POST_MEDIA_STORAGE_PATH}`)
	console.log(`📁 Директория существует: ${fs.existsSync(POST_MEDIA_STORAGE_PATH)}`)
	
	// Создаем директорию если её нет
	if (!fs.existsSync(POST_MEDIA_STORAGE_PATH)) {
		console.log(`📁 Создание директории: ${POST_MEDIA_STORAGE_PATH}`)
		fs.mkdirSync(POST_MEDIA_STORAGE_PATH, { recursive: true })
		console.log(`✅ Директория создана: ${fs.existsSync(POST_MEDIA_STORAGE_PATH)}`)
	}

	// Генерируем имя файла если не указано
	if (!filename) {
		const hash = crypto.createHash('sha256').update(fileBuffer).digest('hex')
		const extension = 'jpg' // По умолчанию jpg, можно определить по MIME типу
		filename = `${hash.substring(0, 16)}.${extension}`
		console.log(`📝 Сгенерировано имя файла: ${filename}`)
	}

	const filePath = path.join(POST_MEDIA_STORAGE_PATH, filename)
	console.log(`📝 Полный путь к файлу: ${filePath}`)

	// Сохраняем файл
	try {
		console.log(`💾 Запись файла ${filename} (${fileBuffer.length} bytes) в ${filePath}...`)
		fs.writeFileSync(filePath, fileBuffer)
		
		// Проверяем что файл действительно записан
		if (!fs.existsSync(filePath)) {
			throw new Error(`Файл не найден после записи: ${filePath}`)
		}
		
		const stats = fs.statSync(filePath)
		console.log(`✅ Файл успешно записан: ${filePath} (${stats.size} bytes)`)
		
		if (stats.size !== fileBuffer.length) {
			console.warn(`⚠️ Размер файла не совпадает! Ожидалось: ${fileBuffer.length}, получено: ${stats.size}`)
		}
	} catch (writeError: any) {
		console.error(`❌ Ошибка записи файла ${filename}:`, writeError.message)
		console.error(`   Путь: ${filePath}`)
		console.error(`   POST_MEDIA_STORAGE_PATH: ${POST_MEDIA_STORAGE_PATH}`)
		console.error(`   Директория существует: ${fs.existsSync(POST_MEDIA_STORAGE_PATH)}`)
		console.error(`   Права доступа к директории:`, fs.statSync(POST_MEDIA_STORAGE_PATH).mode.toString(8))
		console.error(`   Stack:`, writeError.stack)
		throw writeError
	}

	// Вычисляем хэш и размер
	const fileHash = crypto.createHash('sha256').update(fileBuffer).digest('hex')
	const fileSize = fileBuffer.length

	// Публичный URL (будет раздаваться через статический сервер)
	const publicUrl = `${POST_MEDIA_PUBLIC_URL_PREFIX}/${filename}`
	console.log(`🌐 Публичный URL: ${publicUrl}`)

	const result = {
		filePath,
		publicUrl,
		fileSize,
		fileHash,
	}
	
	console.log(`✅ savePostMediaFile завершен успешно:`, {
		filename,
		filePath,
		publicUrl,
		fileSize,
		fileExists: fs.existsSync(filePath)
	})
	
	return result
}

/**
 * Получение пути к файлу по публичному URL
 */
export const getPostMediaFilePathFromUrl = (publicUrl: string): string | null => {
	// Извлекаем имя файла из URL
	const filename = publicUrl.replace(POST_MEDIA_PUBLIC_URL_PREFIX + '/', '')
	if (!filename || filename.includes('..') || filename.includes('/')) {
		return null // Защита от path traversal
	}
	return path.join(POST_MEDIA_STORAGE_PATH, filename)
}

/**
 * Проверка существования файла
 */
export const postMediaFileExists = (publicUrl: string): boolean => {
	const filePath = getPostMediaFilePathFromUrl(publicUrl)
	if (!filePath) return false
	return fs.existsSync(filePath)
}

/**
 * Получение информации о файле
 */
export const getPostMediaFileInfo = (filename: string): { exists: boolean; path: string; size?: number } => {
	const filePath = path.join(POST_MEDIA_STORAGE_PATH, filename)
	const exists = fs.existsSync(filePath)
	
	if (!exists) {
		return { exists: false, path: filePath }
	}

	const stats = fs.statSync(filePath)
	return {
		exists: true,
		path: filePath,
		size: stats.size,
	}
}

