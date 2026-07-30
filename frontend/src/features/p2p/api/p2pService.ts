import { apiClient } from '@/shared/api';
import { ApiResponse } from '@/shared/types';
import { P2PDeal, CreateDealRequest, P2PChat, P2PMessage, Review } from '../types';
import { handleApiRequest } from './apiHelpers';

export interface GetDealsResponse {
  success: boolean;
  deals?: P2PDeal[];
  error?: string;
}

export interface CreateDealResponse {
  success: boolean;
  deal?: P2PDeal;
  error?: string;
}

export interface GetChatResponse {
  success: boolean;
  chat?: P2PChat;
  deal?: P2PDeal;
  error?: string;
}

export interface GetChatsResponse {
  success: boolean;
  chats?: P2PChat[];
  error?: string;
}

export interface SendMessageResponse {
  success: boolean;
  chat?: P2PChat;
  error?: string;
}

class P2PService {
  async getDeals(type: 'buy' | 'sell' | 'my' | 'active'): Promise<GetDealsResponse> {
    const result = await handleApiRequest<{ deals: P2PDeal[] }>(
      () => apiClient.get<ApiResponse<{ deals: P2PDeal[] }>>(`/api/p2p/deals?type=${type}`),
      'Failed to load deals'
    );
    return {
      success: result.success,
      deals: result.data?.deals,
      error: result.error,
    };
  }

  /** Завершённые сделки пользователя (публичный профиль, без авторизации) */
  async getCompletedDealsByUser(userId: string): Promise<GetDealsResponse> {
    const result = await handleApiRequest<{ deals: P2PDeal[] }>(
      () => apiClient.get<ApiResponse<{ deals: P2PDeal[] }>>(`/api/p2p/users/${userId}/deals`),
      'Failed to load deals'
    );
    return {
      success: result.success,
      deals: result.data?.deals,
      error: result.error,
    };
  }

  async getDealPublic(dealId: string): Promise<{ success: boolean; deal?: P2PDeal; reviews?: Review[]; error?: string }> {
    const result = await handleApiRequest<{ deal: P2PDeal; reviews: Review[] }>(
      () => apiClient.get<ApiResponse<{ deal: P2PDeal; reviews: Review[] }>>(`/api/p2p/deals/${dealId}/public`),
      'Failed to load deal'
    );
    return {
      success: result.success,
      deal: result.data?.deal,
      reviews: result.data?.reviews,
      error: result.error,
    };
  }

  async createDeal(data: CreateDealRequest): Promise<CreateDealResponse & { errorData?: any }> {
    try {
      const result = await handleApiRequest<{ deal: P2PDeal }>(
        () => apiClient.post<ApiResponse<{ deal: P2PDeal }>>('/api/p2p/deals', data),
        'Failed to create deal'
      );
      return {
        success: result.success,
        deal: result.data?.deal,
        error: result.error,
        errorData: (result as any).errorData,
      };
    } catch (error: any) {
      // Если это ошибка лимита, пробрасываем её дальше
      if (error?.response?.status === 429) {
        throw error;
      }
      return {
        success: false,
        error: error?.response?.data?.error || 'Failed to create deal',
        errorData: error?.response?.data,
      };
    }
  }

  async getDeal(dealId: string): Promise<{ success: boolean; deal?: P2PDeal; error?: string }> {
    const result = await handleApiRequest<{ deal: P2PDeal }>(
      () => apiClient.get<ApiResponse<{ deal: P2PDeal }>>(`/api/p2p/deals/${dealId}`),
      'Failed to load deal'
    );
    return {
      success: result.success,
      deal: result.data?.deal,
      error: result.error,
    };
  }

  async getChats(dealId: string): Promise<GetChatsResponse> {
    const result = await handleApiRequest<{ chats: P2PChat[] }>(
      () => apiClient.get<ApiResponse<{ chats: P2PChat[] }>>(`/api/p2p/deals/${dealId}/chats`),
      'Failed to load chats'
    );
    return {
      success: result.success,
      chats: result.data?.chats,
      error: result.error,
    };
  }

  async getChat(chatId: string, limit?: number, afterTimestamp?: string): Promise<GetChatResponse> {
    const params = new URLSearchParams();
    if (limit) params.append('limit', limit.toString());
    if (afterTimestamp) params.append('afterTimestamp', afterTimestamp);
    const queryString = params.toString();
    const url = `/api/p2p/chats/${chatId}${queryString ? `?${queryString}` : ''}`;
    
    const result = await handleApiRequest<{ chat: P2PChat }>(
      () => apiClient.get<ApiResponse<{ chat: P2PChat }>>(url),
      'Failed to load chat'
    );
    return {
      success: result.success,
      chat: result.data?.chat,
      error: result.error,
    };
  }

  // Удалено: checkChatUpdates - не нужен с WebSocket (моментальная доставка)

  async createChat(dealId: string): Promise<GetChatResponse> {
    const result = await handleApiRequest<{ chat: P2PChat }>(
      () => apiClient.post<ApiResponse<{ chat: P2PChat }>>(`/api/p2p/deals/${dealId}/chats`, {}),
      'Failed to create chat'
    );
    return {
      success: result.success,
      chat: result.data?.chat,
      error: result.error,
    };
  }

  async sendMessage(chatId: string, text: string): Promise<GetChatResponse> {
    const result = await handleApiRequest<{ chat: P2PChat }>(
      () => apiClient.post<ApiResponse<{ chat: P2PChat }>>(`/api/p2p/chats/${chatId}/messages`, { text }),
      'Failed to send message'
    );
    return {
      success: result.success,
      chat: result.data?.chat,
      error: result.error,
    };
  }

