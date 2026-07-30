import { Server as IOServer } from 'socket.io';

interface ChatUpdate {
  buyerReady?: boolean;
  sellerReady?: boolean;
  status?: string;
  moneyTransferred?: boolean;
}

interface ReviewData {
  id: string;
  dealId: string;
  reviewerId: string;
  reviewerUsername?: string;
  reviewedUserId: string;
  reviewedUsername?: string;
  rating: 'positive' | 'negative';
  comment?: string;
  createdAt: string;
}

/**
 * Отправляет новое сообщение через WebSocket
 */
export function emitNewMessage(
  io: IOServer,
  chatId: string,
  message: any,
  chat: ChatUpdate & { buyerId?: string; sellerId?: string },
  dealId?: string,
  participantIds?: string[]
) {
  const room = `chat:${chatId}`;
  const payload = {
    chatId,
    message,
    chat: {
      buyerReady: chat.buyerReady,
      sellerReady: chat.sellerReady,
      status: chat.status,
      moneyTransferred: chat.moneyTransferred,
      buyerId: chat.buyerId, // Добавляем buyerId для проверки на фронтенде
      sellerId: chat.sellerId, // Добавляем sellerId для проверки на фронтенде
    },
    dealId, // Добавляем dealId для обновления списка сделок
  };
  
  // Логируем для отладки
  const socketsInRoom = io.sockets.adapter.rooms.get(room);
  console.log(`[WebSocket] Emitting new_message to room ${room}, sockets in room: ${socketsInRoom?.size || 0}`);
  
  // Отправляем в комнату чата (для участников чата)
  io.to(room).emit('new_message', payload);
  
  // КРИТИЧЕСКИ ВАЖНО: Также отправляем в комнату сделки, чтобы создатель сделки увидел новый чат
  if (dealId) {
    const dealRoom = `deal:${dealId}`;
    const dealRoomSockets = io.sockets.adapter.rooms.get(dealRoom);
    console.log(`[WebSocket] Also emitting new_message to deal room ${dealRoom}, sockets in room: ${dealRoomSockets?.size || 0}`);
    io.to(dealRoom).emit('new_message', payload);
    
    // Отправляем обновление списка сделок для обновления непрочитанных сообщений
    // Отправляем всем участникам чата (buyerId и sellerId)
    if (participantIds && participantIds.length > 0) {
      // Отправляем событие всем, но на фронтенде проверим participantIds
      io.emit('deal_unread_updated', { dealId, participantIds });
    } else {
      // Если participantIds не переданы, отправляем всем (fallback)
      io.emit('deal_unread_updated', { dealId });
    }
    
    // Также отправляем событие в комнату сделки для надежности
    io.to(dealRoom).emit('deal_unread_updated', { dealId, participantIds });
  }
}

/**
 * Отправляет обновление чата через WebSocket
 */
export function emitChatUpdate(
  io: IOServer,
  chatId: string,
  message: any | undefined,
  chat: ChatUpdate,
  dealId?: string,
  buyerId?: string,
  sellerId?: string
) {
  const payload = {
    chatId,
    message,
    chat: {
      buyerReady: chat.buyerReady,
      sellerReady: chat.sellerReady,
      status: chat.status,
      moneyTransferred: chat.moneyTransferred,
    },
    dealId, // Добавляем dealId для обновления индикаторов
  };
  io.to(`chat:${chatId}`).emit('chat_updated', payload);
  // Также отправляем в комнату сделки для обновления индикаторов
  if (dealId) {
    io.to(`deal:${dealId}`).emit('chat_updated', payload);
    // Отправляем обновление непрочитанных для всех участников чата
    // Используем buyerId и sellerId из chatData, если они переданы
    if (buyerId && sellerId) {
      const participantIds = [String(buyerId), String(sellerId)];
      io.emit('deal_unread_updated', { dealId, participantIds });
    } else {
      // Fallback: отправляем для всех (фронтенд проверит участие)
      io.emit('deal_unread_updated', { dealId });
    }
  }
}

/**
 * Отправляет новое событие отзыва через WebSocket
 */
export function emitReviewAdded(
  io: IOServer,
  dealId: string,
  review: ReviewData | null
) {
  // Отправляем всем, кто подписан на обновления этой сделки
  io.to(`deal:${dealId}`).emit('review_added', {
    dealId,
    review, // null означает удаление
  });
}

/**
 * Отправляет обновление списка чатов через WebSocket
 */
export function emitChatsListUpdated(
  io: IOServer,
  dealId: string,
  newChat?: any
) {
  // Отправляем всем, кто подписан на обновления этой сделки
  io.to(`deal:${dealId}`).emit('chats_list_updated', {
    dealId,
    newChat, // Отправляем данные нового чата, если он есть
  });
}

/**
 * Отправляет обновление списка сделок через WebSocket
 */
export function emitDealsListUpdated(
  io: IOServer
) {
  // Отправляем всем подключенным пользователям
  io.emit('deals_list_updated', {});
}

/**
 * Отправляет обновление статуса сделки через WebSocket
 */
export function emitDealStatusUpdated(
  io: IOServer,
  dealId: string,
  status: string,
  buyerId?: string,
  sellerId?: string
) {
  // Отправляем всем, кто подписан на обновления этой сделки
  io.to(`deal:${dealId}`).emit('deal_status_updated', {
    dealId,
    status,
    buyerId,
    sellerId,
  });
}

/**
 * Отправляет событие блокировки чата через WebSocket
 */
export function emitChatBlocked(
  io: IOServer,
  chatId: string,
  dealId: string,
  chat: ChatUpdate
) {
  // Отправляем в комнату чата и в комнату сделки
  io.to(`chat:${chatId}`).emit('chat_blocked', {
    chatId,
    dealId,
    chat: {
      buyerReady: chat.buyerReady,
      sellerReady: chat.sellerReady,
      status: chat.status,
      moneyTransferred: chat.moneyTransferred,
    },
  });
  io.to(`deal:${dealId}`).emit('chat_blocked', {
    chatId,
    dealId,
    chat: {
      buyerReady: chat.buyerReady,
      sellerReady: chat.sellerReady,
      status: chat.status,
      moneyTransferred: chat.moneyTransferred,
    },
  });
}
