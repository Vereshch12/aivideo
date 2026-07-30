'use client';

import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

const THEME_KEY = 'app-theme';

export function useTheme() {
	const [theme, setThemeState] = useState<Theme>('dark');
	const [mounted, setMounted] = useState(false);

	// Загружаем тему из localStorage при монтировании
	useEffect(() => {
		const savedTheme = localStorage.getItem(THEME_KEY) as Theme | null;
		const initialTheme = (savedTheme && ['light', 'dark'].includes(savedTheme)) ? savedTheme : 'dark';
		setThemeState(initialTheme);
		document.documentElement.setAttribute('data-theme', initialTheme);
		setMounted(true);

		// Отслеживаем изменения data-theme атрибута для обновления темы в реальном времени
		const observer = new MutationObserver((mutations) => {
			mutations.forEach((mutation) => {
				if (mutation.type === 'attributes' && mutation.attributeName === 'data-theme') {
					const currentTheme = document.documentElement.getAttribute('data-theme') as Theme;
					if (currentTheme && ['light', 'dark'].includes(currentTheme)) {
						setThemeState(currentTheme);
					}
				}
			});
		});

		observer.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['data-theme'],
		});

		return () => {
			observer.disconnect();
		};
	}, []);

	const setTheme = (newTheme: Theme) => {
		setThemeState(newTheme);
		localStorage.setItem(THEME_KEY, newTheme);
		document.documentElement.setAttribute('data-theme', newTheme);
	};

	return { theme, setTheme, mounted };
}

export function initializeTheme() {
	if (typeof window === 'undefined') return;

	const savedTheme = localStorage.getItem(THEME_KEY) as Theme | null;
	const theme =
		savedTheme && ['light', 'dark'].includes(savedTheme) ? savedTheme : 'dark';
	document.documentElement.setAttribute('data-theme', theme);
}
