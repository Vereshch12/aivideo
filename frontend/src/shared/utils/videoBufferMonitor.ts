/**
 * Утилиты для мониторинга буфера видео
 */

import type { DevicePerformance } from './devicePerformance';
import { getMinBufferForPlay, getMaxInitialBuffer } from './devicePerformance';

/**
 * Проверяет, достаточно ли буфера для воспроизведения
 */
export function hasEnoughBuffer(
	videoElement: HTMLVideoElement,
	performance: DevicePerformance
): boolean {
	const buffered = videoElement.buffered;
	if (buffered.length === 0) return false;
	
	const currentTime = videoElement.currentTime;
	const endTime = buffered.end(buffered.length - 1);
	const bufferedAhead = endTime - currentTime;
	const minBuffer = getMinBufferForPlay(performance);
	
	return bufferedAhead >= minBuffer || videoElement.readyState >= 3;
}

/**
 * Получает текущий размер буфера в секундах
 */
export function getBufferAhead(videoElement: HTMLVideoElement): number {
	const buffered = videoElement.buffered;
	if (buffered.length === 0) return 0;
	
	const currentTime = videoElement.currentTime;
	const endTime = buffered.end(buffered.length - 1);
	return Math.max(0, endTime - currentTime);
}

/**
 * Получает процент загруженного видео
 */
export function getBufferedPercent(videoElement: HTMLVideoElement): number {
	if (!videoElement.duration || !isFinite(videoElement.duration)) return 0;
	
	const buffered = videoElement.buffered;
	if (buffered.length === 0) return 0;
	
	let bufferedEnd = 0;
	for (let i = 0; i < buffered.length; i++) {
		bufferedEnd = Math.max(bufferedEnd, buffered.end(i));
	}
	
	return (bufferedEnd / videoElement.duration) * 100;
}

/**
 * Проверяет, превышен ли максимальный буфер
 */
export function exceedsMaxBuffer(
	videoElement: HTMLVideoElement,
	performance: DevicePerformance
): boolean {
	const bufferAhead = getBufferAhead(videoElement);
	const maxBuffer = getMaxInitialBuffer(performance);
	return bufferAhead > maxBuffer;
}
