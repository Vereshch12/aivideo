import P2PDeal from '../models/P2PDeal';
import P2PChat from '../models/P2PChat';
import P2PReview from '../models/P2PReview';
import User from '../models/User';
import { pointsRepository } from '../features/points/lib/repositories/points.repository';
import mongoose from 'mongoose';
import { transformDeal, transformChat, transformMessage, extractId, extractUsername } from './p2p/utils/transformers';
import { getUpdatedChat } from './p2p/utils/chatHelpers';
import { logger } from '../shared/logger/logger';

export const createDeal = async (userId: string, data: {
  type: 'buy' | 'sell';
  price: number;
  quantity: number;
  paymentMethod: string;
  additionalInfo?: string;
}) => {
  // Проверяем лимиты на создание сделок
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  // Определяем создателя сделки для проверки
  const creatorQuery = data.type === 'buy' 
    ? { buyerId: new mongoose.Types.ObjectId(userId) }
    : { sellerId: new mongoose.Types.ObjectId(userId) };

  // Подсчитываем сделки за последний час
  const dealsLastHour = await P2PDeal.countDocuments({
    ...creatorQuery,
    createdAt: { $gte: oneHourAgo }
  });

  // Подсчитываем сделки за последние 24 часа
  const dealsLastDay = await P2PDeal.countDocuments({
    ...creatorQuery,
    createdAt: { $gte: oneDayAgo }
  });

  // Проверяем лимиты
  if (dealsLastHour >= 10) {
    const oldestDealInHour = await P2PDeal.findOne({
      ...creatorQuery,
      createdAt: { $gte: oneHourAgo }
    }).sort({ createdAt: 1 }).lean() as any;
    
    if (oldestDealInHour && !Array.isArray(oldestDealInHour)) {
      const oldestCreatedAt = oldestDealInHour.createdAt instanceof Date 
        ? oldestDealInHour.createdAt 
        : new Date(oldestDealInHour.createdAt);
      const timeUntilNext = new Date(oldestCreatedAt.getTime() + 60 * 60 * 1000);
      const minutesLeft = Math.max(1, Math.ceil((timeUntilNext.getTime() - now.getTime()) / (60 * 1000)));
      throw new Error(`DEAL_LIMIT_HOUR:${minutesLeft}`);
    }
  }

  if (dealsLastDay >= 20) {
    const oldestDealInDay = await P2PDeal.findOne({
      ...creatorQuery,
      createdAt: { $gte: oneDayAgo }
    }).sort({ createdAt: 1 }).lean() as any;
    
    if (oldestDealInDay && !Array.isArray(oldestDealInDay)) {
      const oldestCreatedAt = oldestDealInDay.createdAt instanceof Date 
        ? oldestDealInDay.createdAt 
        : new Date(oldestDealInDay.createdAt);
      const timeUntilNext = new Date(oldestCreatedAt.getTime() + 24 * 60 * 60 * 1000);
      const hoursLeft = Math.max(1, Math.ceil((timeUntilNext.getTime() - now.getTime()) / (60 * 60 * 1000)));
      throw new Error(`DEAL_LIMIT_DAY:${hoursLeft}`);
    }
  }

  // Логика:
  // - type: 'buy' - тот, кто опубликовал, хочет КУПИТЬ токены (он будет buyerId)
  // - type: 'sell' - тот, кто опубликовал, хочет ПРОДАТЬ токены (он будет sellerId)
  const dealData: any = {
    ...data,
    status: 'trading'
  };

  if (data.type === 'buy') {
    // Покупатель создает сделку - он будет buyerId
    dealData.buyerId = userId;
    dealData.sellerId = null; // Продавец будет определен когда кто-то откликнется
  } else {
    // Продавец создает сделку - он будет sellerId
    dealData.sellerId = userId;
    dealData.buyerId = null; // Покупатель будет определен когда кто-то откликнется
  }

  const deal = new P2PDeal(dealData);
  await deal.save();
  return deal;
};

