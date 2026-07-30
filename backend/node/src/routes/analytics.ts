/**
 * API endpoints для аналитики и статистики
 */
import express from 'express'
import { getClickHouseClient, isClickHouseEnabled } from '../db/clickhouse'
import { analyticsAuth, AnalyticsAuthRequest } from '../middleware/analyticsAuth'
import { asyncHandler, successResponse } from '../shared/middleware/route.helpers'
import { logger } from '../shared/logger/logger'
import { recordEvent } from '../services/analyticsService'
import pool from '../db/postgres'
import User from '../models/User'

const router = express.Router()

/**
 * Вспомогательная функция для создания WHERE условия с учетом периода
 */
const getPeriodCondition = (period: string, days: number | null): { where: string; and: string } => {
	if (period === 'all' || days === null) {
		return { where: '', and: '' }
	}
	return { where: `WHERE timestamp >= now() - INTERVAL ${days} DAY`, and: 'AND' }
}

/**
 * POST /api/analytics/event - Записать событие (публичный endpoint)
 */
router.post(
	'/event',
	express.json(),
	asyncHandler(async (req, res) => {
		const event = req.body
		
		// Валидация минимальных полей
		if (!event.event_type || !event.event_category) {
			return res.status(400).json({
				success: false,
				error: 'Missing required fields: event_type, event_category',
			})
		}

		// Записываем событие асинхронно
		recordEvent(event).catch(error => {
			logger.error('Failed to record analytics event', error as Error)
		})

		successResponse(res, { recorded: true })
	})
)

/**
 * GET /api/analytics/stats - Общая статистика (требует авторизации)
 */
router.get(
	'/stats',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d' } = req.query
		// Поддержка периода "all" для статистики за все время
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			// Общая статистика
			const totalEvents = await client.query({
				query: `SELECT count() as total FROM events ${periodCond.where}`,
				format: 'JSONEachRow',
			})

			const totalEventsData = await totalEvents.json() as Array<{ total: string }>
			const total = totalEventsData[0]?.total || '0'

			// Уникальные пользователи
			const uniqueUsers = await client.query({
				query: `SELECT uniqExact(user_id) as unique_users FROM events ${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} user_id IS NOT NULL AND user_id != ''`,
				format: 'JSONEachRow',
			})

			const uniqueUsersData = await uniqueUsers.json() as Array<{ unique_users: string }>
			const uniqueUsersCount = uniqueUsersData[0]?.unique_users || '0'

			// Всего пользователей в системе (из MongoDB)
			let totalUsers = 0
			try {
				totalUsers = await User.countDocuments()
			} catch (error) {
				logger.error('Failed to get total users count', error as Error)
			}

			// Активные сессии (последние 30 минут) - только активные сессии
			const activeSessions = await client.query({
				query: `SELECT uniqExact(session_id) as active_sessions FROM events WHERE timestamp >= now() - INTERVAL 30 MINUTE`,
				format: 'JSONEachRow',
			})

			const activeSessionsData = await activeSessions.json() as Array<{ active_sessions: string }>
			const activeSessionsCount = activeSessionsData[0]?.active_sessions || '0'

			// Статистика по действиям (лайки, просмотры постов) - комментарии не считаем
			const postLikes = await client.query({
				query: `
					SELECT count() as count
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						(event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like'))
				`,
				format: 'JSONEachRow',
			})

			// Просмотры постов из PostgreSQL post_views таблицы
			const pgClient = await pool.connect()
			let postViewsCount = 0
			try {
				if (isAllTime) {
					const postViewsResult = await pgClient.query('SELECT COUNT(*) as count FROM post_views')
					postViewsCount = Number(postViewsResult.rows[0]?.count || '0')
				} else {
					// PostgreSQL требует строковый формат для INTERVAL
					const postViewsResult = await pgClient.query(
						`SELECT COUNT(*) as count FROM post_views WHERE viewed_at >= NOW() - INTERVAL '${days} days'`
					)
					postViewsCount = Number(postViewsResult.rows[0]?.count || '0')
				}
			} catch (error) {
				logger.error('Failed to get post views from PostgreSQL', error as Error)
			} finally {
				pgClient.release()
			}

			const likesData = await postLikes.json() as Array<{ count: string }>

			successResponse(res, {
				period: isAllTime ? 'all' : `${days}d`,
				total_events: Number(total) || 0,
				unique_users: Number(uniqueUsersCount) || 0,
				total_users: totalUsers,
				active_sessions: Number(activeSessionsCount) || 0,
				post_likes: Number(likesData[0]?.count || '0'),
				post_views: postViewsCount,
			})
		} catch (error) {
			logger.error('Failed to get analytics stats', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch statistics',
			})
		}
	})
)

/**
 * GET /api/analytics/clicks/top - Топ кликов (требует авторизации)
 */
router.get(
	'/clicks/top',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { limit = '20', period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const limitNum = parseInt(limit as string, 10) || 20
		const periodCond = getPeriodCondition(period as string, days)

		try {
			const result = await client.query({
				query: `
					SELECT
						element_id,
						element_text,
						element_type,
						page_path,
						count() as click_count,
						uniqExact(user_id) as unique_users
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						event_category = 'click'
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY element_id, element_text, element_type, page_path
					ORDER BY click_count DESC
					LIMIT ${limitNum}
				`,
				format: 'JSONEachRow',
			})

			const data = await result.json()
			successResponse(res, { clicks: data })
		} catch (error) {
			logger.error('Failed to get top clicks', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch top clicks',
			})
		}
	})
)

/**
 * GET /api/analytics/clicks/by-page - Клики по страницам (требует авторизации)
 */
router.get(
	'/clicks/by-page',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', limit = '20' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)
		const limitNum = parseInt(limit as string, 10) || 20

		try {
			const result = await client.query({
				query: `
					SELECT
						page_path,
						count() as click_count,
						uniqExact(user_id) as unique_users,
						uniqExact(element_id) as unique_elements,
						avgIf(JSONExtractInt(properties, 'click_delay_ms'), JSONExtractInt(properties, 'click_delay_ms') > 0) as avg_click_delay_ms
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						event_category = 'click'
						AND page_path != ''
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY page_path
					ORDER BY click_count DESC
					LIMIT ${limitNum}
				`,
				format: 'JSONEachRow',
			})

			const data = await result.json()
			successResponse(res, { pages: data })
		} catch (error) {
			logger.error('Failed to get clicks by page', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch clicks by page',
			})
		}
	})
)

/**
 * GET /api/analytics/clicks/stats - Общая статистика по кликам
 */
router.get(
	'/clicks/stats',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			const result = await client.query({
				query: `
					SELECT
						count() as total_clicks,
						uniqExact(user_id) as unique_users,
						uniqExact(page_path) as unique_pages,
						uniqExact(element_id) as unique_elements,
						avgIf(JSONExtractInt(properties, 'click_delay_ms'), JSONExtractInt(properties, 'click_delay_ms') > 0) as avg_click_delay_ms
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						event_category = 'click'
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
				`,
				format: 'JSONEachRow',
			})

			const data = await result.json()
			successResponse(res, data[0] || {
				total_clicks: '0',
				unique_users: '0',
				unique_pages: '0',
				unique_elements: '0',
				avg_click_delay_ms: '0',
			})
		} catch (error) {
			logger.error('Failed to get clicks stats', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch clicks statistics',
			})
		}
	})
)

/**
 * GET /api/analytics/clicks/timeline - Временная линия кликов
 */
router.get(
	'/clicks/timeline',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			const result = await client.query({
				query: `
					SELECT
						toDate(timestamp) as date,
						count() as clicks,
						uniqExact(user_id) as unique_users,
						uniqExact(page_path) as unique_pages
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						event_category = 'click'
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY date
					ORDER BY date ASC
				`,
				format: 'JSONEachRow',
			})

			const data = await result.json()
			successResponse(res, { timeline: data })
		} catch (error) {
			logger.error('Failed to get clicks timeline', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch clicks timeline',
			})
		}
	})
)

/**
 * GET /api/analytics/clicks/by-element - Клики по элементам
 */
