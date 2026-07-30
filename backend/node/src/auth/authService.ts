/**
 * Сервис аутентификации
 */
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import User from '../models/User';
import { JwtPayload } from '../types/common';
import RefreshToken from '../models/RefreshToken';
import dotenv from 'dotenv';
import { serializeCookie } from '../utils/cookie';
import { generateReferralCode, validateReferralCode } from '../services/referralService';
import Transaction from '../models/Transaction';
import mongoose from 'mongoose';
dotenv.config();

const JWT_SECRET =
	process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const ACCESS_TOKEN_EXPIRES = process.env.ACCESS_TOKEN_EXPIRES || '15m';
const REFRESH_TOKEN_EXPIRES_IN = process.env.REFRESH_TOKEN_EXPIRES_IN || '30d';

const parseDurationToMs = (timeString: string): number => {
	const match = timeString.match(/^(\d+)([dhms])$/);
	if (!match) throw new Error('Invalid time format: ' + timeString);
	const value = parseInt(match[1], 10);
	const unit = match[2];
	switch (unit) {
		case 'd':
			return value * 24 * 60 * 60 * 1000;
		case 'h':
			return value * 60 * 60 * 1000;
		case 'm':
			return value * 60 * 1000;
		case 's':
			return value * 1000;
		default:
			throw new Error('Invalid time unit: ' + unit);
	}
};

const generateRefreshToken = () => {
	return crypto.randomBytes(64).toString('hex');
};

const hashRefreshToken = (token: string) => {
	return crypto.createHash('sha256').update(token).digest('hex');
};

const createRefreshToken = async (userId: string) => {
	const rawToken = generateRefreshToken();
	const tokenHash = hashRefreshToken(rawToken);
	const expiresAt = new Date(
		Date.now() + parseDurationToMs(REFRESH_TOKEN_EXPIRES_IN)
	);

	await RefreshToken.findOneAndUpdate(
		{ userId: userId },
		{ tokenHash, expiresAt, createdAt: new Date() },
		{ upsert: true, new: true, setDefaultsOnInsert: true }
	);

	return { rawToken, expiresAt };
};

export const revokeRefreshToken = async (rawToken: string) => {
	const tokenHash = hashRefreshToken(rawToken);
	await RefreshToken.deleteOne({ tokenHash }).exec();
};

/**
 * Генерация JWT токена
 */
export const generateToken = (userId: string) => {
	return (jwt.sign as any)({ userId } as JwtPayload, JWT_SECRET, {
		expiresIn: ACCESS_TOKEN_EXPIRES,
	});
};

/**
 * Верификация JWT токена
 */
export const verifyToken = (token: string) => {
	try {
		return jwt.verify(token, JWT_SECRET) as JwtPayload;
	} catch (error) {
		return null;
	}
};

export const createAndSetAuthCookies = async (res: any, userId: string) => {
	const accessToken = generateToken(userId);
	const { rawToken: refreshTokenValue, expiresAt } = await createRefreshToken(
		userId
	);

	const accessMaxAgeSeconds = Math.floor(
		parseDurationToMs(ACCESS_TOKEN_EXPIRES) / 1000
	);
	const refreshMaxAgeSeconds = Math.floor(
		parseDurationToMs(REFRESH_TOKEN_EXPIRES_IN) / 1000
	);

	res.setHeader('Set-Cookie', [
		serializeCookie('access_token', accessToken, {
			maxAge: accessMaxAgeSeconds,
		}),
		serializeCookie('refresh_token', refreshTokenValue, {
			maxAge: refreshMaxAgeSeconds,
		}),
	]);
};

export const refreshAccessToken = async (rawRefreshToken: string) => {
	const tokenHash = hashRefreshToken(rawRefreshToken);
	const tokenDoc = await RefreshToken.findOne({ tokenHash }).exec();
	if (!tokenDoc) throw new Error('Invalid refresh token');

	if (tokenDoc.expiresAt < new Date()) {
		await RefreshToken.deleteOne({ _id: tokenDoc._id });
		throw new Error('Refresh token expired');
	}

	const user = await User.findById(tokenDoc.userId).exec();
	if (!user || !user.isActive) {
		await RefreshToken.deleteOne({ _id: tokenDoc._id });
		throw new Error('User not found or disabled');
	}

	const { rawToken: newRefreshRaw, expiresAt } = await createRefreshToken(
		String(user._id)
	);

	const newAccessToken = generateToken(String(user._id));

	return {
		accessToken: newAccessToken,
		refreshToken: newRefreshRaw,
		refreshTokenExpiresAt: expiresAt,
		user: {
			id: String(user._id),
			username: user.username,
			email: user.email,
			pointsBalance: user.pointsBalance,
		},
	};
};
/**
 * Регистрация нового пользователя
 */