export const getDeals = async (userId: string, type: 'buy' | 'sell' | 'my' | 'active') => {
  let query: any = {};
  
  if (type === 'buy') {
    // Пользователь хочет КУПИТЬ токены - показываем сделки типа "sell" (где кто-то ПРОДАЕТ)
    query.type = 'sell';
    query.status = 'trading';
  } else if (type === 'sell') {
    // Пользователь хочет ПРОДАТЬ токены - показываем сделки типа "buy" (где кто-то ПОКУПАЕТ)
    query.type = 'buy';
    query.status = 'trading';
  } else if (type === 'my') {
    // Показываем сделки пользователя (где он создатель или участник)
    // Включаем все статусы: active, in_progress, completed
    query.$or = [
      { sellerId: new mongoose.Types.ObjectId(userId) },
      { buyerId: new mongoose.Types.ObjectId(userId) }
    ];
    // Не фильтруем по статусу - показываем все сделки пользователя
  } else if (type === 'active') {
    // Показываем только начатые (in_progress) и завершенные (completed) сделки всех пользователей
    // Не включаем просто выложенные сделки (active) - только те, где оба готовы
    query.status = { $in: ['in_progress', 'completed'] };
  }

  const deals = await P2PDeal.find(query)
    .populate('sellerId', 'username')
    .populate('buyerId', 'username')
    .sort({ createdAt: -1 })
    .lean();

  // Для каждой сделки проверяем наличие непрочитанных сообщений и важных событий
  const dealsWithUnread = await Promise.all(deals.map(async (deal: any) => {
    const dealId = typeof deal._id === 'object' && deal._id !== null ? deal._id.toString() : String(deal._id);
    const chats = await P2PChat.find({ dealId: new mongoose.Types.ObjectId(dealId) }).lean();
    
    let hasUnread = false;
    let hasImportantEvent = false;
    
    for (const chat of chats) {
      const buyerIdStr = typeof chat.buyerId === 'object' && chat.buyerId !== null 
        ? chat.buyerId.toString() 
        : chat.buyerId.toString();
      const sellerIdStr = typeof chat.sellerId === 'object' && chat.sellerId !== null
        ? chat.sellerId.toString()
        : chat.sellerId.toString();
      
      const isParticipant = buyerIdStr === userId || sellerIdStr === userId;
      if (!isParticipant) continue;
      
      const lastRead = buyerIdStr === userId 
        ? (chat as any).lastReadByBuyer 
        : sellerIdStr === userId 
          ? (chat as any).lastReadBySeller 
          : null;
      
      // Проверяем непрочитанные сообщения
      if (chat.messages && chat.messages.length > 0) {
        const unreadMessages = chat.messages.filter((m: any) => {
          if (m.isSystem) return false;
          if (m.senderId && String(m.senderId) === userId) return false;
          if (!lastRead) return true;
          return new Date(m.createdAt) > new Date(lastRead);
        });
        
        if (unreadMessages.length > 0) {
          hasUnread = true;
        }
      }
      
      // Проверяем важные события (готовность, перевод денег и т.д.)
      if (chat.messages && chat.messages.length > 0) {
        const importantMessages = chat.messages.filter((m: any) => {
          if (!m.isSystem) return false;
          // Важные события: готовность к сделке, перевод денег
          const isReadyMessage = m.text && (
            m.text.includes('готов к сделке') || 
            m.text.includes('ready for deal') ||
            m.text.includes('перевел деньги') ||
            m.text.includes('transferred money') ||
            m.text.includes('перевел поинтсы') ||
            m.text.includes('transferred points')
          );
          const isMoneyTransferred = m.moneyTransferred === true;
          return (isReadyMessage || isMoneyTransferred) && (!lastRead || new Date(m.createdAt) > new Date(lastRead));
        });
        
        if (importantMessages.length > 0) {
          hasImportantEvent = true;
        }
      }
    }
    
    const transformed = transformDeal(deal);
    return { 
      ...transformed, 
      hasUnreadMessages: hasUnread,
      hasImportantEvent: hasImportantEvent
    };
  }));

  return dealsWithUnread;
};

/** Завершённые сделки пользователя (для публичного профиля, без hasUnread) */
export const getCompletedDealsByUserId = async (targetUserId: string) => {
  const query = {
    $or: [
      { sellerId: new mongoose.Types.ObjectId(targetUserId) },
      { buyerId: new mongoose.Types.ObjectId(targetUserId) },
    ],
    status: 'completed' as const,
  };
  const deals = await P2PDeal.find(query)
    .populate('sellerId', 'username')
    .populate('buyerId', 'username')
    .sort({ createdAt: -1 })
    .lean();
  return deals.map((deal: any) => ({
    ...transformDeal(deal),
    hasUnreadMessages: false,
    hasImportantEvent: false,
  }));
};