router.get(
	'/clicks/by-element',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', limit = '20' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)
		const limitNum = parseInt(limit as string, 10) || 20

		try {
			const result = await client.query({
				query: `
					SELECT
						element_id,
						element_text,
						element_type,
						count() as click_count,
						uniqExact(user_id) as unique_users,
						uniqExact(page_path) as pages_count,
						argMin(page_path, timestamp) as first_page,
						argMax(page_path, timestamp) as last_page
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						event_category = 'click'
						AND element_id != ''
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY element_id, element_text, element_type
					ORDER BY click_count DESC
					LIMIT ${limitNum}
				`,
				format: 'JSONEachRow',
			})

			const data = await result.json()
			successResponse(res, { elements: data })
		} catch (error) {
			logger.error('Failed to get clicks by element', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch clicks by element',
			})
		}
	})
)

/**
 * GET /api/analytics/clicks/by-user - Клики по пользователям
 */
router.get(
	'/clicks/by-user',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', limit = '20' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)
		const limitNum = parseInt(limit as string, 10) || 20

		try {
			const result = await client.query({
				query: `
					SELECT
						user_id,
						count() as click_count,
						uniqExact(page_path) as pages_clicked,
						uniqExact(element_id) as elements_clicked,
						min(timestamp) as first_click,
						max(timestamp) as last_click
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						event_category = 'click'
						AND user_id IS NOT NULL
						AND user_id != ''
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY user_id
					ORDER BY click_count DESC
					LIMIT ${limitNum}
				`,
				format: 'JSONEachRow',
			})

			const data = await result.json()
			successResponse(res, { users: data })
		} catch (error) {
			logger.error('Failed to get clicks by user', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch clicks by user',
			})
		}
	})
)

/**
 * GET /api/analytics/clicks/by-device - Клики по устройствам
 */
router.get(
	'/clicks/by-device',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', limit = '10' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)
		const limitNum = parseInt(limit as string, 10) || 10

		try {
			const result = await client.query({
				query: `
					SELECT
						device_type,
						count() as clicks,
						uniqExact(user_id) as unique_users,
						uniqExact(page_path) as pages_clicked
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						event_category = 'click'
						AND device_type != ''
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY device_type
					ORDER BY clicks DESC
					LIMIT ${limitNum}
				`,
				format: 'JSONEachRow',
			})

			const data = await result.json()
			successResponse(res, { devices: data })
		} catch (error) {
			logger.error('Failed to get clicks by device', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch clicks by device',
			})
		}
	})
)

/**
 * GET /api/analytics/clicks/by-browser - Клики по браузерам
 */
router.get(
	'/clicks/by-browser',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', limit = '10' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)
		const limitNum = parseInt(limit as string, 10) || 10

		try {
			const result = await client.query({
				query: `
					SELECT
						browser,
						count() as clicks,
						uniqExact(user_id) as unique_users,
						uniqExact(page_path) as pages_clicked
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						event_category = 'click'
						AND browser != ''
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY browser
					ORDER BY clicks DESC
					LIMIT ${limitNum}
				`,
				format: 'JSONEachRow',
			})

			const data = await result.json()
			successResponse(res, { browsers: data })
		} catch (error) {
			logger.error('Failed to get clicks by browser', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch clicks by browser',
			})
		}
	})
)

/**
 * GET /api/analytics/clicks/by-hour - Клики по часам дня
 */
router.get(
	'/clicks/by-hour',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			const result = await client.query({
				query: `
					SELECT
						toHour(timestamp) as hour,
						count() as clicks,
						uniqExact(user_id) as unique_users
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						event_category = 'click'
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY hour
					ORDER BY hour ASC
				`,
				format: 'JSONEachRow',
			})

			const data = await result.json()
			successResponse(res, { hours: data })
		} catch (error) {
			logger.error('Failed to get clicks by hour', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch clicks by hour',
			})
		}
	})
)

/**
 * GET /api/analytics/clicks/by-referrer - Клики по реферерам
 */
router.get(
	'/clicks/by-referrer',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', limit = '10' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)
		const limitNum = parseInt(limit as string, 10) || 10

		try {
			const result = await client.query({
				query: `
					SELECT
						if(referrer = '', 'Direct', referrer) as referrer,
						count() as clicks,
						uniqExact(user_id) as unique_users
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						event_category = 'click'
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY referrer
					ORDER BY clicks DESC
					LIMIT ${limitNum}
				`,
				format: 'JSONEachRow',
			})

			const data = await result.json()
			successResponse(res, { referrers: data })
		} catch (error) {
			logger.error('Failed to get clicks by referrer', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch clicks by referrer',
			})
		}
	})
)

/**
 * GET /api/analytics/clicks/paths - Пути кликов (навигация)
 */
router.get(
	'/clicks/paths',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', limit = '20' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)
		const limitNum = parseInt(limit as string, 10) || 20

		try {
			const result = await client.query({
				query: `
					SELECT
						JSONExtractString(properties, 'from_page') as from_page,
						page_path as to_page,
						element_text,
						count() as click_count,
						uniqExact(user_id) as unique_users
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						event_category = 'click'
						AND JSONExtractString(properties, 'from_page') != ''
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY from_page, to_page, element_text
					ORDER BY click_count DESC
					LIMIT ${limitNum}
				`,
				format: 'JSONEachRow',
			})

			const data = await result.json()
			successResponse(res, { paths: data })
		} catch (error) {
			logger.error('Failed to get click paths', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch click paths',
			})
		}
	})
)

/**
 * GET /api/analytics/search/stats - Статистика по поиску (требует авторизации)
 */
router.get(
	'/search/stats',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', limit = '20' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const limitNum = parseInt(limit as string, 10) || 20
		const periodCond = getPeriodCondition(period as string, days)

		try {
			// Топ поисковых запросов
			const topQueries = await client.query({
				query: `
					SELECT
						search_query,
						count() as search_count,
						uniqExact(user_id) as unique_users
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} event_category = 'search'
						AND search_query IS NOT NULL
						AND search_query != ''
					GROUP BY search_query
					ORDER BY search_count DESC
					LIMIT ${limitNum}
				`,
				format: 'JSONEachRow',
			})

			// Общая статистика поиска
			const totalSearches = await client.query({
				query: `SELECT count() as total FROM events ${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} event_category = 'search'`,
				format: 'JSONEachRow',
			})

			const topQueriesData = await topQueries.json()
			const totalSearchesData = await totalSearches.json() as Array<{ total: string }>

			successResponse(res, {
				total_searches: Number(totalSearchesData[0]?.total || '0'),
				top_queries: topQueriesData,
			})
		} catch (error) {
			logger.error('Failed to get search stats', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch search statistics',
			})
		}
	})
)

/**
 * GET /api/analytics/generation/stats - Статистика по генерации контента (требует авторизации)
 */
router.get(
	'/generation/stats',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			// Статистика по генерациям
			const generationStats = await client.query({
				query: `
					SELECT
						event_type,
						count() as count,
						uniqExact(user_id) as unique_users
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} event_category = 'generation'
					GROUP BY event_type
				`,
				format: 'JSONEachRow',
			})

			// Общее количество генераций
			const totalGenerations = await client.query({
				query: `SELECT count() as total FROM events ${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} event_type = 'generation_start'`,
				format: 'JSONEachRow',
			})

			// Успешные генерации
			const successfulGenerations = await client.query({
				query: `SELECT count() as total FROM events ${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} event_type = 'generation_complete'`,
				format: 'JSONEachRow',
			})

			const generationStatsData = await generationStats.json()
			const totalGenerationsData = await totalGenerations.json() as Array<{ total: string }>
			const successfulGenerationsData = await successfulGenerations.json() as Array<{ total: string }>

			const total = Number(totalGenerationsData[0]?.total || '0')
			const successful = Number(successfulGenerationsData[0]?.total || '0')
			const successRate = total > 0 ? (successful / total) * 100 : 0

			successResponse(res, {
				total_generations: total,
				successful_generations: successful,
				success_rate: Math.round(successRate * 100) / 100,
				by_type: generationStatsData,
			})
		} catch (error) {
			logger.error('Failed to get generation stats', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch generation statistics',
			})
		}
	})
)

/**
 * GET /api/analytics/publish/stats - Статистика по публикациям (требует авторизации)
 */
