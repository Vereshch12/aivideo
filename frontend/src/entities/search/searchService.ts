/**
 * Сервис для поиска контента
 */
import { apiClient } from '@/shared/api';
import { ApiResponse } from '@/shared/types';
import { Post } from '@/entities/post/types';

export interface SearchResult {
  videos: Post[];
  users: Array<{
    id: string;
    username: string;
    avatarUrl?: string;
    pointsBalance?: number;
    reputation?: number;
  }>;
  prompts: Post[];
  scenarios: Post[];
}

export interface VideoSearchResult {
  posts: Post[];
}

class SearchService {
  /**
   * Полнотекстовый поиск по всем типам контента
   */
  async searchAll(query: string, limit: number = 20): Promise<SearchResult> {
    try {
      const encoded = encodeURIComponent(query);
      const response = await apiClient.get<ApiResponse<SearchResult>>(
        `/api/search?query=${encoded}&limit=${limit}`
      );
      
      if (response.success && response.data) {
        return response.data;
      }
      
      return {
        videos: [],
        users: [],
        prompts: [],
        scenarios: [],
      };
    } catch (error: any) {
      console.error('Error searching:', error);
      return {
        videos: [],
        users: [],
        prompts: [],
        scenarios: [],
      };
    }
  }

  /**
   * Поиск только видео
   */
  async searchVideos(query: string, limit: number = 20): Promise<Post[]> {
    try {
      const encoded = encodeURIComponent(query);
      const response = await apiClient.get<ApiResponse<VideoSearchResult>>(
        `/api/search/videos?query=${encoded}&limit=${limit}`
      );
      
      if (response.success && response.data) {
        return response.data.posts;
      }
      
      return [];
    } catch (error: any) {
      console.error('Error searching videos:', error);
      return [];
    }
  }
}

export const searchService = new SearchService();