export const getDeal = async (dealId: string) => {
  const deal = await P2PDeal.findById(dealId)
    .populate('sellerId', 'username')
    .populate('buyerId', 'username')
    .lean();

  if (!deal) return null;

  return transformDeal(deal as any);
};

export const createChat = async (dealId: string, responderId: string) => {
  const deal = await P2PDeal.findById(dealId);
  if (!deal) throw new Error('Deal not found');

  // Если сделка уже начата (in_progress), нельзя создавать новые чаты
  if (deal.status === 'in_progress') {
    throw new Error('Deal is already in progress. Cannot create new chats.');
  }

  const creatorId = deal.type === 'buy' ? extractId(deal.buyerId) : extractId(deal.sellerId);
  if (creatorId && String(responderId) === String(creatorId)) {
    throw new Error('You cannot respond to your own deal.');
  }

  const dealIdObj = new mongoose.Types.ObjectId(dealId);
  const responderIdObj = new mongoose.Types.ObjectId(responderId);
  
  // Определяем buyerId и sellerId в зависимости от типа сделки
  // Всегда: buyer = кто платит деньги и получает поинты, seller = кто получает деньги и переводит поинты
  let buyerIdObj: mongoose.Types.ObjectId;
  let sellerIdObj: mongoose.Types.ObjectId;
  
  if (deal.type === 'buy') {
    // Сделка типа "buy": создатель хочет купить, откликнувшийся будет продавать
    buyerIdObj = typeof deal.buyerId === 'object' 
      ? deal.buyerId 
      : new mongoose.Types.ObjectId(deal.buyerId);
    sellerIdObj = responderIdObj; // Откликнувшийся становится продавцом
    
    // Обновляем сделку - устанавливаем sellerId
    if (!deal.sellerId || deal.sellerId.toString() !== responderId) {
      deal.sellerId = sellerIdObj;
      await deal.save();
    }
  } else {
    // Сделка типа "sell": создатель продает, откликнувшийся будет покупать
    sellerIdObj = typeof deal.sellerId === 'object' 
      ? deal.sellerId 
      : new mongoose.Types.ObjectId(deal.sellerId);
    buyerIdObj = responderIdObj; // Откликнувшийся становится покупателем
    
    // Обновляем сделку - устанавливаем buyerId
    if (!deal.buyerId || deal.buyerId.toString() !== responderId) {
      deal.buyerId = buyerIdObj;
      await deal.save();
    }
  }

  const existingChat = await P2PChat.findOne({
    dealId: dealIdObj,
    buyerId: buyerIdObj,
    sellerId: sellerIdObj
  });

  if (existingChat) {
    return existingChat;
  }

  try {
    const chat = new P2PChat({
      dealId: dealIdObj,
      buyerId: buyerIdObj,
      sellerId: sellerIdObj,
      messages: [],
      buyerReady: false,
      sellerReady: false,
      status: 'trading'
    });

    await chat.save();
    return chat;
  } catch (error: any) {
    // Если ошибка дубликата (старый индекс listingId или новый dealId), пытаемся найти существующий чат
    if (error.code === 11000 || error.name === 'MongoServerError') {
      const existingChat = await P2PChat.findOne({
        dealId: dealIdObj,
        buyerId: buyerIdObj,
        sellerId: sellerIdObj
      });
      if (existingChat) {
        return existingChat;
      }
      // Также проверяем по buyerId и sellerId (на случай старого формата)
      const existingChatByUsers = await P2PChat.findOne({
        buyerId: buyerIdObj,
        sellerId: sellerIdObj
      });
      if (existingChatByUsers) {
        // Обновляем старый чат, добавляя dealId если его нет
        if (!existingChatByUsers.dealId || existingChatByUsers.dealId.toString() !== dealId) {
          existingChatByUsers.dealId = dealIdObj;
          await existingChatByUsers.save();
        }
        return existingChatByUsers;
      }
    }
    throw error;
  }
};