router.get(
	'/publish/stats',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			const publishStats = await client.query({
				query: `
					SELECT
						count() as total_publishes,
						uniqExact(user_id) as unique_publishers,
						uniqExact(post_id) as unique_posts
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} event_category = 'publish'
				`,
				format: 'JSONEachRow',
			})

			const data = await publishStats.json() as Array<{ total_publishes: string; unique_publishers: string; unique_posts: string }>
			const result = data[0] || { total_publishes: '0', unique_publishers: '0', unique_posts: '0' }
			successResponse(res, {
				total_publishes: Number(result.total_publishes || '0'),
				unique_publishers: Number(result.unique_publishers || '0'),
				unique_posts: Number(result.unique_posts || '0'),
			})
		} catch (error) {
			logger.error('Failed to get publish stats', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch publish statistics',
			})
		}
	})
)

/**
 * GET /api/analytics/engagement/stats - Статистика по вовлеченности (лайки, комментарии, просмотры)
 */
router.get(
	'/engagement/stats',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			// Просмотры
			const views = await client.query({
				query: `SELECT count() as total FROM events ${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} event_category = 'view'`,
				format: 'JSONEachRow',
			})

			// Лайки (клики на кнопку лайка)
			const likes = await client.query({
				query: `SELECT count() as total FROM events ${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} event_category = 'click' AND (element_id LIKE '%like%' OR element_text LIKE '%like%' OR element_text LIKE '%лайк%')`,
				format: 'JSONEachRow',
			})

			// Комментарии
			const comments = await client.query({
				query: `SELECT count() as total FROM events ${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} event_category = 'click' AND (element_id LIKE '%comment%' OR element_text LIKE '%comment%' OR element_text LIKE '%комментар%')`,
				format: 'JSONEachRow',
			})

			const viewsData = await views.json() as Array<{ total: string }>
			const likesData = await likes.json() as Array<{ total: string }>
			const commentsData = await comments.json() as Array<{ total: string }>

			successResponse(res, {
				views: Number(viewsData[0]?.total || '0'),
				likes: Number(likesData[0]?.total || '0'),
				comments: Number(commentsData[0]?.total || '0'),
			})
		} catch (error) {
			logger.error('Failed to get engagement stats', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch engagement statistics',
			})
		}
	})
)

/**
 * GET /api/analytics/timeline - Временная линия событий (требует авторизации)
 */
router.get(
	'/timeline',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', group = 'day' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const groupBy = group === 'hour' ? 'toStartOfHour(timestamp)' : 'toDate(timestamp)'
		const periodCond = getPeriodCondition(period as string, days)

		try {
			const result = await client.query({
				query: `
					SELECT
						${groupBy} as date,
						count() as event_count,
						uniqExact(user_id) as unique_users
					FROM events
					${periodCond.where}
					GROUP BY date
					ORDER BY date ASC
				`,
				format: 'JSONEachRow',
			})

			const data = await result.json()
			successResponse(res, { timeline: data })
		} catch (error) {
			logger.error('Failed to get timeline', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch timeline',
			})
		}
	})
)

/**
 * GET /api/analytics/pages/stats - Детальная статистика по страницам (требует авторизации)
 */
router.get(
	'/pages/stats',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			// Статистика по страницам: просмотры, клики, время на странице, уникальные пользователи (исключаем /dashboard и посты)
			const pageStats = await client.query({
				query: `
					SELECT
						page_path,
						countIf(event_type = 'page_view') as page_views,
						countIf(event_type = 'click') as clicks,
						sumIf(JSONExtractInt(properties, 'duration_seconds'), event_type = 'page_view_end') as time_tracked,
						avgIf(JSONExtractInt(properties, 'duration_seconds'), event_type = 'page_view_end') as avg_duration_seconds,
						maxIf(JSONExtractInt(properties, 'duration_seconds'), event_type = 'page_view_end') as max_duration_seconds,
						minIf(JSONExtractInt(properties, 'duration_seconds'), event_type = 'page_view_end') as min_duration_seconds,
						uniqExact(user_id) as unique_users,
						uniqExact(session_id) as unique_sessions
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						page_path != ''
						AND page_path NOT LIKE '/dashboard%'
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY page_path
					ORDER BY page_views DESC
				`,
				format: 'JSONEachRow',
			})

			// Действия пользователей на каждой странице (исключаем /dashboard и посты)
			const pageActions = await client.query({
				query: `
					SELECT
						page_path,
						event_type,
						event_category,
						count() as action_count,
						uniqExact(user_id) as unique_users
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						page_path != '' 
						AND event_category != 'view'
						AND page_path NOT LIKE '/dashboard%'
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY page_path, event_type, event_category
					ORDER BY page_path, action_count DESC
				`,
				format: 'JSONEachRow',
			})

			// Топ элементов на каждой странице (исключаем /dashboard и посты)
			const pageElements = await client.query({
				query: `
					SELECT
						page_path,
						element_id,
						element_text,
						element_type,
						count() as click_count,
						uniqExact(user_id) as unique_users
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						page_path != '' 
						AND event_type = 'click'
						AND element_id != ''
						AND page_path NOT LIKE '/dashboard%'
						AND page_path NOT LIKE '/post/%'
						AND page_path NOT LIKE '/posts/%'
					GROUP BY page_path, element_id, element_text, element_type
					ORDER BY page_path, click_count DESC
					LIMIT 100
				`,
				format: 'JSONEachRow',
			})

			const pageStatsData = await pageStats.json() as Array<{
				page_path: string
				page_views: string
				clicks: string
				time_tracked: string
				avg_duration_seconds: string
				max_duration_seconds: string
				min_duration_seconds: string
				unique_users: string
				unique_sessions: string
			}>

			const pageActionsData = await pageActions.json() as Array<{
				page_path: string
				event_type: string
				event_category: string
				action_count: string
				unique_users: string
			}>

			const pageElementsData = await pageElements.json() as Array<{
				page_path: string
				element_id: string
				element_text: string
				element_type: string
				click_count: string
				unique_users: string
			}>

			// Группируем действия и элементы по страницам
			const actionsByPage: Record<string, typeof pageActionsData> = {}
			const elementsByPage: Record<string, typeof pageElementsData> = {}

			for (const action of pageActionsData) {
				if (!actionsByPage[action.page_path]) {
					actionsByPage[action.page_path] = []
				}
				actionsByPage[action.page_path].push(action)
			}

			for (const element of pageElementsData) {
				if (!elementsByPage[element.page_path]) {
					elementsByPage[element.page_path] = []
				}
				elementsByPage[element.page_path].push(element)
			}

			// Объединяем данные
			const result = pageStatsData.map((page) => ({
				...page,
				actions: actionsByPage[page.page_path] || [],
				top_elements: (elementsByPage[page.page_path] || []).slice(0, 10),
			}))

			successResponse(res, { pages: result })
		} catch (error) {
			logger.error('Failed to get page stats', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch page statistics',
			})
		}
	})
)

/**
 * GET /api/analytics/pages/:pagePath - Детальная статистика по конкретной странице
 */
router.get(
	'/pages/:pagePath',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { pagePath } = req.params
		// Декодируем URL-encoded путь
		const decodedPagePath = decodeURIComponent(String(pagePath))
		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			// Общая статистика по странице
			const pageStats = await client.query({
				query: `
					SELECT
						countIf(event_type = 'page_view') as page_views,
						countIf(event_type = 'click') as clicks,
						countIf(event_type = 'page_view_end') as completed_visits,
						avgIf(JSONExtractInt(properties, 'duration_seconds'), event_type = 'page_view_end') as avg_duration_seconds,
						medianIf(JSONExtractInt(properties, 'duration_seconds'), event_type = 'page_view_end') as median_duration_seconds,
						maxIf(JSONExtractInt(properties, 'duration_seconds'), event_type = 'page_view_end') as max_duration_seconds,
						uniqExact(user_id) as unique_users,
						uniqExact(session_id) as unique_sessions
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} page_path = {pagePath:String}
				`,
				query_params: { pagePath: decodedPagePath },
				format: 'JSONEachRow',
			})

			// Временная линия по странице
			const timeline = await client.query({
				query: `
					SELECT
						toDate(timestamp) as date,
						countIf(event_type = 'page_view') as views,
						countIf(event_type = 'click') as clicks,
						avgIf(JSONExtractInt(properties, 'duration_seconds'), event_type = 'page_view_end') as avg_duration,
						uniqExact(user_id) as unique_users
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} page_path = {pagePath:String}
					GROUP BY date
					ORDER BY date ASC
				`,
				query_params: { pagePath: decodedPagePath },
				format: 'JSONEachRow',
			})

			// Все действия на странице
			const actions = await client.query({
				query: `
					SELECT
						event_type,
						event_category,
						element_id,
						element_text,
						element_type,
						count() as count,
						uniqExact(user_id) as unique_users
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						page_path = {pagePath:String}
						AND event_type != 'page_view'
						AND event_type != 'page_view_heartbeat'
					GROUP BY event_type, event_category, element_id, element_text, element_type
					ORDER BY count DESC
				`,
				query_params: { pagePath: decodedPagePath },
				format: 'JSONEachRow',
			})

			const statsData = await pageStats.json()
			const timelineData = await timeline.json()
			const actionsData = await actions.json()

			successResponse(res, {
				page_path: decodedPagePath,
				stats: statsData[0] || {},
				timeline: timelineData,
				actions: actionsData,
			})
		} catch (error) {
			logger.error('Failed to get page details', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch page details',
			})
		}
	})
)

