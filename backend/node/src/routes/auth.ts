/**
 * API endpoints для аутентификации
 */
import express from 'express';
import {
	registerUser,
	loginUser,
	createAndSetAuthCookies,
	refreshAccessToken,
	revokeRefreshToken,
	verifyToken,
} from '../auth/authService';
import { ensureReferralCode, getReferralBonusInfo } from '../services/referralService';
import { userRepository } from '../features/user/lib/repositories/user.repository';
import { serializeCookie } from '../utils/cookie';
import { parse as parseCookie } from 'cookie';
import { AuthenticatedRequest, authenticateToken } from '../middleware/auth';
import { asyncHandler, successResponse, requireAuth } from '../shared/middleware/route.helpers';
import { UnauthenticatedError, NotFoundError } from '../shared/errors/app.error';

const parseDurationToSeconds = (timeString: string): number => {
	const match = timeString.match(/^(\d+)([dhms])$/);
	if (!match) return 15 * 60;
	const v = Number(match[1]);
	const u = match[2];
	const multipliers: Record<string, number> = { d: 86400, h: 3600, m: 60, s: 1 };
	return v * (multipliers[u] || 900);
}

const router = express.Router();

// GET /api/auth - информация о доступных методах
router.get('/', (req, res) => {
	res.json({
	  success: true,
	  message: 'Auth API',
	  endpoints: {
		register: 'POST /api/auth/register',
		login: 'POST /api/auth/login',
		logout: 'POST /api/auth/logout',
		me: 'GET /api/auth/me',
		refresh: 'POST /api/auth/refresh',
	  },
	});
  });

// POST /api/auth/register - регистрация
router.post('/register', asyncHandler(async (req, res) => {
	const { validateRegisterRequest } = await import('../shared/validators/auth.validator')
	let data;
	try {
		data = validateRegisterRequest(req.body);
	} catch (error: any) {
		return res.status(400).json({
			success: false,
			error: error.message || 'Validation failed',
		});
	}
	const result = await registerUser(data);
	if (!result || !result.user) {
		return res.status(500).json({
			success: false,
			error: 'Registration failed',
		});
	}
	await createAndSetAuthCookies(res, result.user.id);
	successResponse(res, result);
}))

// POST /api/auth/login - логин
router.post('/login', asyncHandler(async (req, res) => {
	const { validateLoginRequest } = await import('../shared/validators/auth.validator')
	let data;
	try {
		data = validateLoginRequest(req.body);
	} catch (error: any) {
		return res.status(400).json({
			success: false,
			error: error.message || 'Validation failed',
		});
	}
	try {
		const result = await loginUser(data);
		if (!result || !result.user) {
			return res.status(500).json({
				success: false,
				error: 'Login failed',
			});
		}
		await createAndSetAuthCookies(res, result.user.id);
		successResponse(res, result);
	} catch (error: any) {
		// Проверяем, является ли ошибка сообщением о бане
		try {
			const banInfo = JSON.parse(error.message);
			if (banInfo.type === 'banned') {
				return res.status(403).json({
					success: false,
					error: 'Account banned',
					banned: true,
					bannedUntil: banInfo.bannedUntil,
					isPermanent: banInfo.isPermanent,
					banReason: banInfo.banReason,
				});
			}
		} catch {
			// Если не JSON, значит обычная ошибка
		}
		// Для ошибок валидации логина (неправильный email/пароль) возвращаем 400
		if (error.message === 'Invalid credentials') {
			return res.status(400).json({
				success: false,
				error: error.message,
			});
		}
		throw error;
	}
}))

// POST /api/auth/logout - очистка cookie и выход
router.post('/logout', asyncHandler(async (req: AuthenticatedRequest, res) => {
	const cookieHeader = req.headers.cookie || '';
	const cookies = cookieHeader ? parseCookie(cookieHeader) : {};
	const refreshRaw = cookies['refresh_token'];
	if (refreshRaw) await revokeRefreshToken(refreshRaw);

	// КРИТИЧЕСКАЯ ЗАЩИТА: Сбрасываем device fingerprint при выходе
	if (req.user?.userId) {
		const { resetDeviceFingerprint } = await import('../middleware/pointsSecurity');
		resetDeviceFingerprint(req.user.userId);
	}

	res.setHeader('Set-Cookie', [
		serializeCookie('access_token', '', { maxAge: 0, expires: new Date(0) }),
		serializeCookie('refresh_token', '', { maxAge: 0, expires: new Date(0) }),
	]);
	successResponse(res, {});
}));

