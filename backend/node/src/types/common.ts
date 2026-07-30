// src/types/common.ts

export interface JwtPayload {
	userId: string
	iat?: number
	exp?: number
}

export interface ResourceInfo {
	gpu?: boolean
	cpu?: boolean
	capabilities?: string[]
	socketId?: string
}

export interface PendingTask {
	id: string
	userId: string
	prompt: string
	model?: string
	parameters?: Record<string, unknown>
	type?: string
	createdAt?: number
	status?: 'pending' | 'assigned' | 'completed'
}

export interface PublicUserSummary {
	id: string
	username: string
	pointsBalance?: number
	reputation?: number
	createdAt?: string
	avatarUrl?: string
}