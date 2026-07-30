/**
 * Сервис для работы с GPU серверами
 */
import { apiClient } from '@/shared/api/client';
import { ApiResponse } from '@/shared/types';

export interface ServerCheckRequest {
	host: string;
	port: number;
	username: string;
	password: string;
	sudoPassword?: string;
}

export interface ServerSpecs {
	gpuName?: string;
	gpuMemory?: number;
	cudaVersion?: string;
	pythonVersion?: string;
	os?: string;
	totalMemory?: number;
	availableMemory?: number;
	cpuCores?: number;
}

export interface ServerCheckResult {
	success: boolean;
	suitable: boolean;
	specs?: ServerSpecs;
	error?: string;
}

export interface ServerCapacity {
	maxConcurrentTasks: number;
	availableModels: Array<{
		id: string;
		name: string;
		estimatedMemory: number;
		maxInstances: number;
	}>;
}

export interface GpuServer {
	_id: string;
	userId: string;
	name: string;
	host: string;
	port: number;
	username: string;
	isActive: boolean;
	isPaused?: boolean;
	isTest: boolean;
	priority: number;
	enabledModels?: string[];
	load?: {
		activeTasks?: number;
		maxConcurrentTasks?: number;
		currentGpuUtilization?: number;
		lastHealthCheck?: string;
		isHealthy?: boolean;
		averageTaskDuration?: number;
		queueLength?: number;
	};
	specs?: ServerSpecs;
	lastDeployStatus?: 'success' | 'failed' | 'pending';
	lastDeployAt?: string;
	lastDeployError?: string;
	createdAt?: string;
	updatedAt?: string;
}

export interface AddServerRequest {
	name: string;
	host: string;
	port: number;
	username: string;
	password: string;
	sudoPassword?: string;
	selectedModels?: string[];
}

/**
 * Проверка сервера
 */
export async function checkServer(data: ServerCheckRequest): Promise<{ check: ServerCheckResult; capacity: ServerCapacity }> {
	try {
		const response = await apiClient.post<ApiResponse<{ check: ServerCheckResult; capacity: ServerCapacity }>>(
			'/api/gpu-servers/check',
			data
		);
		
		if (!response.success || !response.data) {
			throw new Error(response.error || 'Server check failed');
		}
		
		return response.data;
	} catch (error: any) {
		throw new Error(error?.response?.data?.error || error?.message || 'Server check failed');
	}
}

/**
 * Добавление GPU сервера
 */
export async function addGpuServer(data: AddServerRequest): Promise<{ server: GpuServer }> {
	try {
		const response = await apiClient.post<ApiResponse<{ server: GpuServer }>>(
			'/api/gpu-servers',
			data
		);
		
		if (!response.success || !response.data) {
			throw new Error(response.error || 'Failed to add server');
		}
		
		return response.data;
	} catch (error: any) {
		throw new Error(error?.response?.data?.error || error?.message || 'Failed to add server');
	}
}

/**
 * Получение списка серверов пользователя
 */
export async function getUserGpuServers(): Promise<GpuServer[]> {
	try {
		const response = await apiClient.get<ApiResponse<{ servers: GpuServer[] }>>(
			'/api/gpu-servers'
		);
		
		if (!response.success || !response.data) {
			throw new Error(response.error || 'Failed to get servers');
		}
		
		return response.data.servers;
	} catch (error: any) {
		throw new Error(error?.response?.data?.error || error?.message || 'Failed to get servers');
	}
}

/**
 * Получение информации о сервере
 */
export async function getGpuServer(serverId: string): Promise<GpuServer> {
	try {
		const response = await apiClient.get<ApiResponse<{ server: GpuServer }>>(
			`/api/gpu-servers/${serverId}`
		);
		
		if (!response.success || !response.data) {
			throw new Error(response.error || 'Failed to get server');
		}
		
		return response.data.server;
	} catch (error: any) {
		throw new Error(error?.response?.data?.error || error?.message || 'Failed to get server');
	}
}

/**
 * Запуск деплоя на сервер
 */
export async function deployGpuServer(serverId: string): Promise<{ message: string; status: string }> {
	try {
		const response = await apiClient.post<ApiResponse<{ message: string; status: string }>>(
			`/api/gpu-servers/${serverId}/deploy`,
			{}
		);
		
		if (!response.success || !response.data) {
			throw new Error(response.error || 'Failed to start deployment');
		}
		
		return response.data;
	} catch (error: any) {
		throw new Error(error?.response?.data?.error || error?.message || 'Failed to start deployment');
	}
}

/**
 * Активация/деактивация сервера
 */
export async function toggleGpuServer(serverId: string, isActive: boolean): Promise<{ message: string; isActive: boolean }> {
	try {
		const response = await apiClient.patch<ApiResponse<{ message: string; isActive: boolean }>>(
			`/api/gpu-servers/${serverId}/toggle`,
			{ isActive }
		);
		
		if (!response.success || !response.data) {
			throw new Error(response.error || 'Failed to toggle server status');
		}
		
		return response.data;
	} catch (error: any) {
		throw new Error(error?.response?.data?.error || error?.message || 'Failed to toggle server status');
	}
}

/**
 * Постановка сервера на паузу / снятие с паузы
 */
export async function pauseGpuServer(serverId: string, isPaused: boolean): Promise<{ message: string; isPaused: boolean }> {
	try {
		const response = await apiClient.patch<ApiResponse<{ message: string; isPaused: boolean }>>(
			`/api/gpu-servers/${serverId}/pause`,
			{ isPaused }
		);
		
		if (!response.success || !response.data) {
			throw new Error(response.error || 'Failed to pause/resume server');
		}
		
		return response.data;
	} catch (error: any) {
		throw new Error(error?.response?.data?.error || error?.message || 'Failed to pause/resume server');
	}
}

/**
 * Обновление включенных моделей на сервере
 */
export async function updateServerModels(serverId: string, enabledModels: string[]): Promise<{ message: string; enabledModels: string[] }> {
	try {
		console.log('Calling updateServerModels API:', { serverId, enabledModels });
		const response = await apiClient.patch<ApiResponse<{ message: string; enabledModels: string[] }>>(
			`/api/gpu-servers/${serverId}/models`,
			{ enabledModels }
		);
		
		console.log('updateServerModels API response:', response);
		
		if (!response.success || !response.data) {
			throw new Error(response.error || 'Failed to update server models');
		}
		
		return response.data;
	} catch (error: any) {
		console.error('updateServerModels API error:', error);
		throw new Error(error?.response?.data?.error || error?.message || 'Failed to update server models');
	}
}

/**
 * Деактивация и очистка сервера
 */
export async function deactivateGpuServer(serverId: string): Promise<{ message: string }> {
	try {
		const response = await apiClient.delete<ApiResponse<{ message: string }>>(
			`/api/gpu-servers/${serverId}`
		);
		
		if (!response.success || !response.data) {
			throw new Error(response.error || 'Failed to deactivate server');
		}
		
		return response.data;
	} catch (error: any) {
		throw new Error(error?.response?.data?.error || error?.message || 'Failed to deactivate server');
	}
}

