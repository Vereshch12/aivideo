/**
 * Сервис для начисления поинтов (награды)
 */
import RewardModel from '../models/Reward'
import UserModel from '../models/User'
import CustomPointsModel from '../models/CustomPoints'
import TransactionModel from '../models/Transaction'
import { processReferralReward } from './referralService'
import { pointsRepository } from '../features/points/lib/repositories/points.repository'
import { logger } from '../shared/logger/logger'
import mongoose from 'mongoose'

/**
 * Начисление поинтов за просмотр поста
 */

type RewardForViewOpts = {
	userId: string
	postId: string
	viewDuration: number
	isRandomFeed?: boolean
}

export const rewardForView = async (opts: RewardForViewOpts) => {
	const { userId, postId, viewDuration, isRandomFeed = false } = opts
	
	// КРИТИЧЕСКАЯ ЗАЩИТА: Валидация входных данных
	if (!userId || typeof userId !== 'string' || userId.trim().length === 0) {
		logger.error('❌ Invalid userId in rewardForView', { userId, postId });
		return null;
	}
	if (!mongoose.Types.ObjectId.isValid(userId)) {
		logger.error('❌ Invalid userId format in rewardForView', { userId, postId });
		return null;
	}
	
	// Начисляем только за случайные просмотры из фида
	if (!isRandomFeed) {
		return null
	}

	// КРИТИЧЕСКАЯ ЗАЩИТА: Проверяем, была ли уже начислена награда за этот пост
	// Поддерживаем обратную совместимость со старыми videoId
	const existingReward = await RewardModel.findOne({
		userId: new mongoose.Types.ObjectId(userId),
		reason: 'view',
		$or: [
			{ 'metadata.videoId': postId },
			{ 'metadata.postId': postId },
		],
		status: 'paid',
	})

	if (existingReward) {
		// Награда уже была начислена за этот пост - защита от дублирования
		return null
	}

	const amount = 0.01 // Награда за просмотр

		// Создаем запись награды
		// Определяем формат ID (посты - числа)
		const isPostId = /^\d+$/.test(postId)
		const reward = new RewardModel({
			userId,
			amount,
			reason: 'view',
			metadata: {
				...(isPostId ? { postId: postId } : { videoId: postId }), // Поддержка обратной совместимости
				viewDuration,
				isRandomFeed,
			},
			status: 'pending',
		})

	await reward.save()

	// КРИТИЧЕСКАЯ ЗАЩИТА: Используем атомарное начисление через pointsRepository
	const normalizedUserId = String(userId).trim();
	try {
		const credited = await pointsRepository.creditPoints(normalizedUserId, amount);
		if (!credited) {
			logger.error('❌ Failed to credit points for view reward', { userId: normalizedUserId, postId, amount });
			reward.status = 'failed';
			await reward.save();
			return null;
		}

		reward.status = 'paid'
		reward.paidAt = new Date()
		await reward.save()

		// Создаем транзакцию для отображения в истории
		const isPostId = /^\d+$/.test(postId)
		const transaction = new TransactionModel({
			fromUserId: new mongoose.Types.ObjectId(normalizedUserId),
			toUserId: new mongoose.Types.ObjectId(normalizedUserId),
			amount,
			type: 'reward',
			status: 'completed',
			completedAt: new Date(),
			metadata: {
				description: isPostId ? 'Post view reward' : 'Content view reward',
				rewardId: reward._id,
				...(isPostId ? { postId: postId } : { videoId: postId }),
				reason: 'view',
			},
		})
		await transaction.save()

		// Начисляем реферальный бонус (1% от заработанных поинтов)
		await processReferralReward(normalizedUserId, amount, 'view', {
			rewardId: reward._id,
			...(isPostId ? { postId: postId } : { videoId: postId }),
		}).catch(err => {
			logger.error('Error processing referral reward for view', err as Error, { userId: normalizedUserId });
		})
	} catch (error: any) {
		logger.error('❌ Error in rewardForView', error as Error, { userId: normalizedUserId, postId });
		reward.status = 'failed';
		await reward.save();
		return null;
	}

	return reward
}

/**
 * Начисление поинтов за генерацию контента
 */

type RewardForGenerationOpts = {
	userId: string
	generationId?: string | null
	postId?: string | null
}

export const rewardForGeneration = async (opts: RewardForGenerationOpts) => {
	// КРИТИЧЕСКАЯ ЗАЩИТА: Валидация входных данных
	if (!opts.userId || typeof opts.userId !== 'string' || opts.userId.trim().length === 0) {
		logger.error('❌ Invalid userId in rewardForGeneration', { userId: opts.userId });
		return null;
	}
	if (!mongoose.Types.ObjectId.isValid(opts.userId)) {
		logger.error('❌ Invalid userId format in rewardForGeneration', { userId: opts.userId });
		return null;
	}

	const normalizedUserId = String(opts.userId).trim();
	const amount = 10 // Награда за генерацию

	const reward = new RewardModel({
		userId: new mongoose.Types.ObjectId(normalizedUserId),
		amount,
		reason: 'generation',
		metadata: { generationId: opts.generationId, postId: opts.postId },
		status: 'pending',
	})

	await reward.save()

	// КРИТИЧЕСКАЯ ЗАЩИТА: Используем атомарное начисление через pointsRepository
	try {
		const credited = await pointsRepository.creditPoints(normalizedUserId, amount);
		if (!credited) {
			logger.error('❌ Failed to credit points for generation reward', { userId: normalizedUserId, amount });
			reward.status = 'failed';
			await reward.save();
			return null;
		}

		reward.status = 'paid'
		reward.paidAt = new Date()
		await reward.save()

		// Создаем транзакцию для отображения в истории
		const transaction = new TransactionModel({
			fromUserId: new mongoose.Types.ObjectId(normalizedUserId),
			toUserId: new mongoose.Types.ObjectId(normalizedUserId),
			amount,
			type: 'reward',
			status: 'completed',
			completedAt: new Date(),
			metadata: {
				description: 'Content generation reward',
				rewardId: reward._id,
				generationId: opts.generationId,
				postId: opts.postId,
				reason: 'generation',
			},
		})
		await transaction.save()

		// Начисляем реферальный бонус (1% от заработанных поинтов)
		await processReferralReward(normalizedUserId, amount, 'generation', {
			rewardId: reward._id,
			generationId: opts.generationId,
			postId: opts.postId,
		}).catch(err => {
			logger.error('Error processing referral reward for generation', err as Error, { userId: normalizedUserId });
		})
	} catch (error: any) {
		logger.error('❌ Error in rewardForGeneration', error as Error, { userId: normalizedUserId });
		reward.status = 'failed';
		await reward.save();
		return null;
	}

	return reward
}