export const getChats = async (dealId: string, userId?: string) => {
  const chats = await P2PChat.find({ dealId: new mongoose.Types.ObjectId(dealId) })
    .populate('buyerId', 'username')
    .populate('sellerId', 'username')
    .populate('messages.senderId', 'username')
    .sort({ createdAt: -1 })
    .lean();

  // Фильтруем чаты: показываем только чаты с сообщениями (для всех)
  const filteredChats = chats.filter((chat: any) => {
    const messagesCount = chat.messages ? chat.messages.length : 0;
    return messagesCount > 0;
  });

  const transformedChats = filteredChats.map((chat: any) => transformChat(chat));
  
  // НЕ обновляем lastRead автоматически при загрузке чатов!
  // lastRead должен обновляться только когда пользователь явно открывает чат или просматривает сообщения
  // Это предотвращает автоматическое прочитывание сообщений
  
  return transformedChats;
};

export const getChat = async (chatId: string, limit?: number, afterTimestamp?: string) => {
  const chat = await P2PChat.findById(chatId)
    .populate('buyerId', 'username')
    .populate('sellerId', 'username')
    .populate('messages.senderId', 'username')
    .lean();

  if (!chat) return null;

  const chatObj = chat as any;
  let messages = chatObj.messages || [];
  
  // Если указан timestamp, берем только сообщения после него
  if (afterTimestamp) {
    const afterDate = new Date(afterTimestamp);
    messages = messages.filter((msg: any) => new Date(msg.createdAt) > afterDate);
  }
  
  // Если указан лимит, берем только последние N сообщений
  if (limit && limit > 0) {
    messages = messages.slice(-limit);
  }
  
  // Сортируем по дате (старые первыми)
  messages.sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const transformedChat = transformChat({ ...chatObj, messages });
  return transformedChat;
};

// Удалено: getChatUpdates - не нужен с WebSocket (моментальная доставка)

export const sendMessage = async (chatId: string, senderId: string, text: string) => {
  const chat = await P2PChat.findById(chatId);
  if (!chat) throw new Error('Chat not found');

  const buyerIdStr = typeof chat.buyerId === 'object' && chat.buyerId !== null
    ? (chat.buyerId._id ? chat.buyerId._id.toString() : chat.buyerId.toString())
    : chat.buyerId.toString();
  const sellerIdStr = typeof chat.sellerId === 'object' && chat.sellerId !== null
    ? (chat.sellerId._id ? chat.sellerId._id.toString() : chat.sellerId.toString())
    : chat.sellerId.toString();

  if (buyerIdStr !== senderId && sellerIdStr !== senderId) {
    throw new Error('User not authorized');
  }

  chat.messages.push({
    senderId: new mongoose.Types.ObjectId(senderId),
    text: text.trim()
  } as any);

  await chat.save();
  return chat.messages[chat.messages.length - 1];
};