export const registerUser = async (opts: {
	username: string;
	email: string;
	password: string;
	referralCode?: string;
}) => {
	const { username, email, password, referralCode } = opts;
	// Проверка существующего пользователя
	const existingUser = await User.findOne({
		$or: [{ email }, { username }],
	});

	if (existingUser) {
		throw new Error('User with this email or username already exists');
	}

	// Валидация и поиск реферера (если указан код)
	let referredBy: string | null = null;
	let referralBonus = 0; // Бонус за регистрацию по рефералке
	let referrerUsername: string | null = null;

	if (referralCode) {
		referredBy = await validateReferralCode(referralCode);
		if (!referredBy) {
			throw new Error('Invalid referral code');
		}

		// Получаем информацию о реферере и его бонус
		const referrer = await User.findById(referredBy).select('username referralBonus').exec();
		if (referrer) {
			referrerUsername = referrer.username;
			// Используем бонус реферера или дефолт 15
			referralBonus = referrer.referralBonus ?? 15;
		} else {
			// Если реферер не найден, используем дефолт
			referralBonus = 15;
		}
	}

	// Хэширование пароля
	const passwordHash = await bcrypt.hash(password, 10);

	// Генерация уникального реферального кода для нового пользователя
	const userReferralCode = await generateReferralCode();

	// Начальный баланс: если есть рефералка - 15, если нет - 10
	const initialBalance = referralBonus > 0 ? referralBonus : 10;

	// Создание пользователя
	const user = new User({
		username,
		email,
		passwordHash,
		pointsBalance: initialBalance, // Устанавливаем начальный баланс
		referralCode: userReferralCode,
		referredBy: referredBy || undefined,
	});

	await user.save();
	
	// Убеждаемся что баланс установлен правильно
	if (user.pointsBalance !== initialBalance) {
		user.pointsBalance = initialBalance;
		await user.save();
	}

	// Создаем транзакцию для welcome bonus (всегда, даже без рефералки)
	// Используем fromUserId = toUserId (система начисляет), чтобы транзакция не показывалась пригласившему
	const welcomeBonusAmount = initialBalance;
	const transaction = new Transaction({
		fromUserId: new mongoose.Types.ObjectId(String(user._id)),
		toUserId: new mongoose.Types.ObjectId(String(user._id)),
		amount: welcomeBonusAmount, // Используем initialBalance
		type: 'reward',
		status: 'completed',
		completedAt: new Date(),
		metadata: {
			description: referredBy 
				? `Welcome bonus for registration via referral from ${referrerUsername || 'user'}`
				: 'Welcome bonus for registration',
			rewardReason: referredBy ? 'referral_registration' : 'welcome_bonus',
		},
	});
	await transaction.save();

	// Если регистрация по рефералке - начисляем пригласившему +5 поинтов
	if (referredBy) {
		// КРИТИЧЕСКАЯ ЗАЩИТА: Валидация referredBy
		if (!mongoose.Types.ObjectId.isValid(referredBy)) {
			console.error(`[Referral] Invalid referrer ID format: ${referredBy}`);
		} else {
			const referrer = await User.findById(referredBy).exec();
			if (referrer) {
				const referrerBonus = 5;
				const normalizedReferrerId = String(referredBy).trim();
				
				// КРИТИЧЕСКАЯ ЗАЩИТА: Используем атомарное начисление через pointsRepository
				try {
					const { pointsRepository } = await import('../features/points/lib/repositories/points.repository');
					const credited = await pointsRepository.creditPoints(normalizedReferrerId, referrerBonus);
					if (!credited) {
						console.error(`[Referral] Failed to credit registration bonus to referrer ${normalizedReferrerId}`);
					} else {
						// Создаем транзакцию для пригласившего
						const referrerTransaction = new Transaction({
							fromUserId: new mongoose.Types.ObjectId(String(user._id)),
							toUserId: new mongoose.Types.ObjectId(normalizedReferrerId),
							amount: referrerBonus,
							type: 'reward',
							status: 'completed',
							completedAt: new Date(),
							metadata: {
								description: `Referral registration bonus for ${user.username || 'user'}`,
								rewardReason: 'referrer_registration_bonus',
							},
						});
						await referrerTransaction.save();
						console.log(`[Referral] Awarded ${referrerBonus} points to referrer ${normalizedReferrerId} for new user ${user._id} registration`);
					}
				} catch (error: any) {
					console.error(`[Referral] Error crediting registration bonus to referrer ${normalizedReferrerId}:`, error);
				}
			}
		}
	}
	
	// Проверяем что транзакция сохранилась с правильной суммой
	const savedTransaction = await Transaction.findById(transaction._id).exec();
	if (savedTransaction && savedTransaction.amount !== welcomeBonusAmount) {
		console.error(`Warning: Transaction amount mismatch. Expected ${welcomeBonusAmount}, got ${savedTransaction.amount}`);
	}

	// Генерация JWT токена
	const userIdStr = String(user._id);

	// Перезагружаем пользователя из БД чтобы убедиться что баланс сохранен правильно
	const savedUser = await User.findById(user._id).select('pointsBalance').exec();
	const actualBalance = savedUser?.pointsBalance ?? initialBalance;
	
	// Если баланс не совпадает - это ошибка, но продолжаем с тем что есть
	if (savedUser && savedUser.pointsBalance !== initialBalance) {
		console.error(`Warning: User balance mismatch. Expected ${initialBalance}, got ${savedUser.pointsBalance}`);
	}
	
	return {
		user: {
			id: userIdStr,
			username: user.username,
			email: user.email,
			pointsBalance: actualBalance, // Используем фактический баланс из БД
		},
		referralBonus: referralBonus > 0 ? {
			amount: referralBonus,
			referrerUsername: referrerUsername || null,
		} : undefined,
		welcomeBonus: initialBalance, // Всегда возвращаем welcome bonus сумму
	};
};

/**
 * Логин пользователя
 */
export const loginUser = async (opts: { email: string; password: string }) => {
	const { email, password } = opts;
	// Поиск пользователя
	const user = await User.findOne({ email }).exec();

	if (!user) {
		throw new Error('Invalid credentials');
	}

	// Проверка пароля
	const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

	if (!isPasswordValid) {
		throw new Error('Invalid credentials');
	}

	if (!user.isActive) {
		throw new Error('Account is disabled');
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
		throw new Error(
			JSON.stringify({
				type: 'banned',
				bannedUntil: bannedUntil,
				isPermanent,
				banReason: (user as any).banReason || 'No reason provided',
			})
		);
	}

	// Генерация JWT токена
	const userIdStr = String(user._id);

	return {
		user: {
			id: userIdStr,
			username: user.username,
			email: user.email,
			pointsBalance: user.pointsBalance,
		},
	};
};

