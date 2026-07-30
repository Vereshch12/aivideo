import { apiClient } from "@/shared/api";
import { ApiResponse } from "@/shared/types";
import { BalanceResponse, TransactionsResponse, Transaction, TransferResponse, MarketplaceResponse } from "./types";

export class PointsService {
	async getBalance(): Promise<BalanceResponse> {
		try {
			const response = await apiClient.get<
				ApiResponse<{ balance: BalanceResponse['balance'] }>
			>('/api/points/balance');
			if (response.success && response.data) {
				return {
					success: true,
					balance: response.data.balance,
				};
			}
			return {
				success: false,
				error: response.error || 'Failed to load balance',
			};
		} catch (error: any) {
			console.error('Error fetching balance:', error);
			return {
				success: false,
				error: error?.response?.data?.error || 'Failed to load balance',
			};
		}
	}

	async getTransactions(
		limit: number = 7,
		offset: number = 0
	): Promise<TransactionsResponse> {
		try {
			const response = await apiClient.get<
				ApiResponse<{ transactions: Transaction[] }>
			>(`/api/points/transactions?limit=${limit}&offset=${offset}`);
			if (response.success && response.data) {
				return {
					success: true,
					transactions: response.data.transactions,
				};
			}
			return {
				success: false,
				error: response.error || 'Failed to load transactions',
			};
		} catch (error: any) {
			console.error('Error fetching transactions:', error);
			return {
				success: false,
				error: error?.response?.data?.error || 'Failed to load transactions',
			};
		}
	}

	async transferPoints(
		toUserId: string,
		amount: number,
		useEscrow: boolean = false
	): Promise<TransferResponse> {
		try {
			const response = await apiClient.post<
				ApiResponse<{ transaction: { id: string } }>
			>('/api/points/transfer', {
				toUserId,
				amount,
				useEscrow,
			});
			if (response.success && response.data?.transaction) {
				return {
					success: true,
					transactionId: String(response.data.transaction.id),
				};
			}
			return {
				success: false,
				error: response.error || 'Transfer failed',
			};
		} catch (error: any) {
			console.error('Error transferring points:', error);
			return {
				success: false,
				error: error?.response?.data?.error || 'Transfer failed',
			};
		}
	}

	async getMarketplace(
		symbol?: string,
		issuerId?: string
	): Promise<MarketplaceResponse> {
		let endpoint = '/api/points/market';
		const params = new URLSearchParams();

		if (symbol) params.append('symbol', symbol);
		if (issuerId) params.append('issuerId', issuerId);

		if (params.toString()) {
			endpoint += `?${params.toString()}`;
		}

		try {
			const response = await apiClient.get<
				ApiResponse<{ market: MarketplaceResponse['tokens'] }>
			>(endpoint);
			if (response.success && response.data) {
				return {
					success: true,
					tokens: response.data.market,
				};
			}
			return {
				success: false,
				error: response.error || 'Failed to load marketplace',
			};
		} catch (error: any) {
			console.error('Error fetching marketplace:', error);
			return {
				success: false,
				error: error?.response?.data?.error || 'Failed to load marketplace',
			};
		}
	}
}

export const pointsService = new PointsService();
