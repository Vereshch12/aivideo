import { useMemo } from 'react';
import { detectDevicePerformance } from '@/shared/utils/devicePerformance';

/**
 * Хук для оптимизации производительности на мобильных устройствах
 * Определяет, нужно ли использовать легкие эффекты вместо тяжелых
 */
export function usePerformanceOptimization() {
	const performance = useMemo(() => {
		if (typeof window === 'undefined') return 'medium';
		return detectDevicePerformance();
	}, []);

	const isLowPerformance = performance === 'low';
	const isMobile = useMemo(() => {
		if (typeof window === 'undefined') return false;
		return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
	}, []);

	// Для мобильных и слабых устройств используем более легкие эффекты
	const shouldUseLightEffects = isLowPerformance || isMobile;

	return {
		performance,
		isLowPerformance,
		isMobile,
		shouldUseLightEffects,
		// Оптимизированные значения для backdrop-filter
		backdropBlur: shouldUseLightEffects ? '8px' : '20px',
		backdropSaturate: shouldUseLightEffects ? '120%' : '180%',
		// Использовать will-change только когда нужно
		useWillChange: !shouldUseLightEffects,
	};
}
