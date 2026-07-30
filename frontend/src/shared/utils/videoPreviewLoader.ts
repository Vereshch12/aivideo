/**
 * Утилита для предзагрузки превью видео (первый кадр)
 * Создает превью используя canvas для захвата первого кадра видео
 */

interface PreviewCache {
	previewUrl: string | null;
	loading: boolean;
	promise: Promise<string | null> | null;
}

const previewCache = new Map<string, PreviewCache>();

/**
 * Загружает превью видео (первый кадр) и возвращает URL
 * Использует кеш для избежания повторной загрузки
 */
export function loadVideoPreview(videoUrl: string): Promise<string | null> {
	// Проверяем кеш
	const cached = previewCache.get(videoUrl);
	if (cached) {
		if (cached.previewUrl) {
			return Promise.resolve(cached.previewUrl);
		}
		if (cached.promise) {
			return cached.promise;
		}
	}

	// Создаем promise для загрузки превью
	const promise = createVideoPreview(videoUrl);
	
	// Сохраняем в кеш
	previewCache.set(videoUrl, {
		previewUrl: null,
		loading: true,
		promise,
	});

	// Обрабатываем результат
	promise.then((previewUrl) => {
		const cached = previewCache.get(videoUrl);
		if (cached) {
			cached.previewUrl = previewUrl;
			cached.loading = false;
			cached.promise = null;
		}
	}).catch(() => {
		const cached = previewCache.get(videoUrl);
		if (cached) {
			cached.loading = false;
			cached.promise = null;
		}
	});

	return promise;
}

/**
 * Создает превью видео используя canvas
 */
function createVideoPreview(videoUrl: string): Promise<string | null> {
	return new Promise((resolve) => {
		if (typeof document === 'undefined' || typeof HTMLVideoElement === 'undefined') {
			resolve(null);
			return;
		}

		const video = document.createElement('video');
		video.preload = 'metadata';
		video.muted = true;
		video.playsInline = true;
		video.crossOrigin = 'anonymous';
		
		// Для iOS Safari используем хак с #t=0.001 для загрузки первого кадра
		const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
		const urlWithTime = isIOS && !videoUrl.includes('#t=') 
			? `${videoUrl}#t=0.001` 
			: videoUrl;

		video.src = urlWithTime;

		const onLoadedMetadata = () => {
			try {
				// Устанавливаем время на первый кадр
				video.currentTime = 0.1;
			} catch (error) {
				// Игнорируем ошибки
				resolve(null);
			}
		};

		const onSeeked = () => {
			try {
				const canvas = document.createElement('canvas');
				canvas.width = video.videoWidth || 1080;
				canvas.height = video.videoHeight || 1920;

				const ctx = canvas.getContext('2d');
				if (!ctx) {
					resolve(null);
					return;
				}

				// Рисуем кадр на canvas
				ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

				// Преобразуем canvas в blob URL
				canvas.toBlob((blob) => {
					if (blob) {
						const previewUrl = URL.createObjectURL(blob);
						resolve(previewUrl);
					} else {
						resolve(null);
					}
				}, 'image/jpeg', 0.8);
			} catch (error) {
				resolve(null);
			} finally {
				cleanup();
			}
		};

		const onError = () => {
			resolve(null);
			cleanup();
		};

		const cleanup = () => {
			video.removeEventListener('loadedmetadata', onLoadedMetadata);
			video.removeEventListener('seeked', onSeeked);
			video.removeEventListener('error', onError);
			video.src = '';
			video.load();
		};

		video.addEventListener('loadedmetadata', onLoadedMetadata, { once: true });
		video.addEventListener('seeked', onSeeked, { once: true });
		video.addEventListener('error', onError, { once: true });

		video.load();
	});
}

/**
 * Получает превью из кеша (если уже загружено)
 */
export function getCachedPreview(videoUrl: string): string | null {
	const cached = previewCache.get(videoUrl);
	return cached?.previewUrl || null;
}

/**
 * Проверяет, загружается ли превью
 */
export function isPreviewLoading(videoUrl: string): boolean {
	const cached = previewCache.get(videoUrl);
	return cached?.loading || false;
}

/**
 * Очищает кеш превью
 */
export function clearPreviewCache(videoUrl?: string) {
	if (videoUrl) {
		const cached = previewCache.get(videoUrl);
		if (cached?.previewUrl) {
			URL.revokeObjectURL(cached.previewUrl);
		}
		previewCache.delete(videoUrl);
	} else {
		// Очищаем весь кеш
		previewCache.forEach((cached) => {
			if (cached.previewUrl) {
				URL.revokeObjectURL(cached.previewUrl);
			}
		});
		previewCache.clear();
	}
}
