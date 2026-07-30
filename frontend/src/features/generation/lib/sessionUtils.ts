import { postService } from '@/entities/post';
import { GenerationPhase, StoryboardFrame, SavedMedia } from '../types';

export interface SessionState {
  mode: 'step-by-step' | 'scenario-only' | 'video-from-scenario';
  taskId?: string;
  status?: 'pending' | 'generating' | 'completed' | 'failed' | 'abandoned';
  prompt?: string;
  phase?: GenerationPhase;
  storyboard?: StoryboardFrame[];
  images?: string[];
  savedMedia?: SavedMedia[];
  caption?: string;
  description?: string;
  postId?: number;
  scenarioPrompt?: string;
  scenarioStoryboard?: StoryboardFrame[];
  scenarioDisplayedText?: string;
  videoScenes?: Array<{ scene: number; description: string; duration: number }>;
  videoUrls?: string[];
  llmModel?: string;
  videoModel?: string;
  aspectRatio?: string;
  videoStyle?: string;
  videoMood?: string;
  sceneCount?: number;
  progress?: { completed_scenes: number; total_scenes: number; progressPercent: number };
  error?: string;
}

/**
 * Сохранить состояние сессии генерации
 */
export async function saveGenerationSession(state: SessionState): Promise<void> {
  try {
    await postService.saveGenerationSession(state);
  } catch (error) {
    console.error('Error saving generation session:', error);
    // Не блокируем работу приложения если сохранение не удалось
  }
}

/**
 * Загрузить сохраненную сессию
 */
export async function loadGenerationSession(
  mode: 'step-by-step' | 'scenario-only' | 'video-from-scenario'
): Promise<SessionState | null> {
  try {
    const response = await postService.getGenerationSession(mode);
    if (response.success && response.session) {
      return response.session as SessionState;
    }
    return null;
  } catch (error) {
    console.error('Error loading generation session:', error);
    return null;
  }
}

/**
 * Удалить сессию
 */
export async function deleteGenerationSession(sessionId: string): Promise<void> {
  try {
    await postService.deleteGenerationSession(sessionId);
  } catch (error) {
    console.error('Error deleting generation session:', error);
  }
}

/**
 * Очистить все сессии
 */
export async function clearGenerationSessions(
  mode?: 'step-by-step' | 'scenario-only' | 'video-from-scenario'
): Promise<void> {
  try {
    await postService.clearGenerationSessions(mode);
  } catch (error) {
    console.error('Error clearing generation sessions:', error);
  }
}