export const setReadyForDeal = async (chatId: string, userId: string) => {
  const chat = await P2PChat.findById(chatId).populate('buyerId', 'username').populate('sellerId', 'username');
  if (!chat) throw new Error('Chat not found');

  const buyerIdStr = typeof chat.buyerId === 'object' && chat.buyerId !== null ? chat.buyerId._id.toString() : chat.buyerId.toString();
  const sellerIdStr = typeof chat.sellerId === 'object' && chat.sellerId !== null ? chat.sellerId._id.toString() : chat.sellerId.toString();
  
  const isBuyer = buyerIdStr === userId;
  const isSeller = sellerIdStr === userId;

  if (isBuyer) {
    if (!chat.buyerReady) {
      chat.buyerReady = true;
      const buyer = chat.buyerId as any;
      const buyerUsername = buyer.username || buyer._id?.username || 'Покупатель';
      chat.messages.push({
        isSystem: true,
        text: `Покупатель ${buyerUsername} готов к сделке`,
      } as any);
    }
  } else if (isSeller) {
    if (!chat.sellerReady) {
      chat.sellerReady = true;
      const seller = chat.sellerId as any;
      const sellerUsername = seller.username || seller._id?.username || 'Продавец';
      chat.messages.push({
        isSystem: true,
        text: `Продавец ${sellerUsername} готов к сделке`,
      } as any);
    }
  } else {
    throw new Error('User not authorized');
  }

  if (chat.buyerReady && chat.sellerReady && chat.status === 'trading') {
    chat.status = 'in_progress';
    chat.messages.push({
      isSystem: true,
      text: 'Сделка открыта. Ожидание перевода денег от покупателя.',
    } as any);
    
    const dealIdObj = typeof chat.dealId === 'object' && chat.dealId !== null ? chat.dealId : new mongoose.Types.ObjectId(chat.dealId.toString());
    const deal = await P2PDeal.findById(dealIdObj);
    if (deal) {
      deal.status = 'in_progress';
      deal.buyerId = typeof chat.buyerId === 'object' ? chat.buyerId._id : chat.buyerId;
      deal.sellerId = typeof chat.sellerId === 'object' ? chat.sellerId._id : chat.sellerId;
      await deal.save();

      // Блокируем все другие чаты по этой сделке (кроме текущего)
      // Определяем, кто создатель сделки для правильного сообщения
      const creatorRole = deal.type === 'buy' ? 'Покупатель' : 'Продавец';
      const counterpartRole = deal.type === 'buy' ? 'продавца' : 'покупателя';
      
      // Находим все другие активные чаты по этой сделке
      const otherChats = await P2PChat.find({
        dealId: dealIdObj,
        _id: { $ne: chat._id },
        status: 'trading'
      });
      
      // Блокируем каждый чат отдельно и добавляем системное сообщение
      const blockedChatIds: string[] = [];
      for (const otherChat of otherChats) {
        otherChat.status = 'blocked';
        otherChat.messages.push({
          isSystem: true,
          text: `${creatorRole} выбрал другого ${counterpartRole}.`,
        } as any);
        await otherChat.save();
        blockedChatIds.push(otherChat._id.toString());
      }
      
      // Сохраняем список заблокированных чатов для отправки через WebSocket
      (chat as any).blockedChatIds = blockedChatIds;
    }
  }

  await chat.save();
  const updatedChat = await getUpdatedChat(chatId);
  // Добавляем список заблокированных чатов в результат
  (updatedChat as any).blockedChatIds = (chat as any).blockedChatIds || [];
  return updatedChat;
};

export const markMoneyTransferred = async (chatId: string, userId: string, amount?: number) => {
  const chat = await P2PChat.findById(chatId).populate('buyerId', 'username').populate('dealId');
  if (!chat) throw new Error('Chat not found');

  const buyerIdStr = typeof chat.buyerId === 'object' && chat.buyerId !== null ? chat.buyerId._id.toString() : chat.buyerId.toString();
  
  if (buyerIdStr !== userId) {
    throw new Error('Only buyer can mark money as transferred');
  }

  if (!chat.moneyTransferred) {
    chat.moneyTransferred = true;
    const buyer = chat.buyerId as any;
    const buyerUsername = buyer.username || buyer._id?.username || 'Покупатель';
    chat.messages.push({
      isSystem: true,
      text: `Покупатель ${buyerUsername} перевел деньги`,
      moneyTransferred: true,
    } as any);
    chat.messages.push({
      isSystem: true,
      text: 'Ожидание перевода поинтов от продавца.',
    } as any);
    await chat.save();

    // Сохраняем реальную сумму в сделке
    if (chat.dealId && amount) {
      const deal = await P2PDeal.findById(chat.dealId);
      if (deal) {
        (deal as any).actualAmount = amount;
        await deal.save();
      }
    }
  }

  const updatedChat = await getUpdatedChat(chatId);
  const deal = chat.dealId ? await P2PDeal.findById(chat.dealId) : null;
  return { ...updatedChat, deal: deal ? deal.toObject() : undefined };
};

export const markMoneyNotReceived = async (chatId: string) => {
  const chat = await P2PChat.findById(chatId)
    .populate('buyerId', 'username')
    .populate('sellerId', 'username')
    .populate('messages.senderId', 'username');
  if (!chat) throw new Error('Chat not found');

  // Логика отметки неполучения денег
  await chat.save();
  return getUpdatedChat(chatId);
};

