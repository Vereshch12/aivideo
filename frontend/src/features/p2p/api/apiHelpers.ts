import { apiClient } from '@/shared/api';
import { ApiResponse } from '@/shared/types';

/**
 * Универсальный обработчик API запросов
 */
export async function handleApiRequest<T>(
  request: () => Promise<ApiResponse<T>>,
  errorMessage: string
): Promise<{ success: boolean; data?: T; error?: string }> {
  try {
    const response = await request();
    if (response.success && response.data) {
      return {
        success: true,
        data: response.data,
      };
    }
    return {
      success: false,
      error: response.error || errorMessage,
    };
  } catch (error: any) {
    console.error(`Error: ${errorMessage}`, error);
    // Сохраняем полную информацию об ошибке для обработки лимитов
    const errorData = error?.response?.data;
    // Если это ошибка лимита (429), пробрасываем её дальше
    if (error?.response?.status === 429 && errorData) {
      throw error; // Пробрасываем ошибку, чтобы её можно было обработать в компоненте
    }
    return {
      success: false,
      error: errorData?.error || errorMessage,
      errorData: errorData, // Передаем полные данные об ошибке
    } as any;
  }
}