/**
 * GET /api/analytics/posts - Статистика по постам
 */
router.get(
	'/posts',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			// Получаем все посты из PostgreSQL
			const pgClient = await pool.connect()
			try {
				const allPostsResult = await pgClient.query(`
					SELECT id, caption, description, post_type, original_prompt, created_at, created_by_user_id
					FROM posts
					ORDER BY created_at DESC
				`)
				const allPostIds = allPostsResult.rows.map((p: any) => p.id.toString())

				// Получаем статистику из ClickHouse для всех постов
				let postsData: any[] = []
				if (allPostIds.length > 0) {
					// ClickHouse не поддерживает IN с параметрами напрямую, используем строковую подстановку
					const postIdsStr = allPostIds.map((id: string) => `'${id.replace(/'/g, "''")}'`).join(',')
					const postsStats = await client.query({
						query: `
							SELECT
								post_id,
								countIf(event_type = 'page_view' AND post_id IS NOT NULL AND post_id != '') as views,
								countIf(event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like')) as likes,
								countIf(event_type = 'post_comment' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'comment')) as comments,
								countIf(event_type = 'post_share' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'share')) as shares,
								uniqExact(user_id) as unique_users
							FROM events
							${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
								post_id IS NOT NULL
								AND post_id != ''
								AND post_id IN (${postIdsStr})
							GROUP BY post_id
						`,
						format: 'JSONEachRow',
					})
					postsData = await postsStats.json()
				}

				// Получаем медиа для постов
				const mediaResult = await pgClient.query(`
					SELECT post_id, media_type, media_url, thumbnail_url, order_index, duration_seconds, file_size_bytes, width, height, fps
					FROM post_media
					WHERE post_id = ANY($1::int[])
					ORDER BY post_id, order_index ASC
				`, [allPostIds.map((id: string) => Number(id))])

				// Получаем информацию о продуктах для постов
				const productsResult = await pgClient.query(`
					SELECT pp.post_id, pp.product_id, pp.scene_number, pp.is_active, pp.relevance_score, pp.matched_keywords
					FROM post_products pp
					WHERE pp.post_id = ANY($1::int[]) AND pp.is_active = true
					ORDER BY pp.post_id, pp.scene_number
				`, [allPostIds.map((id: string) => Number(id))])

				// Получаем информацию о пользователях
				const userIds = [...new Set(allPostsResult.rows.map((p: any) => p.created_by_user_id))]
				const User = (await import('../models/User')).default
				const users = await User.find({ _id: { $in: userIds } }).lean()
				const usersMap = new Map(users.map((u: any) => [String(u._id), u]))

				// Объединяем данные
				const statsMap = new Map(postsData.map((p: any) => [p.post_id, p]))
				const mediaMap = new Map<number, any[]>()
				const productsMap = new Map<number, any[]>()

				mediaResult.rows.forEach((m: any) => {
					if (!mediaMap.has(m.post_id)) {
						mediaMap.set(m.post_id, [])
					}
					mediaMap.get(m.post_id)!.push(m)
				})

				productsResult.rows.forEach((p: any) => {
					if (!productsMap.has(p.post_id)) {
						productsMap.set(p.post_id, [])
					}
					productsMap.get(p.post_id)!.push(p)
				})

				const enrichedPosts = allPostsResult.rows.map((post: any) => {
					const stat = statsMap.get(post.id.toString()) || {
						post_id: post.id.toString(),
						views: '0',
						likes: '0',
						comments: '0',
						shares: '0',
						unique_users: '0',
					}
					
					const user = usersMap.get(post.created_by_user_id)
					
					return {
						...stat,
						post: {
							...post,
							user: user ? {
								_id: String(user._id),
								username: user.username,
								avatarUrl: (user as any).avatarUrl,
							} : null,
						},
						media: mediaMap.get(post.id) || [],
						products: productsMap.get(post.id) || [],
						media_count: (mediaMap.get(post.id) || []).length,
						products_count: (productsMap.get(post.id) || []).length,
					}
				})

				// Сортируем по просмотрам
				enrichedPosts.sort((a: any, b: any) => Number(b.views) - Number(a.views))

				successResponse(res, { posts: enrichedPosts })
			} finally {
				pgClient.release()
			}
		} catch (error) {
			logger.error('Failed to get posts stats', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch posts statistics',
			})
		}
	})
)

/**
 * GET /api/analytics/posts/top - Лучшие посты по разным параметрам
 */
