/**
 * Логика автоплея видео с проверкой буфера
 */

import { hasEnoughBuffer } from '@/shared/utils/videoBufferMonitor';
import type { DevicePerformance } from '@/shared/utils/devicePerformance';

interface AutoplayAttemptOptions {
	videoElement: HTMLVideoElement;
	isMuted: boolean;
	performance: DevicePerformance;
	retryCount: number;
	maxRetries: number;
	retryDelays: number[];
	onSuccess: () => void;
	onRetry: (count: number) => void;
}

/**
 * Пытается запустить автоплей с проверкой буфера
 */
export async function attemptAutoplay({
	videoElement,
	isMuted,
	performance,
	retryCount,
	maxRetries,
	retryDelays,
	onSuccess,
	onRetry,
}: AutoplayAttemptOptions): Promise<void> {
	// Проверяем наличие минимального буфера перед попыткой воспроизведения
	if (!hasEnoughBuffer(videoElement, performance) && videoElement.readyState < 2) {
		// Недостаточно данных, ждем больше буфера
		if (retryCount < 10) {
			const delay = 200;
			setTimeout(() => {
				onRetry(retryCount + 1);
			}, delay);
		}
		return;
	}

	try {
		if (isMuted) {
			videoElement.muted = true;
		} else {
			videoElement.muted = false;
		}

		await videoElement.play();
		onSuccess();
	} catch (playError) {
		if (retryCount < maxRetries) {
			const delay = retryDelays[retryCount] || 1000;
			setTimeout(() => {
				onRetry(retryCount + 1);
			}, delay);
		} else {
			console.warn('Autoplay failed, will retry on media events');
		}
	}
}
