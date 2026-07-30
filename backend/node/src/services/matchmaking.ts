import { ResourceInfo, PendingTask } from '../types/common'

type ResourceEntry = ResourceInfo & {
	status: 'available' | 'busy'
	registeredAt: number
}

class MatchmakingService {
	private availableResources = new Map<string, ResourceEntry>()
	private pendingTasks: PendingTask[] = []

	registerResource(peerId: string, resourceInfo: ResourceInfo) {
		const entry: ResourceEntry = {
			...resourceInfo,
			status: 'available',
			registeredAt: Date.now(),
		}
		this.availableResources.set(peerId, entry)
		this.processPendingTasks()
		console.log(`Resource registered: ${peerId}`)
	}

	unregisterResource(peerId: string) {
		this.availableResources.delete(peerId)
		console.log(`Resource unregistered: ${peerId}`)
	}

	addTask(task: PendingTask) {
		const taskWithMeta: PendingTask = {
			...task,
			id: task.id || Date.now().toString(),
			createdAt: Date.now(),
			status: 'pending',
		}
		this.pendingTasks.push(taskWithMeta)
		return this.processPendingTasks()
	}

	processPendingTasks() {
		const available = Array.from(this.availableResources.entries()).filter(
			([, r]) => r.status === 'available'
		)

		if (available.length === 0 || this.pendingTasks.length === 0) {
			return null
		}

		const task = this.pendingTasks.shift()!
		const [peerId, resource] = available[0]
		resource.status = 'busy'
		this.availableResources.set(peerId, resource)

		return { task, assignedTo: peerId, resource } as const
	}

	releaseResource(peerId: string) {
		const resource = this.availableResources.get(peerId)
		if (resource) {
			resource.status = 'available'
			this.availableResources.set(peerId, resource)
		}
		this.processPendingTasks()
	}

	getStats() {
		const vals = Array.from(this.availableResources.values())
		return {
			availableResources: vals.filter(v => v.status === 'available').length,
			busyResources: vals.filter(v => v.status === 'busy').length,
			pendingTasks: this.pendingTasks.length,
		}
	}

	/** Только для тестов: сброс состояния */
	resetForTesting() {
		this.availableResources.clear()
		this.pendingTasks = []
	}
}

export default new MatchmakingService()