/**
 * Начисление поинтов за предоставление ресурсов
 */

type RewardForResourcesOpts = {
	userId: string
	resourceHours: number
	gpu?: boolean
}

export const rewardForResources = async (opts: RewardForResourcesOpts) => {
	const { userId, resourceHours, gpu = false } = opts
	
	// КРИТИЧЕСКАЯ ЗАЩИТА: Валидация входных данных
	if (!userId || typeof userId !== 'string' || userId.trim().length === 0) {
		logger.error('❌ Invalid userId in rewardForResources', { userId, resourceHours, gpu });
		return null;
	}
	if (!mongoose.Types.ObjectId.isValid(userId)) {
		logger.error('❌ Invalid userId format in rewardForResources', { userId });
		return null;
	}
	if (typeof resourceHours !== 'number' || !Number.isFinite(resourceHours) || resourceHours <= 0) {
		logger.error('❌ Invalid resourceHours in rewardForResources', { userId, resourceHours });
		return null;
	}

	const normalizedUserId = String(userId).trim();
	// Выше награда за GPU
	const baseAmount = gpu ? 50 : 10
	const amount = Math.round(baseAmount * resourceHours)

	// КРИТИЧЕСКАЯ ЗАЩИТА: Максимальная сумма награды
	if (amount > 10000) {
		logger.error('❌ Reward amount exceeds maximum limit', { userId: normalizedUserId, amount, resourceHours });
		return null;
	}

	const reward = new RewardModel({
		userId: new mongoose.Types.ObjectId(normalizedUserId),
		amount,
		reason: 'resource',
		metadata: {
			resourceHours,
			gpu,
		},
		status: 'pending',
	})

	await reward.save()

	// КРИТИЧЕСКАЯ ЗАЩИТА: Используем атомарное начисление через pointsRepository
	try {
		const credited = await pointsRepository.creditPoints(normalizedUserId, amount);
		if (!credited) {
			logger.error('❌ Failed to credit points for resource reward', { userId: normalizedUserId, amount });
			reward.status = 'failed';
			await reward.save();
			return null;
		}

		reward.status = 'paid'
		reward.paidAt = new Date()
		await reward.save()

		// Создаем транзакцию для отображения в истории
		const transaction = new TransactionModel({
			fromUserId: new mongoose.Types.ObjectId(normalizedUserId),
			toUserId: new mongoose.Types.ObjectId(normalizedUserId),
			amount,
			type: 'reward',
			status: 'completed',
			completedAt: new Date(),
			metadata: {
				description: 'Resource provision reward',
				rewardId: reward._id,
				resourceHours,
				gpu,
				reason: 'resource',
			},
		})
		await transaction.save()

		// Начисляем реферальный бонус (1% от заработанных поинтов)
		await processReferralReward(normalizedUserId, amount, 'resource', {
			rewardId: reward._id,
			resourceHours,
			gpu,
		}).catch(err => {
			logger.error('Error processing referral reward for resources', err as Error, { userId: normalizedUserId });
		})
	} catch (error: any) {
		logger.error('❌ Error in rewardForResources', error as Error, { userId: normalizedUserId, resourceHours, gpu });
		reward.status = 'failed';
		await reward.save();
		return null;
	}

	return reward
}

/**
 * Награда за холдинг пользовательских поинтов
 */

type RewardForHoldingOpts = {
	userId: string
	customPointsId: string
	rewardRate: number
}

export const rewardForHolding = async (opts: RewardForHoldingOpts) => {
	const { userId, customPointsId, rewardRate } = opts
	const customPoints = await CustomPointsModel.findById(customPointsId)
	if (!customPoints || !customPoints.rewardsEnabled) {
		return null
	}

	const holder = customPoints.holders?.find(
		(h: any) => h.userId.toString() === userId.toString()
	)

	if (!holder || holder.balance === 0) {
		return null
	}

	const amount = Math.round(holder.balance * (rewardRate / 100))

	if (amount === 0) {
		return null
	}

	// Начисляем в виде пользовательских поинтов
	holder.balance += amount
	customPoints.totalSupply += amount
	await customPoints.save()

	const reward = new RewardModel({
		userId,
		customPointsId,
		amount,
		reason: 'holding',
		metadata: {
			balance: holder.balance,
			rewardRate,
		},
		status: 'paid',
		paidAt: new Date(),
	})

	await reward.save()

	return reward
}