router.get(
	'/posts/top',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', sort = 'views', limit = '50', offset = '0' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)
		const limitNum = parseInt(limit as string, 10) || 50
		const offsetNum = parseInt(offset as string, 10) || 0

		try {
			const pgClient = await pool.connect()
			try {
				// ВСЕГДА загружаем все посты из PostgreSQL (независимо от сортировки)
				// Это гарантирует, что все посты будут отображены, даже без статистики
				let postsResult: any
				
				if (sort === 'newest') {
					// Для новизны сортируем по дате создания
					postsResult = await pgClient.query(
						'SELECT id, caption, description, post_type, original_prompt, created_at, created_by_user_id FROM posts ORDER BY created_at DESC LIMIT $1 OFFSET $2',
						[limitNum, offsetNum]
					)
				} else {
					// Для других сортировок сначала получаем статистику из ClickHouse
					let orderBy = 'views DESC'
					if (sort === 'likes') {
						orderBy = 'likes DESC'
					} else if (sort === 'comments') {
						orderBy = 'comments DESC'
					} else if (sort === 'engagement') {
						orderBy = 'engagement DESC'
					}

					// Получаем топ постов из ClickHouse
					const postsStats = await client.query({
						query: `
							SELECT
								post_id,
								countIf(event_type = 'post_view' OR (event_type = 'page_view' AND (page_path LIKE '/posts/%' OR page_path LIKE '/post/%'))) as views,
								countIf(event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like')) as likes,
								countIf(event_type = 'post_comment' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'comment')) as comments,
								countIf(event_type = 'post_share' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'share')) as shares,
								uniqExact(user_id) as unique_users,
								(likes + comments * 2 + shares * 3) as engagement
							FROM events
							${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
								post_id IS NOT NULL
								AND post_id != ''
							GROUP BY post_id
							ORDER BY ${orderBy}
							LIMIT ${limitNum} OFFSET ${offsetNum}
						`,
						format: 'JSONEachRow',
					})

					const postsData = await postsStats.json()
					const postIds = postsData.map((p: any) => p.post_id).filter((id: any) => id && !isNaN(Number(id)))
					
					if (postIds.length > 0) {
						// Загружаем посты из PostgreSQL по ID из ClickHouse
						postsResult = await pgClient.query(`
							SELECT id, caption, description, post_type, original_prompt, created_at, created_by_user_id
							FROM posts
							WHERE id = ANY($1::int[])
						`, [postIds])
						
						// Сохраняем порядок из ClickHouse
						const postsMap = new Map(postsResult.rows.map((p: any) => [p.id.toString(), p]))
						postsResult.rows = postIds.map((id: string) => postsMap.get(id)).filter(Boolean)
					} else {
						// Если нет постов в ClickHouse, загружаем все из PostgreSQL
						postsResult = await pgClient.query(
							'SELECT id, caption, description, post_type, original_prompt, created_at, created_by_user_id FROM posts ORDER BY created_at DESC LIMIT $1 OFFSET $2',
							[limitNum, offsetNum]
						)
					}
				}

				const allPostIds = postsResult.rows.map((p: any) => p.id.toString())

				// Получаем статистику из ClickHouse для всех постов
				let postsData: any[] = []
				if (allPostIds.length > 0) {
					// ClickHouse не поддерживает IN с параметрами напрямую, используем строковую подстановку
					const postIdsStr = allPostIds.map((id: string) => `'${id.replace(/'/g, "''")}'`).join(',')
					const postsStats = await client.query({
						query: `
							SELECT
								post_id,
								countIf(event_type = 'post_view' OR (event_type = 'page_view' AND (page_path LIKE '/posts/%' OR page_path LIKE '/post/%'))) as views,
								countIf(event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like')) as likes,
								countIf(event_type = 'post_comment' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'comment')) as comments,
								countIf(event_type = 'post_share' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'share')) as shares,
								uniqExact(user_id) as unique_users,
								(likes + comments * 2 + shares * 3) as engagement
							FROM events
							${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
								post_id IS NOT NULL
								AND post_id != ''
								AND post_id IN (${postIdsStr})
							GROUP BY post_id
						`,
						format: 'JSONEachRow',
					})
					postsData = await postsStats.json()
				}

				// Получаем медиа для постов
				const mediaResult = await pgClient.query(`
					SELECT post_id, media_type, media_url, thumbnail_url, order_index, duration_seconds, file_size_bytes, width, height, fps
					FROM post_media
					WHERE post_id = ANY($1::int[])
					ORDER BY post_id, order_index ASC
				`, [allPostIds.map((id: string) => Number(id))])

				// Получаем информацию о продуктах для постов
				const productsResult = await pgClient.query(`
					SELECT pp.post_id, pp.product_id, pp.scene_number, pp.is_active, pp.relevance_score, pp.matched_keywords
					FROM post_products pp
					WHERE pp.post_id = ANY($1::int[]) AND pp.is_active = true
					ORDER BY pp.post_id, pp.scene_number
				`, [allPostIds.map((id: string) => Number(id))])

				// Получаем информацию о пользователях
				const userIds = [...new Set(postsResult.rows.map((p: any) => p.created_by_user_id))]
				const User = (await import('../models/User')).default
				const users = await User.find({ _id: { $in: userIds } }).lean()
				const usersMap = new Map(users.map((u: any) => [String(u._id), u]))

				// Объединяем данные
				const statsMap = new Map(postsData.map((p: any) => [p.post_id, p]))
				const mediaMap = new Map<number, any[]>()
				const productsMap = new Map<number, any[]>()

				mediaResult.rows.forEach((m: any) => {
					if (!mediaMap.has(m.post_id)) {
						mediaMap.set(m.post_id, [])
					}
					mediaMap.get(m.post_id)!.push(m)
				})

				productsResult.rows.forEach((p: any) => {
					if (!productsMap.has(p.post_id)) {
						productsMap.set(p.post_id, [])
					}
					productsMap.get(p.post_id)!.push(p)
				})

				const enrichedPosts = postsResult.rows.map((post: any) => {
					const stat = statsMap.get(post.id.toString()) || {
						post_id: post.id.toString(),
						views: '0',
						likes: '0',
						comments: '0',
						shares: '0',
						unique_users: '0',
						engagement: '0',
					}
					
					const user = usersMap.get(post.created_by_user_id)
					
					return {
						...stat,
						post: {
							...post,
							user: user ? {
								_id: String(user._id),
								username: user.username,
								avatarUrl: (user as any).avatarUrl,
							} : null,
						},
						media: mediaMap.get(post.id) || [],
						products: productsMap.get(post.id) || [],
						media_count: (mediaMap.get(post.id) || []).length,
						products_count: (productsMap.get(post.id) || []).length,
					}
				})

				successResponse(res, { posts: enrichedPosts, sort })
			} finally {
				pgClient.release()
			}
		} catch (error) {
			logger.error('Failed to get top posts', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch top posts',
			})
		}
	})
)

/**
 * GET /api/analytics/posts/top - Лучшие посты по разным параметрам
 * ВАЖНО: Этот роут должен быть ПЕРЕД /posts/:postId, чтобы не перехватывать запросы
 */
router.get(
	'/posts/top',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', sort = 'views', limit = '50', offset = '0' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)
		const limitNum = parseInt(limit as string, 10) || 50
		const offsetNum = parseInt(offset as string, 10) || 0

		try {
			const pgClient = await pool.connect()
			try {
				// ВСЕГДА загружаем все посты из PostgreSQL (независимо от сортировки)
				// Это гарантирует, что все посты будут отображены, даже без статистики
				let postsResult: any
				
				if (sort === 'newest') {
					// Для новизны сортируем по дате создания
					postsResult = await pgClient.query(
						'SELECT id, caption, description, post_type, original_prompt, created_at, created_by_user_id FROM posts ORDER BY created_at DESC LIMIT $1 OFFSET $2',
						[limitNum, offsetNum]
					)
				} else {
					// Для других сортировок сначала получаем статистику из ClickHouse
					let orderBy = 'views DESC'
					if (sort === 'likes') {
						orderBy = 'likes DESC'
					} else if (sort === 'comments') {
						orderBy = 'comments DESC'
					} else if (sort === 'engagement') {
						orderBy = 'engagement DESC'
					}

					// Получаем топ постов из ClickHouse
					const postsStats = await client.query({
						query: `
							SELECT
								post_id,
								countIf(event_type = 'post_view' OR (event_type = 'page_view' AND (page_path LIKE '/posts/%' OR page_path LIKE '/post/%'))) as views,
								countIf(event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like')) as likes,
								countIf(event_type = 'post_comment' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'comment')) as comments,
								countIf(event_type = 'post_share' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'share')) as shares,
								uniqExact(user_id) as unique_users,
								(likes + comments * 2 + shares * 3) as engagement
							FROM events
							${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
								post_id IS NOT NULL
								AND post_id != ''
							GROUP BY post_id
							ORDER BY ${orderBy}
							LIMIT ${limitNum} OFFSET ${offsetNum}
						`,
						format: 'JSONEachRow',
					})

					const postsData = await postsStats.json()
					const postIds = postsData.map((p: any) => p.post_id).filter((id: any) => id && !isNaN(Number(id)))
					
					if (postIds.length > 0) {
						// Загружаем посты из PostgreSQL по ID из ClickHouse
						postsResult = await pgClient.query(`
							SELECT id, caption, description, post_type, original_prompt, created_at, created_by_user_id
							FROM posts
							WHERE id = ANY($1::int[])
						`, [postIds])
						
						// Сохраняем порядок из ClickHouse
						const postsMap = new Map(postsResult.rows.map((p: any) => [p.id.toString(), p]))
						postsResult.rows = postIds.map((id: string) => postsMap.get(id)).filter(Boolean)
					} else {
						// Если нет постов в ClickHouse, загружаем все из PostgreSQL
						postsResult = await pgClient.query(
							'SELECT id, caption, description, post_type, original_prompt, created_at, created_by_user_id FROM posts ORDER BY created_at DESC LIMIT $1 OFFSET $2',
							[limitNum, offsetNum]
						)
					}
				}

				const allPostIds = postsResult.rows.map((p: any) => p.id.toString())

				// Получаем статистику из ClickHouse для всех постов
				let postsData: any[] = []
				if (allPostIds.length > 0) {
					// ClickHouse не поддерживает IN с параметрами напрямую, используем строковую подстановку
					const postIdsStr = allPostIds.map((id: string) => `'${id.replace(/'/g, "''")}'`).join(',')
					const postsStats = await client.query({
						query: `
							SELECT
								post_id,
								countIf(event_type = 'post_view' OR (event_type = 'page_view' AND (page_path LIKE '/posts/%' OR page_path LIKE '/post/%'))) as views,
								countIf(event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like')) as likes,
								countIf(event_type = 'post_comment' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'comment')) as comments,
								countIf(event_type = 'post_share' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'share')) as shares,
								uniqExact(user_id) as unique_users,
								(likes + comments * 2 + shares * 3) as engagement
							FROM events
							${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
								post_id IS NOT NULL
								AND post_id != ''
								AND post_id IN (${postIdsStr})
							GROUP BY post_id
						`,
						format: 'JSONEachRow',
					})
					postsData = await postsStats.json()
				}

				// Получаем медиа для постов
				const mediaResult = await pgClient.query(`
					SELECT post_id, media_type, media_url, thumbnail_url, order_index, duration_seconds, file_size_bytes, width, height, fps
					FROM post_media
					WHERE post_id = ANY($1::int[])
					ORDER BY post_id, order_index ASC
				`, [allPostIds.map((id: string) => Number(id))])

				// Получаем информацию о продуктах для постов
				const productsResult = await pgClient.query(`
					SELECT pp.post_id, pp.product_id, pp.scene_number, pp.is_active, pp.relevance_score, pp.matched_keywords
					FROM post_products pp
					WHERE pp.post_id = ANY($1::int[]) AND pp.is_active = true
					ORDER BY pp.post_id, pp.scene_number
				`, [allPostIds.map((id: string) => Number(id))])

				// Получаем информацию о пользователях
				const userIds = [...new Set(postsResult.rows.map((p: any) => p.created_by_user_id))]
				const User = (await import('../models/User')).default
				const users = await User.find({ _id: { $in: userIds } }).lean()
				const usersMap = new Map(users.map((u: any) => [String(u._id), u]))

				// Объединяем данные
				const statsMap = new Map(postsData.map((p: any) => [p.post_id, p]))
				const mediaMap = new Map<number, any[]>()
				const productsMap = new Map<number, any[]>()

				mediaResult.rows.forEach((m: any) => {
					if (!mediaMap.has(m.post_id)) {
						mediaMap.set(m.post_id, [])
					}
					mediaMap.get(m.post_id)!.push(m)
				})

				productsResult.rows.forEach((p: any) => {
					if (!productsMap.has(p.post_id)) {
						productsMap.set(p.post_id, [])
					}
					productsMap.get(p.post_id)!.push(p)
				})

				const enrichedPosts = postsResult.rows.map((post: any) => {
					const stat = statsMap.get(post.id.toString()) || {
						post_id: post.id.toString(),
						views: '0',
						likes: '0',
						comments: '0',
						shares: '0',
						unique_users: '0',
						engagement: '0',
					}
					
					const user = usersMap.get(post.created_by_user_id)
					
					return {
						...stat,
						post: {
							...post,
							user: user ? {
								_id: String(user._id),
								username: user.username,
								avatarUrl: (user as any).avatarUrl,
							} : null,
						},
						media: mediaMap.get(post.id) || [],
						products: productsMap.get(post.id) || [],
						media_count: (mediaMap.get(post.id) || []).length,
						products_count: (productsMap.get(post.id) || []).length,
					}
				})

				successResponse(res, { posts: enrichedPosts, sort })
			} finally {
				pgClient.release()
			}
		} catch (error) {
			logger.error('Failed to get top posts', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch top posts',
			})
		}
	})
)

