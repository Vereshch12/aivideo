/**
 * Утилиты для определения производительности устройства и сети
 * Используется для адаптации стратегии загрузки видео
 */

export type DevicePerformance = 'low' | 'medium' | 'high';
export type NetworkType = 'slow-2g' | '2g' | '3g' | '4g' | 'unknown';

interface NetworkInfo {
	effectiveType?: NetworkType;
	downlink?: number;
	saveData?: boolean;
}

/**
 * Определяет тип сети на основе NetworkInformation API
 */
export function detectNetworkType(): NetworkType {
	if (typeof window === 'undefined') return 'unknown';
	
	const connection = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
	
	if (!connection) return 'unknown';
	
	const effectiveType = connection.effectiveType;
	if (!effectiveType) return 'unknown';
	
	// Приводим к нашему типу
	if (effectiveType === 'slow-2g' || effectiveType === '2g') return '2g';
	if (effectiveType === '3g') return '3g';
	if (effectiveType === '4g') return '4g';
	
	return 'unknown';
}

/**
 * Получает информацию о сети
 */
export function getNetworkInfo(): NetworkInfo {
	if (typeof window === 'undefined') {
		return {};
	}
	
	const connection = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
	
	if (!connection) {
		return {};
	}
	
	return {
		effectiveType: detectNetworkType(),
		downlink: connection.downlink,
		saveData: connection.saveData,
	};
}

/**
 * Определяет производительность устройства на основе:
 * - Количества ядер CPU
 * - Объема памяти
 * - Типа сети
 */
export function detectDevicePerformance(): DevicePerformance {
	if (typeof window === 'undefined') return 'medium';
	
	// Проверка количества ядер CPU
	const cores = navigator.hardwareConcurrency || 4;
	
	// Проверка памяти (если доступно)
	const memory = (navigator as any).deviceMemory || 4;
	
	// Проверка сети
	const networkType = detectNetworkType();
	
	// Определяем уровень производительности
	if (cores <= 2 || memory <= 2 || networkType === 'slow-2g' || networkType === '2g') {
		return 'low';
	}
	if (cores <= 4 || memory <= 4 || networkType === '3g') {
		return 'medium';
	}
	return 'high';
}

/**
 * Получает минимальный буфер в секундах для воспроизведения видео
 * Зависит от производительности устройства
 */
export function getMinBufferForPlay(performance: DevicePerformance): number {
	switch (performance) {
		case 'low':
			return 1.0; // 1 секунда для слабых устройств
		case 'medium':
			return 1.5; // 1.5 секунды для средних
		default:
			return 2.0; // 2 секунды для мощных устройств
	}
}

/**
 * Получает максимальный начальный буфер в секундах
 * Зависит от производительности устройства
 */
export function getMaxInitialBuffer(performance: DevicePerformance): number {
	switch (performance) {
		case 'low':
			return 2.0; // Меньший буфер для слабых устройств
		case 'medium':
			return 3.0;
		default:
			return 5.0; // Больший буфер для мощных устройств
	}
}
