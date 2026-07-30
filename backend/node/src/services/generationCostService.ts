/**
 * Сервис для управления стоимостью генерации видео
 * Списывает поинты и создает транзакции
 */

import { pointsRepository } from '../features/points/lib/repositories/points.repository';
import TransactionModel from '../models/Transaction';
import { calculateGenerationCost, GenerationCostParams } from './pricingService';
import mongoose from 'mongoose';
import { logger } from '../shared/logger/logger';

const SYSTEM_USER_ID = '000000000000000000000000'; // Специальный ID для системных транзакций

export interface GenerationTransactionResult {
  success: boolean;
  transactionId?: string;
  cost?: number;
  error?: string;
}

/**
 * Создать транзакцию для генерации видео и списать поинты
 * КРИТИЧЕСКАЯ ЗАЩИТА: userId должен ВСЕГДА приходить из токена, НИКОГДА из запроса
 */
export async function chargeForGeneration(
  userId: string,
  costParams: GenerationCostParams,
  taskId?: string
): Promise<GenerationTransactionResult> {
  // КРИТИЧЕСКАЯ ЗАЩИТА: Валидация userId
  if (!userId || typeof userId !== 'string' || userId.trim().length === 0) {
    return {
      success: false,
      error: 'Invalid user ID',
    };
  }

  // КРИТИЧЕСКАЯ ЗАЩИТА: Проверка формата ObjectId
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return {
      success: false,
      error: 'Invalid user ID format',
    };
  }

  try {
    // Рассчитываем стоимость
    const cost = calculateGenerationCost(costParams);
    
    logger.info('💰 Generation cost calculated', {
      userId,
      totalCost: cost.totalCost,
      llmCost: cost.llmCost,
      videoCost: cost.videoCost,
      breakdown: cost.breakdown,
    });
    
    // Если стоимость = 0 (например, local модель), все равно создаем транзакцию для истории
    if (cost.totalCost === 0) {
      // Создаем транзакцию с нулевой стоимостью для истории
      const transaction = new TransactionModel({
        fromUserId: new mongoose.Types.ObjectId(userId),
        toUserId: new mongoose.Types.ObjectId(SYSTEM_USER_ID),
        amount: 0,
        type: 'video_generation',
        status: 'completed',
        completedAt: new Date(),
        metadata: {
          taskId,
          costBreakdown: cost.breakdown,
          params: costParams,
          description: `Video generation: ${costParams.videoModel || 'script only'}, ${costParams.sceneCount} scenes`,
        },
      });
      
      await transaction.save();
      
      return {
        success: true,
        transactionId: transaction._id.toString(),
        cost: 0,
      };
    }
    
    // Проверяем баланс (если стоимость > 0)
    const balance = await pointsRepository.getBalance(userId);
    if (balance.platformPoints < cost.totalCost) {
      return {
        success: false,
        error: `Insufficient balance. Required: ${cost.totalCost}, Available: ${balance.platformPoints}`,
        cost: cost.totalCost,
      };
    }
    
    // КРИТИЧЕСКАЯ ЗАЩИТА: Логирование перед списанием
    logger.info('💰 Generation charge initiated', {
      userId,
      taskId,
      cost: cost.totalCost,
      breakdown: cost.breakdown,
    });

    // КРИТИЧЕСКАЯ ЗАЩИТА: Списываем поинты с проверкой
    const debited = await pointsRepository.debitPoints(userId, cost.totalCost);
    if (!debited) {
      logger.error('❌ Failed to deduct points for generation', {
        userId,
        taskId,
        cost: cost.totalCost,
      });
      return {
        success: false,
        error: 'Failed to deduct points',
        cost: cost.totalCost,
      };
    }
    
    // Создаем транзакцию
    const transaction = new TransactionModel({
      fromUserId: new mongoose.Types.ObjectId(userId),
      toUserId: new mongoose.Types.ObjectId(SYSTEM_USER_ID),
      amount: cost.totalCost,
      type: 'video_generation',
      status: 'completed',
      completedAt: new Date(),
      metadata: {
        taskId,
        costBreakdown: cost.breakdown,
        params: costParams,
        description: `Video generation: ${costParams.videoModel || 'script only'}, ${costParams.sceneCount} scenes`,
      },
    });
    
    await transaction.save();
    
    return {
      success: true,
      transactionId: transaction._id.toString(),
      cost: cost.totalCost,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Получить стоимость генерации без списания поинтов
 */
export function getGenerationCost(costParams: GenerationCostParams) {
  return calculateGenerationCost(costParams);
}