/**
 * GET /api/analytics/posts/:postId - Детальная статистика по посту
 */
router.get(
	'/posts/:postId',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { postId } = req.params
		
		// Валидация: postId должен быть числом
		if (!postId || isNaN(Number(postId))) {
			return res.status(400).json({
				success: false,
				error: 'Invalid post ID',
			})
		}
		
		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			// Получаем статистику из ClickHouse
			const stats = await client.query({
				query: `
					SELECT
						countIf(event_type = 'page_view' AND post_id = {postId:String}) as views,
						countIf((event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like')) AND post_id = {postId:String}) as likes,
						countIf((event_type = 'post_comment' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'comment')) AND post_id = {postId:String}) as comments,
						countIf((event_type = 'post_share' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'share')) AND post_id = {postId:String}) as shares,
						uniqExact(user_id) as unique_users
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						post_id = {postId:String}
				`,
				query_params: { postId },
				format: 'JSONEachRow',
			})

			const timeline = await client.query({
				query: `
					SELECT
						toDate(timestamp) as date,
						countIf(event_type = 'page_view' AND post_id = {postId:String}) as views,
						countIf((event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like')) AND post_id = {postId:String}) as likes,
						countIf((event_type = 'post_comment' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'comment')) AND post_id = {postId:String}) as comments
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						post_id = {postId:String}
					GROUP BY date
					ORDER BY date ASC
				`,
				query_params: { postId },
				format: 'JSONEachRow',
			})

			const statsData = await stats.json()
			const timelineData = await timeline.json()

			// Получаем полную информацию о посте из PostgreSQL
			const pgClient = await pool.connect()
			try {
				const postResult = await pgClient.query(`
					SELECT id, caption, description, post_type, original_prompt, created_at, created_by_user_id
					FROM posts
					WHERE id = $1
				`, [postId])

				if (postResult.rows.length === 0) {
					return res.status(404).json({
						success: false,
						error: 'Post not found',
					})
				}

				const post = postResult.rows[0]

				// Получаем медиа
				const mediaResult = await pgClient.query(`
					SELECT post_id, media_type, media_url, thumbnail_url, order_index, duration_seconds, file_size_bytes, width, height, fps
					FROM post_media
					WHERE post_id = $1
					ORDER BY order_index ASC
				`, [postId])

				// Получаем продукты
				const productsResult = await pgClient.query(`
					SELECT pp.post_id, pp.product_id, pp.scene_number, pp.is_active, pp.relevance_score, pp.matched_keywords
					FROM post_products pp
					WHERE pp.post_id = $1 AND pp.is_active = true
					ORDER BY pp.scene_number
				`, [postId])

				// Получаем информацию о продуктах из MongoDB
				const Product = (await import('../models/Product')).default
				const productIds = productsResult.rows.map((p: any) => p.product_id).filter((id: any) => id)
				const products = productIds.length > 0 
					? await Product.find({ _id: { $in: productIds } }).lean()
					: []
				const productsMap = new Map(products.map((p: any) => [String(p._id), p]))

				// Обогащаем продукты информацией из MongoDB
				const enrichedProducts = productsResult.rows.map((p: any) => {
					const product = productsMap.get(p.product_id)
					return {
						...p,
						product: product ? {
							brand_name: product.brandName,
							product_name: product.productName,
							category: product.category,
							logo_description: product.logoDescription,
							visual_description: product.visualDescription,
						} : null,
					}
				})

				// Получаем информацию о пользователе
				const User = (await import('../models/User')).default
				const user = await User.findById(post.created_by_user_id).lean()

				successResponse(res, {
					post_id: postId,
					stats: statsData[0] || {},
					timeline: timelineData,
					post: {
						...post,
						user: user ? {
							_id: String(user._id),
							username: user.username,
							avatarUrl: (user as any).avatarUrl,
						} : null,
					},
					media: mediaResult.rows,
					products: enrichedProducts,
				})
			} finally {
				pgClient.release()
			}
		} catch (error) {
			logger.error('Failed to get post details', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch post details',
			})
		}
	})
)

/**
 * GET /api/analytics/products - Статистика по продуктам
 */
