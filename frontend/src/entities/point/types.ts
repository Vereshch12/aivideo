export interface BalanceResponse {
	success: boolean;
	balance?: {
		platformPoints: number;
		userPoints?: {
			symbol: string;
			balance: number;
			name: string;
		}[];
	};
	error?: string;
}

export interface TransactionsResponse {
	success: boolean;
	transactions?: Transaction[];
	error?: string;
}

export interface TransferResponse {
	success: boolean;
	transactionId?: string;
	error?: string;
}

export interface MarketplaceResponse {
	success: boolean;
	tokens?: {
		symbol: string;
		name: string;
		issuerId: string;
		currentPrice: number;
		totalSupply: number;
	}[];
	error?: string;
}

export interface Transaction {
	id: string;
	type: string;
	amount: number;
	fromUserId?: string;
	toUserId?: string;
	fromUsername?: string | null;
	toUsername?: string | null;
	postId?: string | null;
	postPrompt?: string | null;
	postOwnerUsername?: string | null;
	dealId?: string | null;
	createdAt: string;
	description?: string;
	status?: 'pending' | 'completed';
}
