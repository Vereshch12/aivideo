import { Model, Schema, Document, Types } from 'mongoose';
import mongoose from '../db/mongo';

export interface IGpuServer {
	userId: Types.ObjectId; // Владелец сервера
	name: string; // Название сервера (для удобства пользователя)
	host: string; // IP или домен сервера
	port: number; // SSH порт (обычно 22)
	username: string; // SSH пользователь
	password: string; // SSH пароль (будет зашифрован)
	sudoPassword?: string; // Пароль для sudo (если отличается от SSH пароля, иначе используется password)
	isActive: boolean; // Активен ли сервер (для деактивации - удаление)
	isPaused: boolean; // Сервер на паузе (не принимает новые задачи, но остается в системе)
	isTest: boolean; // Тестовый сервер (для локальной разработки)
	priority: number; // Приоритет (меньше = выше приоритет, первый сервер = 0)
	
	// Управление моделями
	enabledModels?: string[]; // Какие модели включены на сервере ['local', 'image', 'text']
	
	// Загрузка и производительность
	load?: {
		activeTasks: number; // Текущее количество активных задач
		maxConcurrentTasks: number; // Максимальное количество параллельных задач
		currentGpuUtilization?: number; // Текущая загрузка GPU (0-100)
		lastHealthCheck?: Date; // Последняя проверка здоровья
		isHealthy?: boolean; // Здоров ли сервер
		averageTaskDuration?: number; // Средняя длительность задачи (мс)
		queueLength?: number; // Длина очереди на этом сервере
	};
	
	// Характеристики сервера (будут заполняться автоматически при деплое)
	specs?: {
		gpuName?: string;
		gpuMemory?: number; // GB
		cudaVersion?: string;
		pythonVersion?: string;
		os?: string;
		capabilities?: string[]; // ['video', 'image', 'audio']
		totalMemory?: number; // GB
		availableMemory?: number; // GB
		cpuCores?: number;
	};
	
	// Статус последнего деплоя
	lastDeployStatus?: 'success' | 'failed' | 'pending';
	lastDeployAt?: Date;
	lastDeployError?: string;
	
	// Метаданные
	createdAt?: Date;
	updatedAt?: Date;
}

export interface IGpuServerDocument extends IGpuServer, Document {}

const GpuServerSchema = new Schema<IGpuServerDocument>({
	userId: {
		type: Schema.Types.ObjectId,
		ref: 'User',
		required: true,
		index: true,
	},
	name: {
		type: String,
		required: true,
		trim: true,
		maxlength: 100,
	},
	host: {
		type: String,
		required: true,
		trim: true,
	},
	port: {
		type: Number,
		required: true,
		default: 22,
		min: 1,
		max: 65535,
	},
	username: {
		type: String,
		required: true,
		trim: true,
	},
	password: {
		type: String,
		required: true,
		// В будущем можно добавить шифрование
	},
	sudoPassword: {
		type: String,
		required: false,
		// Если не указан, используется password
	},
	isActive: {
		type: Boolean,
		default: true,
		index: true,
	},
	isPaused: {
		type: Boolean,
		default: false,
		index: true,
	},
	isTest: {
		type: Boolean,
		default: false,
		index: true,
	},
	priority: {
		type: Number,
		default: 0,
		index: true,
	},
	enabledModels: {
		type: [String],
		default: [],
	},
	load: {
		activeTasks: { type: Number, default: 0 },
		maxConcurrentTasks: { type: Number, default: 1 },
		currentGpuUtilization: { type: Number },
		lastHealthCheck: { type: Date },
		isHealthy: { type: Boolean, default: true },
		averageTaskDuration: { type: Number },
		queueLength: { type: Number, default: 0 },
	},
		specs: {
			gpuName: String,
			gpuMemory: Number,
			cudaVersion: String,
			pythonVersion: String,
			os: String,
			capabilities: [String],
			totalMemory: Number,
			availableMemory: Number,
			cpuCores: Number,
		},
	lastDeployStatus: {
		type: String,
		enum: ['success', 'failed', 'pending'],
	},
	lastDeployAt: Date,
	lastDeployError: String,
}, {
	timestamps: true,
});

// Индексы для быстрого поиска
GpuServerSchema.index({ userId: 1, isActive: 1 });
GpuServerSchema.index({ isActive: 1, priority: 1 });
GpuServerSchema.index({ isPaused: 1, isActive: 1 });
GpuServerSchema.index({ isTest: 1 });
GpuServerSchema.index({ host: 1, port: 1, username: 1 }); // Для проверки дубликатов
GpuServerSchema.index({ 'load.activeTasks': 1, 'load.maxConcurrentTasks': 1 });

const GpuServer =
	mongoose.models.GpuServer ||
	mongoose.model<IGpuServerDocument>('GpuServer', GpuServerSchema);

export default GpuServer;

