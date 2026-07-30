/**
 * Структурированное логирование
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error'

interface LogContext {
	[key: string]: unknown
}

class Logger {
	private level: LogLevel
	private format: 'json' | 'text'

	constructor() {
		this.level = (process.env.LOG_LEVEL as LogLevel) || 'info'
		this.format = (process.env.LOG_FORMAT as 'json' | 'text') || 'json'
	}

	private shouldLog(level: LogLevel): boolean {
		const levels: LogLevel[] = ['debug', 'info', 'warn', 'error']
		return levels.indexOf(level) >= levels.indexOf(this.level)
	}

	private formatMessage(level: LogLevel, message: string, context?: LogContext): string {
		const timestamp = new Date().toISOString()
		const logEntry = {
			timestamp,
			level: level.toUpperCase(),
			message,
			...(context || {}),
		}

		if (this.format === 'json') {
			return JSON.stringify(logEntry)
		}

		// Text format для development
		return `[${timestamp}] [${level.toUpperCase()}] ${message} ${
			context ? JSON.stringify(context) : ''
		}`
	}

	private log(level: LogLevel, message: string, context?: LogContext): void {
		if (!this.shouldLog(level)) return

		const formatted = this.formatMessage(level, message, context)

		switch (level) {
			case 'error':
				console.error(formatted)
				break
			case 'warn':
				console.warn(formatted)
				break
			case 'info':
				console.info(formatted)
				break
			case 'debug':
				console.debug(formatted)
				break
		}
	}

	debug(message: string, context?: LogContext): void {
		this.log('debug', message, context)
	}

	info(message: string, context?: LogContext): void {
		this.log('info', message, context)
	}

	warn(message: string, context?: LogContext): void {
		this.log('warn', message, context)
	}

	error(message: string, error?: Error | unknown, context?: LogContext): void {
		const errorContext: LogContext = {
			...(context || {}),
		}

		if (error instanceof Error) {
			errorContext.error = {
				name: error.name,
				message: error.message,
				stack: error.stack,
			}
		} else if (error) {
			errorContext.error = error
		}

		this.log('error', message, errorContext)
	}
}

// Singleton instance
export const logger = new Logger()