export const transferPoints = async (chatId: string, sellerId: string, quantity?: number) => {
  const chat = await P2PChat.findById(chatId).populate('dealId').populate('sellerId', 'username');
  if (!chat || !chat.dealId) throw new Error('Chat or deal not found');

  // Проверяем, что чат еще не завершен (защита от повторных вызовов)
  if (chat.status === 'completed') {
    throw new Error('Deal already completed');
  }

  const deal = chat.dealId as any;
  const dealIdStr = typeof deal._id === 'object' && deal._id !== null 
    ? deal._id.toString() 
    : deal._id.toString();
  
  // Правильно извлекаем sellerId из сделки
  let dealSellerId: string;
  if (typeof deal.sellerId === 'object' && deal.sellerId !== null) {
    // Если sellerId это объект (populated или ObjectId)
    if ((deal.sellerId as any)._id) {
      dealSellerId = String((deal.sellerId as any)._id);
    } else {
      dealSellerId = String(deal.sellerId);
    }
  } else {
    dealSellerId = String(deal.sellerId);
  }
  
  // Нормализуем sellerId для сравнения - убеждаемся, что это строка
  const normalizedSellerId = String(sellerId);
  
  // Сравниваем нормализованные ID
  if (dealSellerId !== normalizedSellerId) {
    throw new Error(`Only seller can transfer points. Deal seller: ${dealSellerId}, Current user: ${normalizedSellerId}`);
  }

  if (!chat.moneyTransferred) {
    throw new Error('Buyer must mark money as transferred first');
  }

  // Получаем buyerId правильно
  const buyerIdStr = typeof chat.buyerId === 'object' && chat.buyerId !== null
    ? (typeof (chat.buyerId as any)._id === 'object' 
        ? (chat.buyerId as any)._id.toString() 
        : String((chat.buyerId as any)._id))
    : String(chat.buyerId);

  // Проверяем, что sellerId является валидным ObjectId
  if (!mongoose.Types.ObjectId.isValid(normalizedSellerId)) {
    throw new Error(`Invalid seller ID format: ${normalizedSellerId}`);
  }

  if (!mongoose.Types.ObjectId.isValid(buyerIdStr)) {
    throw new Error(`Invalid buyer ID format: ${buyerIdStr}`);
  }

  const actualQuantity = quantity || deal.quantity;

  // КРИТИЧЕСКАЯ ЗАЩИТА: Логирование перед переводом
  logger.info('💰 P2P transferPoints operation', {
    chatId,
    dealId: dealIdStr,
    sellerId: normalizedSellerId,
    buyerId: buyerIdStr,
    amount: actualQuantity,
  });

  // КРИТИЧЕСКАЯ ЗАЩИТА: Выполняем операцию с проверками
  const transaction = await pointsRepository.transferPoints({
    fromUserId: normalizedSellerId, // ВСЕГДА из проверенного sellerId
    toUserId: buyerIdStr,
    amount: actualQuantity,
    useEscrow: false,
    metadata: {
      dealId: dealIdStr,
      type: 'p2p_deal',
      chatId: chatId,
    }
  });

  // КРИТИЧЕСКАЯ ЗАЩИТА: Логирование после успешного перевода
  logger.info('✅ P2P transferPoints completed', {
    transactionId: transaction._id?.toString(),
    chatId,
    dealId: dealIdStr,
    sellerId: normalizedSellerId,
    buyerId: buyerIdStr,
    amount: actualQuantity,
  });

  const p2pDeal = await P2PDeal.findById(dealIdStr);
  if (p2pDeal) {
    if (p2pDeal.status !== 'completed') {
      p2pDeal.status = 'completed';
    }
    (p2pDeal as any).actualQuantity = actualQuantity;
    await p2pDeal.save();
  }

  // Блокируем чат участников сделки после завершения (оба все перевели)
  // Другие чаты уже были заблокированы когда сделка началась
  if (chat.status !== 'blocked' && chat.status !== 'completed') {
    chat.status = 'blocked';
    const seller = chat.sellerId as any;
    const sellerUsername = seller.username || seller._id?.username || 'Продавец';
    chat.messages.push({
      isSystem: true,
      text: `Продавец ${sellerUsername} перевел поинтсы. Сделка завершена.`,
    } as any);
    await chat.save();
  }

  const updatedChat = await getUpdatedChat(chatId);
  const updatedDeal = await P2PDeal.findById(dealIdStr);
  return { ...updatedChat, deal: updatedDeal ? updatedDeal.toObject() : undefined };
};

