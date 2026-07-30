/**
 * MongoDB подключение и конфигурация
 */
import mongoose from 'mongoose'
import { appConfig } from '../shared/config/app.config'
import { logger } from '../shared/logger/logger'

export const connectMongoDB = async () => {
	try {
		await mongoose.connect(appConfig.mongodb.uri)
		logger.info('MongoDB connected', {
			uri: appConfig.mongodb.uri.replace(/\/\/.*@/, '//***@'), // Скрываем credentials
		})
	} catch (error) {
		logger.error('MongoDB connection error', error as Error)
		throw error
	}
}

export default mongoose