router.get(
	'/products',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			// Получаем все активные продукты из MongoDB
			const Product = (await import('../models/Product')).default
			const allProducts = await Product.find({ isActive: true }).lean()
			const productIds = allProducts.map(p => String(p._id))

				// Получаем статистику по каждому продукту из ClickHouse
				const pgClient = await pool.connect()
				try {
					const productsWithStats = await Promise.all(
						productIds.map(async (productId) => {
							// Статистика из ClickHouse
							const productStats = await client.query({
								query: `
									SELECT
										countIf(JSONExtractString(properties, 'product_id') = {productId:String}) as appearances,
										countIf(event_type = 'click' AND JSONExtractString(properties, 'product_id') = {productId:String}) as clicks,
										uniqExact(user_id) as unique_users
									FROM events
									${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
										JSONExtractString(properties, 'product_id') = {productId:String}
								`,
								query_params: { productId },
								format: 'JSONEachRow',
							})

							const statsData = await productStats.json() as Array<{
								appearances: string
								clicks: string
								unique_users: string
							}>

							// Получаем посты, в которые вставлен продукт
							const postsResult = await pgClient.query(`
								SELECT 
									pp.post_id,
									pp.scene_number,
									pp.is_active,
									pp.relevance_score,
									p.created_at,
									p.caption,
									p.post_type
								FROM post_products pp
								JOIN posts p ON pp.post_id = p.id
								WHERE pp.product_id = $1 AND pp.is_active = true
								ORDER BY p.created_at DESC
							`, [productId])

							// Находим продукт в MongoDB для получения дополнительной информации
							const product = allProducts.find(p => String(p._id) === productId)

						return {
							product_id: productId,
							product_name: product?.productName || 'Unknown',
							brand_name: product?.brandName || 'Unknown',
							category: product?.category || null,
							product_description: product?.visualDescription || null,
							visual_description: product?.visualDescription || null,
							logo_description: product?.logoDescription || null,
							appearances: Number(statsData[0]?.appearances || '0'),
							clicks: Number(statsData[0]?.clicks || '0'),
							unique_users: Number(statsData[0]?.unique_users || '0'),
							posts_count: postsResult.rows.length,
							posts: postsResult.rows.map(row => ({
								post_id: row.post_id,
								caption: row.caption,
								post_type: row.post_type,
								scene_number: row.scene_number,
								relevance_score: row.relevance_score,
								created_at: row.created_at,
							})),
						}
						})
					)

					// Сортируем по кликам
					productsWithStats.sort((a, b) => b.clicks - a.clicks)

					successResponse(res, { products: productsWithStats })
				} finally {
					pgClient.release()
				}
		} catch (error) {
			logger.error('Failed to get products stats', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch products statistics',
			})
		}
	})
)

/**
 * GET /api/analytics/posts/top - Лучшие посты по разным параметрам
 */
router.get(
	'/posts/top',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', sort = 'views', limit = '50', offset = '0' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)
		const limitNum = parseInt(limit as string, 10) || 50
		const offsetNum = parseInt(offset as string, 10) || 0

		try {
			const pgClient = await pool.connect()
			try {
				// ВСЕГДА загружаем все посты из PostgreSQL (независимо от сортировки)
				// Это гарантирует, что все посты будут отображены, даже без статистики
				let postsResult: any
				
				if (sort === 'newest') {
					// Для новизны сортируем по дате создания
					postsResult = await pgClient.query(
						'SELECT id, caption, description, post_type, original_prompt, created_at, created_by_user_id FROM posts ORDER BY created_at DESC LIMIT $1 OFFSET $2',
						[limitNum, offsetNum]
					)
				} else {
					// Для других сортировок сначала получаем статистику из ClickHouse
					let orderBy = 'views DESC'
					if (sort === 'likes') {
						orderBy = 'likes DESC'
					} else if (sort === 'comments') {
						orderBy = 'comments DESC'
					} else if (sort === 'engagement') {
						orderBy = 'engagement DESC'
					}

					// Получаем топ постов из ClickHouse
					const postsStats = await client.query({
						query: `
							SELECT
								post_id,
								countIf(event_type = 'post_view' OR (event_type = 'page_view' AND (page_path LIKE '/posts/%' OR page_path LIKE '/post/%'))) as views,
								countIf(event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like')) as likes,
								countIf(event_type = 'post_comment' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'comment')) as comments,
								countIf(event_type = 'post_share' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'share')) as shares,
								uniqExact(user_id) as unique_users,
								(likes + comments * 2 + shares * 3) as engagement
							FROM events
							${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
								post_id IS NOT NULL
								AND post_id != ''
							GROUP BY post_id
							ORDER BY ${orderBy}
							LIMIT ${limitNum} OFFSET ${offsetNum}
						`,
						format: 'JSONEachRow',
					})

					const postsData = await postsStats.json()
					const postIds = postsData.map((p: any) => p.post_id).filter((id: any) => id && !isNaN(Number(id)))
					
					if (postIds.length > 0) {
						// Загружаем посты из PostgreSQL по ID из ClickHouse
						postsResult = await pgClient.query(`
							SELECT id, caption, description, post_type, original_prompt, created_at, created_by_user_id
							FROM posts
							WHERE id = ANY($1::int[])
						`, [postIds])
						
						// Сохраняем порядок из ClickHouse
						const postsMap = new Map(postsResult.rows.map((p: any) => [p.id.toString(), p]))
						postsResult.rows = postIds.map((id: string) => postsMap.get(id)).filter(Boolean)
					} else {
						// Если нет постов в ClickHouse, загружаем все из PostgreSQL
						postsResult = await pgClient.query(
							'SELECT id, caption, description, post_type, original_prompt, created_at, created_by_user_id FROM posts ORDER BY created_at DESC LIMIT $1 OFFSET $2',
							[limitNum, offsetNum]
						)
					}
				}

				const allPostIds = postsResult.rows.map((p: any) => p.id.toString())

				// Получаем статистику из ClickHouse для всех постов
				let postsData: any[] = []
				if (allPostIds.length > 0) {
					// ClickHouse не поддерживает IN с параметрами напрямую, используем строковую подстановку
					const postIdsStr = allPostIds.map((id: string) => `'${id.replace(/'/g, "''")}'`).join(',')
					const postsStats = await client.query({
						query: `
							SELECT
								post_id,
								countIf(event_type = 'post_view' OR (event_type = 'page_view' AND (page_path LIKE '/posts/%' OR page_path LIKE '/post/%'))) as views,
								countIf(event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like')) as likes,
								countIf(event_type = 'post_comment' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'comment')) as comments,
								countIf(event_type = 'post_share' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'share')) as shares,
								uniqExact(user_id) as unique_users,
								(likes + comments * 2 + shares * 3) as engagement
							FROM events
							${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
								post_id IS NOT NULL
								AND post_id != ''
								AND post_id IN (${postIdsStr})
							GROUP BY post_id
						`,
						format: 'JSONEachRow',
					})
					postsData = await postsStats.json()
				}

				// Получаем медиа для постов
				const mediaResult = await pgClient.query(`
					SELECT post_id, media_type, media_url, thumbnail_url, order_index, duration_seconds, file_size_bytes, width, height, fps
					FROM post_media
					WHERE post_id = ANY($1::int[])
					ORDER BY post_id, order_index ASC
				`, [allPostIds.map((id: string) => Number(id))])

				// Получаем информацию о продуктах для постов
				const productsResult = await pgClient.query(`
					SELECT pp.post_id, pp.product_id, pp.scene_number, pp.is_active, pp.relevance_score, pp.matched_keywords
					FROM post_products pp
					WHERE pp.post_id = ANY($1::int[]) AND pp.is_active = true
					ORDER BY pp.post_id, pp.scene_number
				`, [allPostIds.map((id: string) => Number(id))])

				// Получаем информацию о пользователях
				const userIds = [...new Set(postsResult.rows.map((p: any) => p.created_by_user_id))]
				const User = (await import('../models/User')).default
				const users = await User.find({ _id: { $in: userIds } }).lean()
				const usersMap = new Map(users.map((u: any) => [String(u._id), u]))

				// Объединяем данные
				const statsMap = new Map(postsData.map((p: any) => [p.post_id, p]))
				const mediaMap = new Map<number, any[]>()
				const productsMap = new Map<number, any[]>()

				mediaResult.rows.forEach((m: any) => {
					if (!mediaMap.has(m.post_id)) {
						mediaMap.set(m.post_id, [])
					}
					mediaMap.get(m.post_id)!.push(m)
				})

				productsResult.rows.forEach((p: any) => {
					if (!productsMap.has(p.post_id)) {
						productsMap.set(p.post_id, [])
					}
					productsMap.get(p.post_id)!.push(p)
				})

				const enrichedPosts = postsResult.rows.map((post: any) => {
					const stat = statsMap.get(post.id.toString()) || {
						post_id: post.id.toString(),
						views: '0',
						likes: '0',
						comments: '0',
						shares: '0',
						unique_users: '0',
						engagement: '0',
					}
					
					const user = usersMap.get(post.created_by_user_id)
					
					return {
						...stat,
						post: {
							...post,
							user: user ? {
								_id: String(user._id),
								username: user.username,
								avatarUrl: (user as any).avatarUrl,
							} : null,
						},
						media: mediaMap.get(post.id) || [],
						products: productsMap.get(post.id) || [],
						media_count: (mediaMap.get(post.id) || []).length,
						products_count: (productsMap.get(post.id) || []).length,
					}
				})

				successResponse(res, { posts: enrichedPosts, sort })
			} finally {
				pgClient.release()
			}
		} catch (error) {
			logger.error('Failed to get top posts', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch top posts',
			})
		}
	})
)