// GET /api/auth/me - получение текущего пользователя
router.get('/me', asyncHandler(async (req: AuthenticatedRequest, res) => {
	const cookieHeader = req.headers.cookie || '';
	const cookies = cookieHeader ? parseCookie(cookieHeader) : {};
	const access = cookies['access_token'];
	if (!access) {
		throw new UnauthenticatedError('Access token missing');
	}

	const payload = verifyToken(access);
	if (!payload?.userId) {
		throw new UnauthenticatedError('Access token invalid or expired');
	}

	const user = await userRepository.findById(payload.userId);
	if (!user) {
		throw new NotFoundError('User not found');
	}

	// Проверка бана
	const bannedUntil = (user as any).bannedUntil;
	const now = new Date();
	let isBanned = false;
	let isPermanent = false;
	
	// Проверяем поле bannedUntil
	// Если поле undefined или null - пользователь не забанен
	// Если поле Date - проверяем, не истек ли бан
	// Постоянный бан определяется как дата в далеком будущем (2099)
	if (bannedUntil !== undefined && bannedUntil !== null) {
		try {
			const banDate = new Date(bannedUntil);
			if (!isNaN(banDate.getTime())) {
				isBanned = banDate > now;
				// Постоянный бан определяется как дата в далеком будущем (2099)
				isPermanent = banDate.getFullYear() >= 2099;
			}
		} catch (e) {
			// Если не удалось создать Date, считаем что бан истек
			isBanned = false;
		}
	}
	// Если bannedUntil === undefined или null, пользователь не забанен
	
	if (isBanned) {
		return res.status(403).json({
			success: false,
			error: 'Account banned',
			banned: true,
			bannedUntil: bannedUntil,
			isPermanent,
			banReason: (user as any).banReason || 'No reason provided',
		});
	}

	successResponse(res, {
		user: {
			id: String(user._id),
			username: user.username,
			email: user.email,
			pointsBalance: user.pointsBalance,
			avatarUrl: (user as any).avatarUrl || '',
			bio: (user as any).bio || '',
			referralCode: (user as any).referralCode || null,
			referralBonus: (user as any).referralBonus ?? 15,
		},
	});
}));

// POST /api/auth/referral-code - генерация реферального кода для текущего пользователя
router.post('/referral-code', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const referralCode = await ensureReferralCode(userId);
	
	// Обновляем данные пользователя в ответе
	const user = await userRepository.findById(userId);
	if (!user) {
		throw new NotFoundError('User not found');
	}

	successResponse(res, {
		referralCode,
		user: {
			id: String(user._id),
			username: user.username,
			email: user.email,
			pointsBalance: user.pointsBalance,
			avatarUrl: (user as any).avatarUrl || '',
			bio: (user as any).bio || '',
			referralCode: (user as any).referralCode || null,
			referralBonus: (user as any).referralBonus ?? 15,
		},
	});
}));

// GET /api/auth/referral-bonus/:code - получение информации о реферальном бонусе по коду
router.get('/referral-bonus/:code', asyncHandler(async (req, res) => {
	const { code } = req.params;
	const bonusInfo = await getReferralBonusInfo(String(code));
	
	if (!bonusInfo) {
		return successResponse(res, { bonus: null, referrerUsername: null });
	}

	successResponse(res, bonusInfo);
}));

// POST /api/auth/refresh
router.post('/refresh', async (req, res, next) => {
	try {
		const cookieHeader = req.headers.cookie || '';
		const cookies = cookieHeader ? parseCookie(cookieHeader) : {};
		const refreshRaw = cookies['refresh_token'];
		if (!refreshRaw)
			return res
				.status(401)
				.json({ success: false, error: 'Refresh token missing' });

		const payload = await refreshAccessToken(refreshRaw);

		const accessMaxAge = Math.floor(
			parseDurationToSeconds(process.env.ACCESS_TOKEN_EXPIRES || '15m')
		);
		const refreshMaxAge = Math.floor(
			parseDurationToSeconds(process.env.REFRESH_TOKEN_EXPIRES_IN || '30d')
		);

		res.setHeader('Set-Cookie', [
			serializeCookie('access_token', payload.accessToken, {
				maxAge: accessMaxAge,
				httpOnly: true,
				secure: process.env.HTTPS === 'true',
				sameSite: 'lax',
				path: '/',
			}),
			serializeCookie('refresh_token', payload.refreshToken, {
				maxAge: refreshMaxAge,
				httpOnly: true,
				secure: process.env.HTTPS === 'true',
				sameSite: 'lax',
				path: '/',
			}),
		]);

		return res.json({ success: true, user: payload.user });
	} catch (err) {
		res.setHeader('Set-Cookie', [
			serializeCookie('access_token', '', { maxAge: 0, expires: new Date(0) }),
			serializeCookie('refresh_token', '', { maxAge: 0, expires: new Date(0) }),
		]);
		next(err);
	}
});

export default router;
