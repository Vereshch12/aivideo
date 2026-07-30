/**
 * Сервис реферальной программы
 */
import crypto from 'crypto';
import User from '../models/User';
import Transaction from '../models/Transaction';
import { pointsRepository } from '../features/points/lib/repositories/points.repository';
import { logger } from '../shared/logger/logger';
import mongoose from 'mongoose';

const REFERRAL_CODE_LENGTH = 8;
const REFERRAL_PERCENTAGE = 0.01; // 1%

/**
 * Генерация уникального реферального кода
 */
export const generateReferralCode = async (): Promise<string> => {
	let code: string;
	let attempts = 0;
	const maxAttempts = 10;

	do {
		// Генерируем случайный код из букв и цифр
		const randomBytes = crypto.randomBytes(REFERRAL_CODE_LENGTH);
		code = randomBytes
			.toString('base64')
			.replace(/[+/=]/g, '')
			.substring(0, REFERRAL_CODE_LENGTH)
			.toUpperCase();

		// Проверяем уникальность
		const existing = await User.findOne({ referralCode: code }).exec();
		if (!existing) {
			return code;
		}

		attempts++;
	} while (attempts < maxAttempts);

	// Если не удалось сгенерировать уникальный код, используем timestamp + random
	const timestamp = Date.now().toString(36).toUpperCase();
	const random = crypto.randomBytes(4).toString('hex').toUpperCase();
	return (timestamp + random).substring(0, REFERRAL_CODE_LENGTH);
};

/**
 * Валидация реферального кода
 */
export const validateReferralCode = async (code: string): Promise<string | null> => {
	if (!code || typeof code !== 'string') {
		return null;
	}

	const normalizedCode = code.trim().toUpperCase();
	if (normalizedCode.length < 6 || normalizedCode.length > 20) {
		return null;
	}

	const referrer = await User.findOne({ referralCode: normalizedCode }).exec();
	if (!referrer || !referrer.isActive) {
		return null;
	}

	return String(referrer._id);
};

/**
 * Получение информации о реферальном бонусе по коду
 */
export const getReferralBonusInfo = async (code: string): Promise<{ bonus: number; referrerUsername: string | null } | null> => {
	if (!code || typeof code !== 'string') {
		return null;
	}

	const normalizedCode = code.trim().toUpperCase();
	if (normalizedCode.length < 6 || normalizedCode.length > 20) {
		return null;
	}

	const referrer = await User.findOne({ referralCode: normalizedCode }).select('username referralBonus isActive').exec();
	if (!referrer || !referrer.isActive) {
		return null;
	}

	return {
		bonus: referrer.referralBonus ?? 15,
		referrerUsername: referrer.username || null,
	};
};

/**
 * Генерация реферального кода для существующего пользователя
 */
export const ensureReferralCode = async (userId: string): Promise<string> => {
	const user = await User.findById(userId).exec();
	if (!user) {
		throw new Error('User not found');
	}

	// Если код уже есть, возвращаем его
	if (user.referralCode) {
		return user.referralCode;
	}

	// Генерируем новый код
	const code = await generateReferralCode();
	user.referralCode = code;
	await user.save();

	return code;
};

/**
 * Начисление реферального бонуса при зарабатывании поинтов
 * @param userId - ID пользователя, который заработал поинты
 * @param earnedAmount - Сумма заработанных поинтов
 * @param rewardReason - Причина награды (view, generation, resource и т.д.)
 * @param metadata - Дополнительные метаданные для транзакции
 */