  async setReadyForDeal(chatId: string): Promise<GetChatResponse> {
    const result = await handleApiRequest<{ chat: P2PChat }>(
      () => apiClient.post<ApiResponse<{ chat: P2PChat }>>(`/api/p2p/chats/${chatId}/ready`, {}),
      'Failed to set ready'
    );
    return {
      success: result.success,
      chat: result.data?.chat,
      error: result.error,
    };
  }

  async markMoneyTransferred(chatId: string, amount?: number): Promise<GetChatResponse> {
    const result = await handleApiRequest<{ chat: P2PChat; deal?: P2PDeal }>(
      () => apiClient.post<ApiResponse<{ chat: P2PChat; deal?: P2PDeal }>>(`/api/p2p/chats/${chatId}/money-transferred`, { amount }),
      'Failed to mark money transferred'
    );
    return {
      success: result.success,
      chat: result.data?.chat,
      deal: result.data?.deal,
      error: result.error,
    };
  }

  async markMoneyNotReceived(chatId: string): Promise<GetChatResponse> {
    const result = await handleApiRequest<{ chat: P2PChat }>(
      () => apiClient.post<ApiResponse<{ chat: P2PChat }>>(`/api/p2p/chats/${chatId}/money-not-received`, {}),
      'Failed to mark money not received'
    );
    return {
      success: result.success,
      chat: result.data?.chat,
      error: result.error,
    };
  }

  async markChatAsRead(chatId: string): Promise<GetChatResponse> {
    const result = await handleApiRequest<{ chat: P2PChat }>(
      () => apiClient.post<ApiResponse<{ chat: P2PChat }>>(`/api/p2p/chats/${chatId}/mark-read`, {}),
      'Failed to mark chat as read'
    );
    return {
      success: result.success,
      chat: result.data?.chat,
      error: result.error,
    };
  }

  async transferPoints(chatId: string, quantity?: number): Promise<GetChatResponse> {
    const result = await handleApiRequest<{ chat: P2PChat; deal?: P2PDeal }>(
      () => apiClient.post<ApiResponse<{ chat: P2PChat; deal?: P2PDeal }>>(`/api/p2p/chats/${chatId}/transfer-points`, { quantity }),
      'Failed to transfer points'
    );
    return {
      success: result.success,
      chat: result.data?.chat,
      deal: result.data?.deal,
      error: result.error,
    };
  }

  async getDealReviews(dealId: string): Promise<{ success: boolean; reviews?: Review[]; error?: string }> {
    const result = await handleApiRequest<{ reviews: Review[] }>(
      () => apiClient.get<ApiResponse<{ reviews: Review[] }>>(`/api/p2p/deals/${dealId}/reviews`),
      'Failed to load reviews'
    );
    return {
      success: result.success,
      reviews: result.data?.reviews,
      error: result.error,
    };
  }

  async leaveReview(
    dealId: string,
    reviewedUserId: string,
    rating: 'positive' | 'negative',
    comment?: string
  ): Promise<{ success: boolean; review?: Review; error?: string }> {
    const result = await handleApiRequest<{ review: Review }>(
      () => apiClient.post<ApiResponse<{ review: Review }>>(`/api/p2p/deals/${dealId}/reviews`, { reviewedUserId, rating, comment }),
      'Failed to leave review'
    );
    return {
      success: result.success,
      review: result.data?.review,
      error: result.error,
    };
  }

  async deleteDeal(dealId: string): Promise<{ success: boolean; error?: string }> {
    const result = await handleApiRequest<{ success: boolean }>(
      () => apiClient.delete<ApiResponse<{ success: boolean }>>(`/api/p2p/deals/${dealId}`),
      'Failed to delete deal'
    );
    return {
      success: result.success,
      error: result.error,
    };
  }

  async updateReview(
    reviewId: string,
    rating?: 'positive' | 'negative',
    comment?: string
  ): Promise<{ success: boolean; review?: Review; error?: string }> {
    const result = await handleApiRequest<{ review: Review }>(
      () => apiClient.put<ApiResponse<{ review: Review }>>(`/api/p2p/reviews/${reviewId}`, { rating, comment }),
      'Failed to update review'
    );
    return {
      success: result.success,
      review: result.data?.review,
      error: result.error,
    };
  }

  async deleteReview(reviewId: string): Promise<{ success: boolean; error?: string }> {
    const result = await handleApiRequest<{ success: boolean }>(
      () => apiClient.delete<ApiResponse<{ success: boolean }>>(`/api/p2p/reviews/${reviewId}`),
      'Failed to delete review'
    );
    return {
      success: result.success,
      error: result.error,
    };
  }

  async getUserReviews(
    userId: string,
    type: 'received' | 'sent',
    limit = 15,
    skip = 0
  ): Promise<{ success: boolean; reviews?: Review[]; error?: string }> {
    const result = await handleApiRequest<{ reviews: Review[] }>(
      () =>
        apiClient.get<ApiResponse<{ reviews: Review[] }>>(
          `/api/p2p/users/${userId}/reviews?type=${type}&limit=${limit}&skip=${skip}`
        ),
      'Failed to load reviews'
    );
    return {
      success: result.success,
      reviews: result.data?.reviews,
      error: result.error,
    };
  }
}

export const p2pService = new P2PService();