export const markChatAsRead = async (chatId: string, userId: string) => {
  const chat = await P2PChat.findById(chatId);
  if (!chat) throw new Error('Chat not found');

  const buyerIdStr = typeof chat.buyerId === 'object' && chat.buyerId !== null 
    ? chat.buyerId._id.toString() 
    : chat.buyerId.toString();
  const sellerIdStr = typeof chat.sellerId === 'object' && chat.sellerId !== null
    ? chat.sellerId._id.toString()
    : chat.sellerId.toString();
  
  if (buyerIdStr === userId) {
    chat.lastReadByBuyer = new Date();
  } else if (sellerIdStr === userId) {
    chat.lastReadBySeller = new Date();
  } else {
    throw new Error('User not authorized');
  }
  
  await chat.save();
  return getUpdatedChat(chatId);
};

export const getDealReviews = async (dealId: string) => {
  const reviews = await P2PReview.find({ dealId: new mongoose.Types.ObjectId(dealId) })
    .populate('reviewerId', 'username')
    .populate('reviewedUserId', 'username')
    .sort({ createdAt: -1 })
    .lean();

  return reviews.map((review: any) => ({
    id: typeof review._id === 'object' && review._id !== null ? review._id.toString() : String(review._id),
    dealId: typeof review.dealId === 'object' && review.dealId !== null ? review.dealId.toString() : String(review.dealId),
    reviewerId: typeof review.reviewerId === 'object' && review.reviewerId !== null 
      ? (typeof review.reviewerId._id === 'object' ? review.reviewerId._id.toString() : String(review.reviewerId._id))
      : String(review.reviewerId),
    reviewerUsername: typeof review.reviewerId === 'object' && review.reviewerId !== null 
      ? (review.reviewerId.username || '')
      : '',
    reviewedUserId: typeof review.reviewedUserId === 'object' && review.reviewedUserId !== null
      ? (typeof review.reviewedUserId._id === 'object' ? review.reviewedUserId._id.toString() : String(review.reviewedUserId._id))
      : String(review.reviewedUserId),
    reviewedUsername: typeof review.reviewedUserId === 'object' && review.reviewedUserId !== null
      ? (review.reviewedUserId.username || '')
      : '',
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt.toISOString(),
  }));
};

export const leaveReview = async (dealId: string, reviewerId: string, reviewedUserId: string, rating: 'positive' | 'negative', comment?: string) => {
  // Проверяем, существует ли уже отзыв от этого пользователя для этой сделки
  const existingReview = await P2PReview.findOne({
    dealId: new mongoose.Types.ObjectId(dealId),
    reviewerId: new mongoose.Types.ObjectId(reviewerId)
  });

  if (existingReview) {
    // Обновляем существующий отзыв
    existingReview.rating = rating;
    existingReview.comment = comment?.trim() || null;
    existingReview.reviewedUserId = new mongoose.Types.ObjectId(reviewedUserId);
    await existingReview.save();
    return existingReview;
  }

  // Создаем новый отзыв
  const review = new P2PReview({
    dealId: new mongoose.Types.ObjectId(dealId),
    reviewerId: new mongoose.Types.ObjectId(reviewerId),
    reviewedUserId: new mongoose.Types.ObjectId(reviewedUserId),
    rating,
    comment: comment?.trim() || null
  });

  await review.save();
  return review;
};

export const deleteDeal = async (dealId: string, userId: string) => {
  const deal = await P2PDeal.findById(dealId);
  if (!deal) throw new Error('Deal not found');

  // Определяем создателя сделки
  const creatorId = deal.type === 'buy' 
    ? (typeof deal.buyerId === 'object' && deal.buyerId !== null ? deal.buyerId.toString() : deal.buyerId?.toString())
    : (typeof deal.sellerId === 'object' && deal.sellerId !== null ? deal.sellerId.toString() : deal.sellerId?.toString());

  if (creatorId !== userId) {
    throw new Error('Only deal creator can delete the deal');
  }

  // Проверяем статус сделки - нельзя удалять начатые или завершенные сделки
  if (deal.status === 'in_progress' || deal.status === 'completed') {
    throw new Error('Cannot delete deal that has already started or completed');
  }

  // Проверяем, что сделка еще не началась (оба пользователя не готовы)
  const chats = await P2PChat.find({ dealId: new mongoose.Types.ObjectId(dealId) });
  const hasActiveChat = chats.some(chat => chat.buyerReady && chat.sellerReady && chat.status === 'in_progress');

  if (hasActiveChat) {
    throw new Error('Cannot delete deal that has already started');
  }

  // Удаляем все чаты по этой сделке
  await P2PChat.deleteMany({ dealId: new mongoose.Types.ObjectId(dealId) });

  // Удаляем сделку
  await deal.deleteOne();

  return { success: true };
};

