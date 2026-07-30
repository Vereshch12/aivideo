import { Transaction } from '@/entities/point';
import { pointsService } from '@/entities/point';
import { create } from 'zustand';
import { balanceCache } from './utils/balanceCache';
import { getErrorMessage, getApiErrorMessage } from './utils/errorHandler';
import { fetchBalance } from './utils/balance';
import { fetchTransactions } from './utils/transactions';

interface PointsState {
	balance: number;
	transactions: Transaction[];
	loading: boolean;
	loadingMore: boolean;
	hasMore: boolean;
	error: string | null;
	loadBalance: () => Promise<void>;
	loadTransactions: (reset?: boolean) => Promise<void>;
	loadMoreTransactions: () => Promise<void>;
	transferPoints: (toUserId: string, amount: number) => Promise<boolean>;
}

// Экспортируем функцию для обновления кеша баланса
export const updateBalanceCacheTime = () => {
	balanceCache.updateCacheTime();
};

export const usePointsStore = create<PointsState>((set, get) => ({
	balance: 0,
	transactions: [],
	loading: true,
	loadingMore: false,
	hasMore: true,
	error: null,

	loadBalance: async () => {
		// Проверяем кеш - если данные свежие, не делаем запрос
		if (balanceCache.isFresh() && !get().loading) {
			return;
		}

		// Если уже идет активный запрос, ждем его завершения
		const activePromise = balanceCache.getActivePromise();
		if (activePromise) {
			return activePromise;
		}

		// Планируем загрузку с дебаунсингом
		return balanceCache.scheduleLoad(async () => {
			try {
				set({ loading: true, error: null });
				const balance = await fetchBalance();
				set({
					balance,
					loading: false,
					error: null,
				});
			} catch (error) {
				set({
					error: getErrorMessage(error),
					loading: false,
				});
			}
		});
	},

	loadTransactions: async (reset = true) => {
		if (reset) {
			set({ loading: true, error: null, transactions: [], hasMore: true });
		}
		try {
			const { transactions, hasMore } = await fetchTransactions(0);
			set({
				transactions,
				loading: false,
				hasMore,
				error: null,
			});
		} catch (error) {
			set({
				error: getErrorMessage(error),
				loading: false,
			});
		}
	},

	loadMoreTransactions: async () => {
		const { transactions, loadingMore, hasMore } = get();
		if (loadingMore || !hasMore) return;

		set({ loadingMore: true });
		try {
			const { transactions: newTransactions, hasMore: newHasMore } = await fetchTransactions(
				transactions.length
			);
			set({
				transactions: [...transactions, ...newTransactions],
				loadingMore: false,
				hasMore: newHasMore,
				error: null,
			});
		} catch (error) {
			set({
				error: getErrorMessage(error),
				loadingMore: false,
				hasMore: false,
			});
		}
	},

	transferPoints: async (toUserId: string, amount: number) => {
		set({ loading: true, error: null });
		try {
			const response = await pointsService.transferPoints(toUserId, amount);
			if (response.success) {
				// Обновляем данные после успешного перевода
				await get().loadBalance();
				await get().loadTransactions();
				set({ loading: false, error: null });
				return true;
			} else {
				set({
					error: getApiErrorMessage(response, 'Transfer failed'),
					loading: false,
				});
				return false;
			}
		} catch (error) {
			set({
				error: getApiErrorMessage(error, 'Transfer failed'),
				loading: false,
			});
			return false;
		}
	},
}));
