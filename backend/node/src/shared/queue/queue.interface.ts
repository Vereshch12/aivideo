/**
 * Интерфейс для системы очередей задач
 * Абстракция для легкого переключения между in-memory и Redis/Bull
 */

export interface IQueue {
	/**
	 * Добавить задачу в очередь
	 */
	add<T = unknown>(jobName: string, data: T, options?: QueueOptions): Promise<string>

	/**
	 * Обработать задачу
	 */
	process(jobName: string, handler: QueueHandler): void

	/**
	 * Получить статус задачи
	 */
	getJob(jobId: string): Promise<QueueJob | null>

	/**
	 * Удалить задачу
	 */
	remove(jobId: string): Promise<void>
}

export interface QueueOptions {
	delay?: number // Задержка в мс
	attempts?: number // Количество попыток
	backoff?: {
		type: 'fixed' | 'exponential'
		delay: number
	}
	priority?: number // Приоритет (выше = важнее)
}

export type QueueHandler<T = unknown> = (data: T) => Promise<void>

export interface QueueJob {
	id: string
	name: string
	data: unknown
	status: 'pending' | 'active' | 'completed' | 'failed'
	progress?: number
	error?: string
	createdAt: Date
	processedAt?: Date
}

