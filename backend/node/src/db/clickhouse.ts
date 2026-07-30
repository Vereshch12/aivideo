/**
 * ClickHouse подключение и конфигурация для аналитики
 */
import { createClient, ClickHouseClient } from '@clickhouse/client'
import { appConfig } from '../shared/config/app.config'
import { logger } from '../shared/logger/logger'

let clickhouseClient: ClickHouseClient | null = null

export const connectClickHouse = async (): Promise<void> => {
	if (!appConfig.clickhouse.enabled) {
		logger.info('ClickHouse disabled, skipping connection')
		return
	}

	try {
		// Сначала подключаемся без указания базы данных для создания базы
		const tempClient = createClient({
			host: `http://${appConfig.clickhouse.host}:${appConfig.clickhouse.port}`,
			username: appConfig.clickhouse.user,
			password: appConfig.clickhouse.password,
		})

		// Проверяем подключение
		await tempClient.ping()

		// Создаем базу данных если не существует
		try {
			await tempClient.exec({
				query: `CREATE DATABASE IF NOT EXISTS ${appConfig.clickhouse.database}`,
			})
		} catch (dbError) {
			logger.warn('Database might already exist', { error: (dbError as Error).message })
		}

		// Теперь подключаемся с указанием базы данных
		clickhouseClient = createClient({
			host: `http://${appConfig.clickhouse.host}:${appConfig.clickhouse.port}`,
			database: appConfig.clickhouse.database,
			username: appConfig.clickhouse.user,
			password: appConfig.clickhouse.password,
		})

		// Создаем таблицу events если не существует
		try {
			await clickhouseClient.exec({
				query: `
					CREATE TABLE IF NOT EXISTS events
					(
						timestamp DateTime DEFAULT now(),
						event_type String,
						event_category String,
						element_id String,
						element_text String,
						element_type String,
						page_path String,
						page_title String,
						user_id Nullable(String),
						session_id String,
						post_id Nullable(String),
						profile_id Nullable(String),
						search_query Nullable(String),
						generation_id Nullable(String),
						properties String,
						device_type String,
						browser String,
						browser_version String,
						os String,
						os_version String,
						screen_width Nullable(UInt16),
						screen_height Nullable(UInt16),
						referrer String,
						utm_source Nullable(String),
						utm_medium Nullable(String),
						utm_campaign Nullable(String),
						ip String,
						duration_seconds Nullable(UInt32)
					)
					ENGINE = MergeTree()
					PARTITION BY toYYYYMM(timestamp)
					ORDER BY (timestamp, event_type, event_category, element_id)
					TTL timestamp + INTERVAL 1 YEAR
					SETTINGS index_granularity = 8192
				`,
			})

			// Пытаемся добавить колонку duration_seconds если её нет (для существующих таблиц)
			try {
				await clickhouseClient.exec({
					query: `ALTER TABLE events ADD COLUMN IF NOT EXISTS duration_seconds Nullable(UInt32)`,
				})
			} catch (alterError) {
				// Колонка уже существует или другая ошибка - игнорируем
				logger.debug('Column duration_seconds might already exist', { error: (alterError as Error).message })
			}
		} catch (tableError) {
			logger.warn('Table might already exist', { error: (tableError as Error).message })
		}
		
		logger.info('ClickHouse connected', {
			host: appConfig.clickhouse.host,
			port: appConfig.clickhouse.port,
			database: appConfig.clickhouse.database,
		})
	} catch (error) {
		logger.error('ClickHouse connection error', error as Error)
		// Не бросаем ошибку, чтобы приложение могло работать без аналитики
		logger.warn('Application will continue without analytics')
	}
}

export const getClickHouseClient = (): ClickHouseClient | null => {
	if (!appConfig.clickhouse.enabled) {
		return null
	}
	return clickhouseClient
}

export const isClickHouseEnabled = (): boolean => {
	return appConfig.clickhouse.enabled && clickhouseClient !== null
}

export default clickhouseClient
