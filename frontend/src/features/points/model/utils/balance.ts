import { BalanceResponse } from '@/entities/point';
import { pointsService } from '@/entities/point';

export async function fetchBalance(): Promise<number> {
  const response: BalanceResponse = await pointsService.getBalance();

  if (response.success && response.balance) {
    return response.balance.platformPoints;
  }

  throw new Error(response.error || 'Failed to load balance');
}
