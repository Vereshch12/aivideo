/**
 * Определяет базовый URL для API запросов
 * Использует относительный путь для production (через Nginx) или полный для development
 */
export function getApiBaseUrl(): string {
	if (typeof window === 'undefined') {
		// Server-side: используем переменную окружения или localhost
		return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
	}

	// Client-side: используем переменную окружения или определяем автоматически
	if (process.env.NEXT_PUBLIC_API_URL) {
		return process.env.NEXT_PUBLIC_API_URL;
	}

	// Для production (не localhost) используем относительный путь через Nginx
	if (window.location.hostname !== 'localhost') {
		return ''; // Относительный путь для production
	}

	// Только для localhost development
	return 'http://localhost:3000';
}

/**
 * Преобразует относительный URL в полный, если необходимо
 */
export function resolveApiUrl(url: string | null | undefined): string | null {
	if (!url) return null;
	
	// Если URL уже абсолютный (начинается с http), возвращаем как есть
	if (url.startsWith('http')) {
		return url;
	}

	// Добавляем базовый URL
	const apiBaseUrl = getApiBaseUrl();
	return `${apiBaseUrl}${url}`;
}
