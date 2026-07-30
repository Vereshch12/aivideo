/**
 * Мониторинг буфера видео и адаптивная настройка preload
 */

import type { DevicePerformance } from '@/shared/utils/devicePerformance';
import { 
	getMinBufferForPlay, 
	getMaxInitialBuffer 
} from '@/shared/utils/devicePerformance';
import { 
	hasEnoughBuffer, 
	getBufferAhead, 
	exceedsMaxBuffer 
} from '@/shared/utils/videoBufferMonitor';

interface BufferMonitoringOptions {
	videoElement: HTMLVideoElement;
	performance: DevicePerformance;
	autoPlay: boolean;
	userPaused: boolean;
	isPlaying: boolean;
	onAutoplayAttempt: () => void;
	onPreloadChange: (strategy: 'none' | 'metadata' | 'auto') => void;
}

/**
 * Запускает мониторинг буфера видео
 */
export function startBufferMonitoring({
	videoElement,
	performance,
	autoPlay,
	userPaused,
	isPlaying,
	onAutoplayAttempt,
	onPreloadChange,
}: BufferMonitoringOptions): () => void {
	const minBuffer = getMinBufferForPlay(performance);
	const maxBuffer = getMaxInitialBuffer(performance);

	const intervalId = window.setInterval(() => {
		if (!videoElement || !autoPlay || isPlaying) {
			return;
		}

		const buffered = videoElement.buffered;
		if (buffered.length > 0) {
			const bufferAhead = getBufferAhead(videoElement);

			// Если буфер больше максимума и видео не играет, замедляем загрузку
			if (exceedsMaxBuffer(videoElement, performance) && videoElement.readyState >= 3) {
				onPreloadChange('metadata');
			} else if (bufferAhead < minBuffer) {
				// Если буфера мало, ускоряем загрузку (но только если устройство не слишком слабое)
				if (performance !== 'low') {
					onPreloadChange('auto');
				}
			}

			// Если есть достаточно буфера для старта, пытаемся запустить
			if (hasEnoughBuffer(videoElement, performance) && !userPaused) {
				onAutoplayAttempt();
			}
		}
	}, 200);

	return () => {
		clearInterval(intervalId);
	};
}
