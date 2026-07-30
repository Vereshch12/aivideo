/**
 * Middleware для валидации запросов
 * Я вынес всю эту повторяющуюся логику сюда
 */
import { Request, Response, NextFunction } from 'express'
import { ValidationError } from '../errors/app.error'

type Validator<T> = (body: unknown) => T

/**
 * Обертка для валидации body запроса
 */
export const validateBody = <T>(validator: Validator<T>) => {
	return (req: Request, res: Response, next: NextFunction) => {
		try {
			req.body = validator(req.body)
			next()
		} catch (error) {
			if (error instanceof Error) {
				return res.status(400).json({
					success: false,
					error: error.message,
				})
			}
			next(error)
		}
	}
}

/**
 * Обработка ошибок валидации в async роутах
 */
export const handleValidationError = (error: unknown, res: Response, next: NextFunction) => {
	if (error instanceof Error && (error.message.includes('must be') || error instanceof ValidationError)) {
		return res.status(400).json({
			success: false,
			error: error.message,
		})
	}
	next(error)
}

