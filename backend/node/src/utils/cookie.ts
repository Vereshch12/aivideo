import { SerializeOptions, serialize } from 'cookie';

// Secure cookies только для HTTPS. Для HTTP (без SSL) устанавливаем false
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true' || (process.env.NODE_ENV === 'production' && process.env.HTTPS === 'true')
const COOKIE_SAME_SITE = (process.env.COOKIE_SAME_SITE as 'lax' | 'strict' | 'none') || 'lax'

export const cookieOptions = (
	opts?: Partial<SerializeOptions>
): SerializeOptions => {
	return {
		httpOnly: true,
		secure: COOKIE_SECURE,
		sameSite: COOKIE_SAME_SITE,
		path: '/',
		...opts,
	};
};

export const serializeCookie = (
	name: string,
	value: string,
	opts?: Partial<SerializeOptions>
) => {
	return serialize(name, value, cookieOptions(opts));
};