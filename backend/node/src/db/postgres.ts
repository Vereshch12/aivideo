/**
 * PostgreSQL подключение и конфигурация
 */
import { Pool } from 'pg'
import { appConfig } from '../shared/config/app.config'
import { logger } from '../shared/logger/logger'

const pool = new Pool({
	host: appConfig.postgres.host,
	port: appConfig.postgres.port,
	database: appConfig.postgres.database,
	user: appConfig.postgres.user,
	password: appConfig.postgres.password,
	max: appConfig.postgres.maxConnections,
	idleTimeoutMillis: 30000,
	connectionTimeoutMillis: 2000,
})

export const connectPostgreSQL = async () => {
	try {
		const client = await pool.connect()
		logger.info('PostgreSQL connected', {
			host: appConfig.postgres.host,
			database: appConfig.postgres.database,
		})
		
		// Пропускаем REFRESH COLLATION VERSION - может вызывать ошибки в некоторых версиях PostgreSQL
		// Предупреждение о collation version не критично и не влияет на работу приложения
		
		client.release()
		
		// Применяем миграции после подключения
		const { runMigrations } = await import('./migrations')
		await runMigrations()
	} catch (error) {
		logger.error('PostgreSQL connection error', error as Error)
		throw error
	}
}

export default pool
