const withPWA = require('next-pwa')({
	dest: 'public',
	register: true,
	skipWaiting: true,
	disable: process.env.NODE_ENV === 'development',
	// Настройки для автоматического обновления в production
	buildExcludes: [/middleware-manifest\.json$/],
	runtimeCaching: [
		// Кэшируем только статические ресурсы (JS, CSS, изображения)
		{
			urlPattern: /^https?.*\/_next\/static\/.*/i,
			handler: 'CacheFirst',
			options: {
				cacheName: 'next-static',
				expiration: {
					maxEntries: 64,
					maxAgeSeconds: 365 * 24 * 60 * 60, // 1 год (статические файлы с хешами)
				},
			},
		},
		{
			urlPattern: /^https?.*\.(?:png|jpg|jpeg|svg|gif|webp|ico|woff|woff2|ttf|eot)$/i,
			handler: 'CacheFirst',
			options: {
				cacheName: 'static-assets',
				expiration: {
					maxEntries: 200,
					maxAgeSeconds: 30 * 24 * 60 * 60, // 30 дней
				},
			},
		},
		// API запросы НЕ кэшируем - всегда идем в сеть
		{
			urlPattern: /^https?.*\/api\/.*/i,
			handler: 'NetworkOnly',
			options: {
				cacheName: 'api-cache',
			},
		},
		// Для остальных страниц используем NetworkFirst с коротким кэшем
		{
			urlPattern: /^https?.*/,
			handler: 'NetworkFirst',
			options: {
				cacheName: 'pages-cache',
				expiration: {
					maxEntries: 50,
					maxAgeSeconds: 60 * 60, // 1 час для HTML страниц
				},
				networkTimeoutSeconds: 10,
			},
		},
	],
	// Автоматически обновлять service worker при изменениях
	sw: 'sw.js',
});

/** @type {import('next').NextConfig} */
const nextConfig = {
	images: {
		remotePatterns: [
			{
				protocol: 'https',
				hostname: '**',
			},
		],
	},
	webpack: config => {
		config.resolve.alias = {
			...config.resolve.alias,
			'@': require('path').resolve(__dirname, './src'),
		};
		return config;
	},
	// Увеличиваем таймауты для длительных запросов
	experimental: {
		serverActions: {
			bodySizeLimit: '10mb',
		},
		// Отключаем кэш для всех страниц в dev
		...(process.env.NODE_ENV === 'development' && {
			isrMemoryCacheSize: 0,
		}),
	},
	// Отключаем строгую проверку Server Actions в production для избежания ошибок
	onDemandEntries: {
		maxInactiveAge: 60 * 1000,
		pagesBufferLength: 5,
	},
	// Отключаем кэширование для всех страниц в dev режиме и динамических страниц в production
	headers: async () => {
		const isDev = process.env.NODE_ENV === 'development';
		const headers = [];
		
		// В dev режиме отключаем кэш для всех страниц
		if (isDev) {
			headers.push({
				source: '/:path*',
				headers: [
					{
						key: 'Cache-Control',
						value: 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
					},
					{
						key: 'Pragma',
						value: 'no-cache',
					},
					{
						key: 'Expires',
						value: '0',
					},
				],
			});
		} else {
			// В production отключаем кэш только для динамических страниц
			headers.push({
				source: '/generate',
				headers: [
					{
						key: 'Cache-Control',
						value: 'no-store, max-age=0',
					},
				],
			});
		}
		
		return headers;
	},
};

module.exports = withPWA(nextConfig);
