/**
 * Обработка ошибок загрузки видео
 */

/**
 * Обрабатывает ошибки медиа-элемента
 */
export function handleMediaError(
	error: MediaError | null,
	mediaUrl: string,
	onRetry?: () => void
): string {
	if (!error) {
		return 'Error loading media';
	}

	let errorMessage = 'Error loading media';

	switch (error.code) {
		case error.MEDIA_ERR_ABORTED:
			// Пользователь прервал загрузку - не показываем ошибку
			return '';
		case error.MEDIA_ERR_NETWORK:
			errorMessage = 'Ошибка сети. Повторяем...';
			// Автоматический повтор через 1-2 секунды
			if (onRetry) {
				setTimeout(() => {
					onRetry();
				}, 2000);
			}
			break;
		case error.MEDIA_ERR_DECODE:
			// Ошибка декодирования - часто происходит из-за проблем с источником
			// Пробуем перезагрузить с небольшой задержкой
			errorMessage = 'Ошибка декодирования видео';
			if (onRetry) {
				// Несколько попыток с увеличивающейся задержкой
				let retryCount = 0;
				const maxRetries = 3;
				const retryWithDelay = () => {
					if (retryCount < maxRetries) {
						setTimeout(() => {
							onRetry();
							retryCount++;
							if (retryCount < maxRetries) {
								retryWithDelay();
							}
						}, 1000 * (retryCount + 1));
					}
				};
				retryWithDelay();
			}
			break;
		case error.MEDIA_ERR_SRC_NOT_SUPPORTED:
			errorMessage = 'Формат видео не поддерживается';
			break;
		default:
			// Для неизвестных ошибок (включая PIPELINE_ERROR_DISCONNECTED)
			// Пробуем перезагрузить
			if (error.message && error.message.includes('PIPELINE_ERROR_DISCONNECTED')) {
				errorMessage = 'Ошибка подключения к видео';
				if (onRetry) {
					// Для ошибок пайплайна пробуем перезагрузить с задержкой
					setTimeout(() => {
						onRetry();
					}, 1500);
				}
			} else {
				errorMessage = 'Ошибка загрузки видео';
			}
			break;
	}

	console.error('Media error:', {
		code: error.code,
		message: error.message,
		url: mediaUrl,
	});

	return errorMessage;
}
