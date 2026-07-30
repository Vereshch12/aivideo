/**
 * Утилиты для преобразования Mongoose объектов в простые объекты
 */

export interface PopulatedUser {
  _id: any;
  username?: string;
}

export interface PopulatedMessage {
  _id: any;
  senderId?: PopulatedUser | string | null;
  text: string;
  isSystem?: boolean;
  moneyTransferred?: boolean;
  createdAt: Date;
}

export interface PopulatedChat {
  _id: any;
  dealId: any;
  buyerId?: PopulatedUser | string;
  sellerId?: PopulatedUser | string;
  messages?: PopulatedMessage[];
  buyerReady: boolean;
  sellerReady: boolean;
  status: string;
  moneyTransferred?: boolean;
  lastReadByBuyer?: Date | null;
  lastReadBySeller?: Date | null;
  createdAt: Date;
}

export interface PopulatedDeal {
  _id: any;
  type: 'buy' | 'sell';
  price: number;
  quantity: number;
  paymentMethod: string;
  additionalInfo?: string;
  sellerId?: PopulatedUser | string;
  buyerId?: PopulatedUser | string;
  status: string;
  createdAt: Date;
}

/**
 * Извлекает ID из populated объекта или строки
 */
export function extractId(value: any): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value._id) {
    return typeof value._id === 'object' ? value._id.toString() : String(value._id);
  }
  return String(value);
}

/**
 * Извлекает username из populated объекта
 */
export function extractUsername(value: any): string {
  if (!value) return '';
  if (typeof value === 'object' && value.username) {
    return value.username;
  }
  return '';
}

/**
 * Преобразует populated deal в простой объект
 */
export function transformDeal(deal: PopulatedDeal & { actualAmount?: number; actualQuantity?: number }) {
  // Для типа "buy": создатель сделки - buyerId, sellerId будет установлен позже
  // Для типа "sell": создатель сделки - sellerId, buyerId будет установлен позже
  return {
    id: extractId(deal._id),
    type: deal.type,
    price: deal.price,
    quantity: deal.quantity,
    paymentMethod: deal.paymentMethod,
    additionalInfo: deal.additionalInfo,
    sellerId: deal.sellerId ? extractId(deal.sellerId) : '',
    sellerUsername: deal.sellerId ? extractUsername(deal.sellerId) : '',
    buyerId: deal.buyerId ? extractId(deal.buyerId) : undefined,
    buyerUsername: deal.buyerId ? extractUsername(deal.buyerId) : undefined,
    createdAt: deal.createdAt.toISOString(),
    status: deal.status,
    actualAmount: deal.actualAmount != null ? deal.actualAmount : undefined,
    actualQuantity: deal.actualQuantity != null ? deal.actualQuantity : undefined,
  };
}

/**
 * Преобразует populated message в простой объект
 */
export function transformMessage(msg: PopulatedMessage, chatId: string) {
  return {
    id: extractId(msg._id),
    chatId,
    senderId: msg.senderId ? extractId(msg.senderId) : null,
    senderUsername: msg.senderId ? extractUsername(msg.senderId) : '',
    text: msg.text,
    isSystem: msg.isSystem || false,
    moneyTransferred: msg.moneyTransferred || false,
    createdAt: msg.createdAt.toISOString(),
  };
}

/**
 * Преобразует populated chat в простой объект
 */
export function transformChat(chat: PopulatedChat) {
  const chatId = extractId(chat._id);
  return {
    id: chatId,
    dealId: extractId(chat.dealId),
    buyerId: extractId(chat.buyerId),
    buyerUsername: extractUsername(chat.buyerId),
    sellerId: extractId(chat.sellerId),
    sellerUsername: extractUsername(chat.sellerId),
    messages: (chat.messages || []).map(msg => transformMessage(msg, chatId)),
    buyerReady: chat.buyerReady,
    sellerReady: chat.sellerReady,
    status: chat.status,
    moneyTransferred: chat.moneyTransferred || false,
    lastReadByBuyer: (chat as any).lastReadByBuyer ? new Date((chat as any).lastReadByBuyer).toISOString() : null,
    lastReadBySeller: (chat as any).lastReadBySeller ? new Date((chat as any).lastReadBySeller).toISOString() : null,
    createdAt: chat.createdAt.toISOString(),
  };
}
