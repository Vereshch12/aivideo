/**
 * Утилита для мониторинга скорости сети и пропускной способности
 */

import { getNetworkInfo } from './devicePerformance';

export interface NetworkSpeedInfo {
	downlink: number; // Mbps
	isSlow: boolean;
	saveData: boolean;
	effectiveType: string;
}

/**
 * Получает информацию о скорости сети
 */
export function getNetworkSpeedInfo(): NetworkSpeedInfo {
	const networkInfo = getNetworkInfo();
	const downlink = networkInfo.downlink || 10; // По умолчанию 10 Mbps
	const effectiveType = networkInfo.effectiveType || '4g';
	const saveData = networkInfo.saveData || false;
	
	// Считаем медленной сетью: < 1 Mbps или slow-2g/2g
	const isSlow = downlink < 1 || effectiveType === 'slow-2g' || effectiveType === '2g';
	
	return {
		downlink,
		isSlow,
		saveData,
		effectiveType,
	};
}

/**
 * Подписывается на изменения состояния сети
 */
export function subscribeToNetworkChanges(
	callback: (info: NetworkSpeedInfo) => void
): () => void {
	if (typeof window === 'undefined') {
		return () => {};
	}
	
	const connection = (navigator as any).connection || 
	                   (navigator as any).mozConnection || 
	                   (navigator as any).webkitConnection;
	
	if (!connection) {
		// Если API недоступен, вызываем callback один раз с текущими данными
		callback(getNetworkSpeedInfo());
		return () => {};
	}
	
	const handleChange = () => {
		callback(getNetworkSpeedInfo());
	};
	
	connection.addEventListener('change', handleChange);
	
	return () => {
		connection.removeEventListener('change', handleChange);
	};
}
