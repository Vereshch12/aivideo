/**
 * Определение стратегии preload для видео
 */

import type { DevicePerformance } from '@/shared/utils/devicePerformance';

export type PreloadStrategy = 'none' | 'metadata' | 'auto';

/**
 * Определяет стратегию preload в зависимости от состояния и производительности
 */
export function getPreloadStrategy(
	autoPlay: boolean,
	isDragging: boolean,
	performance: DevicePerformance
): PreloadStrategy {
	if (autoPlay && !isDragging) {
		// Для активного видео - адаптивная стратегия в зависимости от устройства
		if (performance === 'low') {
			// Для слабых устройств - только metadata, минимум данных
			return 'metadata';
		} else if (performance === 'medium') {
			// Для средних устройств - metadata для начала, потом auto
			return 'metadata';
		} else {
			// Для мощных устройств - можем использовать auto
			return 'metadata'; // Все равно начинаем с metadata для быстрого старта
		}
	} else {
		// Для неактивных видео - минимальная загрузка всегда
		return 'none';
	}
}