export const processReferralReward = async (
	userId: string,
	earnedAmount: number,
	rewardReason: string,
	metadata?: Record<string, unknown>
): Promise<void> => {
	if (earnedAmount <= 0 || !Number.isFinite(earnedAmount)) {
		return;
	}

	// Находим пользователя и проверяем, есть ли у него реферер
	const user = await User.findById(userId).select('referredBy').exec();
	if (!user) {
		console.log(`[Referral] User ${userId} not found`);
		return;
	}
	if (!user.referredBy) {
		console.log(`[Referral] User ${userId} has no referrer`);
		return;
	}

	// Вычисляем реферальный бонус (1% от заработанных поинтов)
	// Используем точное округление до 7 знаков после запятой
	const referralAmount = Math.round(earnedAmount * REFERRAL_PERCENTAGE * 10000000) / 10000000;

	// Минимальная сумма для начисления (избегаем микротранзакций меньше 0.0000001)
	if (referralAmount < 0.0000001) {
		return;
	}

	const referrerId = String(user.referredBy);
	const normalizedUserId = String(userId).trim();

	// Проверяем существование реферера
	const referrerExists = await pointsRepository.userExists(referrerId);
	if (!referrerExists) {
		return;
	}

	// Начисляем поинты рефереру (используем правильное округление)
	const referrer = await User.findById(referrerId).exec();
	if (!referrer) {
		console.log(`[Referral] Referrer ${referrerId} not found`);
		return;
	}

	// Проверяем и обновляем месячный лимит реферальных начислений
	const now = new Date();
	let resetDate = referrer.referralMonthResetDate;
	let earningsThisMonth = referrer.referralEarningsThisMonth ?? 0;

	// Если дата сброса не установлена или прошла, устанавливаем новую
	if (!resetDate || resetDate <= now) {
		// Используем день регистрации + месяц
		const registrationDate = referrer.createdAt || now;
		const registrationDay = registrationDate.getDate();
		const currentMonth = now.getMonth();
		const currentYear = now.getFullYear();
		
		// Вычисляем следующую дату сброса (день регистрации следующего месяца)
		// Если текущий день уже прошел день регистрации в этом месяце, берем следующий месяц
		let targetMonth = currentMonth;
		let targetYear = currentYear;
		
		if (now.getDate() >= registrationDay) {
			// Уже прошли день регистрации в этом месяце, берем следующий месяц
			targetMonth = currentMonth + 1;
			if (targetMonth > 11) {
				targetMonth = 0;
				targetYear = currentYear + 1;
			}
		}
		
		// Устанавливаем дату сброса на тот же день следующего месяца
		resetDate = new Date(targetYear, targetMonth, registrationDay);
		// Если день регистрации больше дней в целевом месяце, используем последний день месяца
		if (resetDate.getDate() !== registrationDay) {
			resetDate = new Date(targetYear, targetMonth + 1, 0);
		}
		
		earningsThisMonth = 0; // Сбрасываем счетчик
		// Сохраняем баланс на момент сброса для вычисления лимита
		const balanceAtReset = referrer.pointsBalance ?? 0;
		referrer.referralMonthResetDate = resetDate;
		referrer.referralBalanceAtReset = balanceAtReset;
		await referrer.save();
	}

	// Вычисляем максимальный лимит (25% от баланса на момент начала периода)
	// Используем баланс на момент сброса лимита, а не текущий баланс
	const balanceAtReset = referrer.referralBalanceAtReset ?? 0;
	const maxMonthlyEarnings = Math.round((balanceAtReset * 0.25) * 10000000) / 10000000;

	// Проверяем, не превышен ли месячный лимит
	if (earningsThisMonth >= maxMonthlyEarnings) {
		console.log(`[Referral] Monthly limit reached for referrer ${referrerId}. Current: ${earningsThisMonth}, Max: ${maxMonthlyEarnings}, Balance at reset: ${balanceAtReset}`);
		return;
	}

	// Проверяем, не превысит ли новое начисление лимит
	const remainingLimit = maxMonthlyEarnings - earningsThisMonth;
	const actualReferralAmount = Math.min(referralAmount, remainingLimit);

	if (actualReferralAmount < 0.0000001) {
		console.log(`[Referral] Remaining limit too small for referrer ${referrerId}`);
		return;
	}

	// КРИТИЧЕСКАЯ ЗАЩИТА: Используем атомарное начисление через pointsRepository
	const normalizedReferrerId = String(referrerId).trim();
	try {
		const credited = await pointsRepository.creditPoints(normalizedReferrerId, actualReferralAmount);
		if (!credited) {
			logger.error('❌ Failed to credit referral reward', { referrerId: normalizedReferrerId, amount: actualReferralAmount });
			return;
		}

		// Обновляем счетчик месячных начислений
		const newEarningsThisMonth = Math.round((earningsThisMonth + actualReferralAmount) * 10000000) / 10000000;
		referrer.referralEarningsThisMonth = newEarningsThisMonth;
		await referrer.save();

		logger.info(`[Referral] Awarded ${actualReferralAmount} points to referrer ${normalizedReferrerId} from user ${normalizedUserId} earning ${earnedAmount} (${rewardReason}). Monthly earnings: ${newEarningsThisMonth}/${maxMonthlyEarnings}`);

		// Получаем информацию о пользователе, который заработал поинты (для отображения в транзакции)
		const earningUser = await User.findById(normalizedUserId).select('username').exec();
		const earningUsername = earningUser?.username || 'Unknown User';

		// Создаем транзакцию для истории
		const transaction = new Transaction({
			fromUserId: new mongoose.Types.ObjectId(normalizedUserId),
			toUserId: new mongoose.Types.ObjectId(normalizedReferrerId),
			amount: actualReferralAmount,
			type: 'referral',
			status: 'completed',
			completedAt: new Date(),
			metadata: {
				description: `Referral reward from ${earningUsername}`,
			},
		});

		await transaction.save();
		logger.info(`[Referral] Created transaction ${transaction._id} for referral reward`);
	} catch (error: any) {
		logger.error('❌ Error in processReferralReward', error as Error, { userId: normalizedUserId, referrerId: normalizedReferrerId });
	}
};