export const updateReview = async (reviewId: string, reviewerId: string, rating?: 'positive' | 'negative', comment?: string) => {
  const review = await P2PReview.findById(reviewId);
  if (!review) throw new Error('Review not found');

  const reviewerIdStr = typeof review.reviewerId === 'object' && review.reviewerId !== null 
    ? review.reviewerId.toString() 
    : review.reviewerId.toString();

  if (reviewerIdStr !== reviewerId) {
    throw new Error('Only reviewer can update the review');
  }

  if (rating !== undefined) {
    review.rating = rating;
  }
  if (comment !== undefined) {
    review.comment = comment?.trim() || null;
  }

  await review.save();
  return review;
};

export const deleteReview = async (reviewId: string, reviewerId: string) => {
  const review = await P2PReview.findById(reviewId);
  if (!review) throw new Error('Review not found');

  const reviewerIdStr = typeof review.reviewerId === 'object' && review.reviewerId !== null 
    ? review.reviewerId.toString() 
    : review.reviewerId.toString();

  if (reviewerIdStr !== reviewerId) {
    throw new Error('Only reviewer can delete the review');
  }

  await review.deleteOne();
  return { success: true };
};

export const getUserReviews = async (userId: string, type: 'received' | 'sent', limit = 50, skip = 0) => {
  let query: any = {};
  
  if (type === 'received') {
    query.reviewedUserId = new mongoose.Types.ObjectId(userId);
  } else {
    query.reviewerId = new mongoose.Types.ObjectId(userId);
  }

  const reviews = await P2PReview.find(query)
    .populate('reviewerId', 'username')
    .populate('reviewedUserId', 'username')
    .populate('dealId', 'type price quantity paymentMethod')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  return reviews.map((review: any) => {
    // Правильно извлекаем dealId - если это populated объект, берем _id, иначе сам dealId
    let dealIdStr: string;
    if (typeof review.dealId === 'object' && review.dealId !== null) {
      // Если это populated объект, берем _id
      if (review.dealId._id) {
        dealIdStr = typeof review.dealId._id === 'object' ? review.dealId._id.toString() : String(review.dealId._id);
      } else {
        // Если нет _id, значит это ObjectId напрямую
        dealIdStr = review.dealId.toString();
      }
    } else {
      dealIdStr = String(review.dealId);
    }
    
    return {
    id: typeof review._id === 'object' && review._id !== null ? review._id.toString() : String(review._id),
    dealId: dealIdStr,
    reviewerId: typeof review.reviewerId === 'object' && review.reviewerId !== null 
      ? (typeof review.reviewerId._id === 'object' ? review.reviewerId._id.toString() : String(review.reviewerId._id))
      : String(review.reviewerId),
    reviewerUsername: typeof review.reviewerId === 'object' && review.reviewerId !== null 
      ? (review.reviewerId.username || '')
      : '',
    reviewedUserId: typeof review.reviewedUserId === 'object' && review.reviewedUserId !== null
      ? (typeof review.reviewedUserId._id === 'object' ? review.reviewedUserId._id.toString() : String(review.reviewedUserId._id))
      : String(review.reviewedUserId),
    reviewedUsername: typeof review.reviewedUserId === 'object' && review.reviewedUserId !== null
      ? (review.reviewedUserId.username || '')
      : '',
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt.toISOString(),
    deal: review.dealId ? {
      id: dealIdStr,
      type: (review.dealId as any).type,
      price: (review.dealId as any).price,
      quantity: (review.dealId as any).quantity,
      paymentMethod: (review.dealId as any).paymentMethod,
    } : null,
  };
  });
};
