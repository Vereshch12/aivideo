import { useGenerationStore } from '../model/useGenerationStore';

export function useGenerationState() {
  // Используем глобальный store вместо локального состояния
  return useGenerationStore();
}

