import type { Config } from 'tailwindcss';

const config: Config = {
	content: [
		'./src/app/**/*.{js,ts,jsx,tsx,mdx}',
		'./src/features/**/*.{js,ts,jsx,tsx,mdx}',
		'./src/shared/**/*.{js,ts,jsx,tsx,mdx}',
		'./src/entities/**/*.{js,ts,jsx,tsx,mdx}',
	],
	theme: {
		extend: {
			colors: {
				primary: {
					50: '#f0e6ff',
					100: '#e0ccff',
					200: '#c299ff',
					300: '#a366ff',
					400: '#8533ff',
					500: '#6700e6',
					600: '#5200b8',
					700: '#3d008a',
					800: '#29005c',
					900: '#14002e',
				},
			},
			backgroundImage: {
				'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
				'gradient-conic':
					'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
			},
			height: {
				'screen-dynamic': 'calc(var(--vh, 1vh) * 100)',
				'screen-safe': 'calc(100vh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))',
			},
			minHeight: {
				'screen-dynamic': 'calc(var(--vh, 1vh) * 100)',
				'screen-safe': 'calc(100vh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))',
			},
			padding: {
				'safe-top': 'env(safe-area-inset-top, 0px)',
				'safe-right': 'env(safe-area-inset-right, 0px)',
				'safe-bottom': 'env(safe-area-inset-bottom, 0px)',
				'safe-left': 'env(safe-area-inset-left, 0px)',
			},
			margin: {
				'safe-top': 'env(safe-area-inset-top, 0px)',
				'safe-right': 'env(safe-area-inset-right, 0px)',
				'safe-bottom': 'env(safe-area-inset-bottom, 0px)',
				'safe-left': 'env(safe-area-inset-left, 0px)',
			},
			spacing: {
				'safe-top': 'env(safe-area-inset-top, 0px)',
				'safe-right': 'env(safe-area-inset-right, 0px)',
				'safe-bottom': 'env(safe-area-inset-bottom, 0px)',
				'safe-left': 'env(safe-area-inset-left, 0px)',
			},
		},
	},
	plugins: [],
};
export default config;
