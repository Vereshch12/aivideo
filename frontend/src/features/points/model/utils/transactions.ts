import { Transaction, TransactionsResponse } from '@/entities/point';
import { pointsService } from '@/entities/point';
import { TRANSACTIONS_LIMIT } from '../constants';

export async function fetchTransactions(
  offset: number = 0
): Promise<{ transactions: Transaction[]; hasMore: boolean }> {
  const response: TransactionsResponse = await pointsService.getTransactions(
    TRANSACTIONS_LIMIT,
    offset
  );

  if (response.success && response.transactions) {
    return {
      transactions: response.transactions,
      hasMore: response.transactions.length === TRANSACTIONS_LIMIT,
    };
  }

  throw new Error(response.error || 'Failed to load transactions');
}