/**
 * GET /api/analytics/users - Список пользователей с статистикой
 */
router.get(
	'/users',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { period = '7d', sort = 'activity', limit = '50', offset = '0' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)
		const limitNum = parseInt(limit as string, 10) || 50
		const offsetNum = parseInt(offset as string, 10) || 0

		try {
			// Получаем статистику по пользователям из ClickHouse
			let orderBy = 'event_count DESC'
			if (sort === 'newest') {
				// Для новизны нужно будет объединить с данными из MongoDB
				orderBy = 'event_count DESC'
			}

			const usersStats = await client.query({
				query: `
					SELECT
						user_id,
						count() as event_count,
						countIf(event_type = 'post_view' OR (event_type = 'page_view' AND (page_path LIKE '/posts/%' OR page_path LIKE '/post/%'))) as post_views,
						countIf(event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like')) as likes,
						countIf(event_type = 'post_comment' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'comment')) as comments,
						countIf(event_type = 'swipe' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'swipe')) as swipes,
						uniqExact(session_id) as sessions,
						min(timestamp) as first_seen,
						max(timestamp) as last_seen
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						user_id IS NOT NULL
						AND user_id != ''
					GROUP BY user_id
					ORDER BY ${orderBy}
					LIMIT ${limitNum} OFFSET ${offsetNum}
				`,
				format: 'JSONEachRow',
			})

			const usersData = await usersStats.json()

			// Получаем данные пользователей из MongoDB
			const userIds = usersData.map((u: any) => u.user_id).filter((id: any) => id)
			const users = userIds.length > 0 
				? await User.find({ _id: { $in: userIds } }).select('username email createdAt').lean()
				: []

			const usersMap = new Map(users.map((u: any) => [String(u._id), u]))

			const enrichedUsers = usersData.map((stat: any) => ({
				...stat,
				user: usersMap.get(stat.user_id) || null,
			}))

			// Если сортировка по новизне, сортируем по дате создания
			if (sort === 'newest') {
				enrichedUsers.sort((a: any, b: any) => {
					const aDate = a.user?.createdAt ? new Date(a.user.createdAt).getTime() : 0
					const bDate = b.user?.createdAt ? new Date(b.user.createdAt).getTime() : 0
					return bDate - aDate
				})
			}

			successResponse(res, { users: enrichedUsers, total: enrichedUsers.length })
		} catch (error) {
			logger.error('Failed to get users stats', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch users statistics',
			})
		}
	})
)

/**
 * GET /api/analytics/users/:userId - Детальная статистика по пользователю
 */
router.get(
	'/users/:userId',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		if (!isClickHouseEnabled()) {
			return res.status(503).json({
				success: false,
				error: 'Analytics service unavailable',
			})
		}

		const client = getClickHouseClient()
		if (!client) {
			return res.status(503).json({
				success: false,
				error: 'ClickHouse client not available',
			})
		}

		const { userId } = req.params
		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)
		const periodCond = getPeriodCondition(period as string, days)

		try {
			// Общая статистика пользователя
			const userStats = await client.query({
				query: `
					SELECT
						count() as total_events,
						countIf(event_type = 'post_view' OR (event_type = 'page_view' AND (page_path LIKE '/posts/%' OR page_path LIKE '/post/%'))) as post_views,
						countIf(event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like')) as likes,
						countIf(event_type = 'post_comment' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'comment')) as comments,
						countIf(event_type = 'swipe' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'swipe')) as swipes,
						uniqExact(session_id) as sessions,
						min(timestamp) as first_seen,
						max(timestamp) as last_seen
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} user_id = {userId:String}
				`,
				query_params: { userId },
				format: 'JSONEachRow',
			})

			// Временная линия активности
			const timeline = await client.query({
				query: `
					SELECT
						toDate(timestamp) as date,
						count() as events,
						countIf(event_type = 'post_view' OR (event_type = 'page_view' AND (page_path LIKE '/posts/%' OR page_path LIKE '/post/%'))) as views,
						countIf(event_type = 'post_like' OR (event_type = 'click' AND JSONExtractString(properties, 'action') = 'like')) as likes
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} user_id = {userId:String}
					GROUP BY date
					ORDER BY date ASC
				`,
				query_params: { userId },
				format: 'JSONEachRow',
			})

			// Топ страниц
			const topPages = await client.query({
				query: `
					SELECT
						page_path,
						count() as visits,
						avgIf(JSONExtractInt(properties, 'duration_seconds'), event_type = 'page_view_end') as avg_duration
					FROM events
					${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
						user_id = {userId:String}
						AND event_type = 'page_view'
					GROUP BY page_path
					ORDER BY visits DESC
					LIMIT 10
				`,
				query_params: { userId },
				format: 'JSONEachRow',
			})

			const statsData = await userStats.json()
			const timelineData = await timeline.json()
			const topPagesData = await topPages.json()

			// Получаем данные пользователя из MongoDB
			const user = await User.findById(userId).select('username email createdAt').lean()

			successResponse(res, {
				user_id: userId,
				user: user || null,
				stats: statsData[0] || {},
				timeline: timelineData,
				top_pages: topPagesData,
			})
		} catch (error) {
			logger.error('Failed to get user details', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch user details',
			})
		}
	})
)

/**
 * GET /api/analytics/auth/stats - Статистика по регистрациям и входам
 */
router.get(
	'/auth/stats',
	analyticsAuth,
	asyncHandler(async (req: AnalyticsAuthRequest, res) => {
		const { period = '7d' } = req.query
		const isAllTime = period === 'all'
		const days = isAllTime ? null : (period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 7)

		try {
			// Статистика регистраций
			const registrationsQuery = isAllTime
				? User.aggregate([
						{
							$group: {
								_id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
								count: { $sum: 1 },
							},
						},
						{
							$sort: { _id: 1 },
						},
					])
				: User.aggregate([
						{
							$match: {
								createdAt: { $gte: new Date(Date.now() - days! * 24 * 60 * 60 * 1000) },
							},
						},
						{
							$group: {
								_id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
								count: { $sum: 1 },
							},
						},
						{
							$sort: { _id: 1 },
						},
					])

			const registrations = await registrationsQuery.exec()

			// Общее количество регистраций
			const totalRegistrations = isAllTime
				? await User.countDocuments()
				: await User.countDocuments({
						createdAt: { $gte: new Date(Date.now() - days! * 24 * 60 * 60 * 1000) },
					})

			// Статистика входов из ClickHouse (если есть события login)
			const client = getClickHouseClient()
			let loginsData: any[] = []
			let totalLogins = 0

			if (client && isClickHouseEnabled()) {
				const periodCond = getPeriodCondition(period as string, days)
				const logins = await client.query({
					query: `
						SELECT
							toDate(timestamp) as date,
							count() as count
						FROM events
						${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
							event_type = 'login' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'login')
						GROUP BY date
						ORDER BY date ASC
					`,
					format: 'JSONEachRow',
				})

				const totalLoginsQuery = await client.query({
					query: `
						SELECT count() as total
						FROM events
						${periodCond.where} ${periodCond.where ? periodCond.and : 'WHERE'} 
							event_type = 'login' OR (event_type = 'action' AND JSONExtractString(properties, 'action') = 'login')
					`,
					format: 'JSONEachRow',
				})

				loginsData = await logins.json()
				const totalLoginsData = await totalLoginsQuery.json() as Array<{ total: string }>
				totalLogins = Number(totalLoginsData[0]?.total || '0')
			}

			successResponse(res, {
				period: isAllTime ? 'all' : `${days}d`,
				registrations: {
					total: totalRegistrations,
					timeline: registrations.map((r: any) => ({
						date: r._id,
						count: r.count,
					})),
				},
				logins: {
					total: totalLogins,
					timeline: loginsData.map((l: any) => ({
						date: l.date,
						count: Number(l.count || '0'),
					})),
				},
			})
		} catch (error) {
			logger.error('Failed to get auth stats', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch auth statistics',
			})
		}
	})
)

export default router
