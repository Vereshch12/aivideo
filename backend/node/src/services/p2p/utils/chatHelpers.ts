import P2PChat from '../../../models/P2PChat';
import { transformChat } from './transformers';

/**
 * Получает обновленный чат с правильной структурой после изменений
 */
export async function getUpdatedChat(chatId: string) {
  const updatedChat = await P2PChat.findById(chatId)
    .populate('buyerId', 'username')
    .populate('sellerId', 'username')
    .populate('messages.senderId', 'username')
    .lean();
  
  if (!updatedChat) throw new Error('Chat not found after update');
  
  return transformChat(updatedChat as any);
}
