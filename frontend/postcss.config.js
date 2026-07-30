module.exports = {
	plugins: {
		tailwindcss: {},
		autoprefixer: {
			// Поддержка последних 2 версий всех браузеров + iOS Safari 12+
			overrideBrowserslist: [
				'last 2 versions',
				'iOS >= 12',
				'Safari >= 12',
				'not dead',
			],
		},
	},
};
