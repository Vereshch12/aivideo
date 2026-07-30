/**
 * In-memory очередь задач (для development или fallback)
 * В production лучше использовать Bull/Redis
 */

import { IQueue, QueueOptions, QueueHandler, QueueJob } from './queue.interface'
import { logger } from '../logger/logger'

interface JobEntry {
	id: string
	name: string
	data: unknown
	options: QueueOptions
	status: 'pending' | 'active' | 'completed' | 'failed'
	progress?: number
	error?: string
	createdAt: Date
	processedAt?: Date
	handler?: QueueHandler
}

export class MemoryQueue implements IQueue {
	private jobs = new Map<string, JobEntry>()
	private handlers = new Map<string, QueueHandler>()
	private processing = false

	async add<T = unknown>(jobName: string, data: T, options: QueueOptions = {}): Promise<string> {
		const jobId = `${jobName}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
		
		const job: JobEntry = {
			id: jobId,
			name: jobName,
			data,
			options,
			status: 'pending',
			createdAt: new Date(),
		}

		this.jobs.set(jobId, job)

		logger.debug('Job added to queue', { jobId, jobName })

		// Если есть обработчик, запускаем обработку
		if (this.handlers.has(jobName) && !this.processing) {
			this.processQueue()
		}

		return jobId
	}

	process(jobName: string, handler: QueueHandler): void {
		this.handlers.set(jobName, handler)
		logger.debug('Job processor registered', { jobName })
		
		// Запускаем обработку очереди
		if (!this.processing) {
			this.processQueue()
		}
	}

	async getJob(jobId: string): Promise<QueueJob | null> {
		const job = this.jobs.get(jobId)
		if (!job) return null

		return {
			id: job.id,
			name: job.name,
			data: job.data,
			status: job.status,
			progress: job.progress,
			error: job.error,
			createdAt: job.createdAt,
			processedAt: job.processedAt,
		}
	}

	async remove(jobId: string): Promise<void> {
		this.jobs.delete(jobId)
		logger.debug('Job removed', { jobId })
	}

	private async processQueue(): Promise<void> {
		if (this.processing) return
		this.processing = true

		try {
			// Находим pending задачи
			const pendingJobs = Array.from(this.jobs.values())
				.filter(job => job.status === 'pending')
				.sort((a, b) => (b.options.priority || 0) - (a.options.priority || 0))

			for (const job of pendingJobs) {
				const handler = this.handlers.get(job.name)
				if (!handler) continue

				job.status = 'active'
				job.processedAt = new Date()

				try {
					await handler(job.data)
					job.status = 'completed'
					logger.debug('Job completed', { jobId: job.id, jobName: job.name })
				} catch (error) {
					job.status = 'failed'
					job.error = (error as Error).message
					logger.error('Job failed', error as Error, { jobId: job.id, jobName: job.name })
					
					// Retry logic
					const attempts = (job.options.attempts || 1) - 1
					if (attempts > 0) {
						job.status = 'pending'
						job.options.attempts = attempts
						logger.debug('Job retry scheduled', { jobId: job.id, attempts })
					}
				}
			}
		} finally {
			this.processing = false
		}
	}
}

