export interface P2PDeal {
  id: string;
  type: 'buy' | 'sell';
  price: number;
  quantity: number;
  paymentMethod: string;
  additionalInfo?: string;
  sellerId: string;
  sellerUsername: string;
  createdAt: string;
  status: 'trading' | 'in_progress' | 'completed' | 'cancelled';
  buyerId?: string;
  buyerUsername?: string;
  hasUnreadMessages?: boolean; // Фиолетовая точка для непрочитанных сообщений
  hasImportantEvent?: boolean; // Красная точка для важных событий
  actualAmount?: number; // Реальная сумма денег, переведенная покупателем
  actualQuantity?: number; // Реальное количество поинтсов, переведенное продавцом
}

export interface P2PChat {
  id: string;
  dealId: string;
  buyerId: string;
  buyerUsername: string;
  sellerId: string;
  sellerUsername: string;
  messages: P2PMessage[];
  buyerReady: boolean;
  sellerReady: boolean;
  status: 'trading' | 'blocked' | 'in_progress' | 'completed';
  moneyTransferred?: boolean;
  lastReadByBuyer?: string | null;
  lastReadBySeller?: string | null;
  createdAt: string;
}

export interface P2PMessage {
  id: string;
  chatId: string;
  senderId: string | null;
  senderUsername: string;
  text: string;
  isSystem?: boolean;
  moneyTransferred?: boolean;
  createdAt: string;
}

export interface CreateDealRequest {
  type: 'buy' | 'sell';
  price: number;
  quantity: number;
  paymentMethod: string;
  additionalInfo?: string;
}

export interface Review {
  id: string;
  dealId: string;
  reviewerId: string;
  reviewerUsername?: string;
  reviewedUserId: string;
  reviewedUsername?: string;
  rating: 'positive' | 'negative';
  comment?: string;
  createdAt: string;
  deal?: {
    id: string;
    type: 'buy' | 'sell';
    price: number;
    quantity: number;
    paymentMethod: string;
  };
}
