import { postService } from '@/entities/post';
import { GenerationResult } from '../types';
import { processScript, processVideos } from '../lib/resultProcessor';
import { POLLING_INTERVAL, MAX_CONSECUTIVE_ERRORS } from '../constants';
import { useGenerationStore } from '../model/useGenerationStore';

class PollingService {
  private pollingInterval: NodeJS.Timeout | null = null;
  private currentTaskId: string | null = null;
  private consecutiveErrors = 0;

  startPolling(taskId: string) {
    // Останавливаем предыдущий polling если есть
    this.stopPolling();
    
    this.currentTaskId = taskId;
    this.consecutiveErrors = 0;
    
    // Сохраняем taskId в store
    useGenerationStore.getState().setCurrentTaskId(taskId);
    useGenerationStore.getState().setIsGenerating(true);

    this.pollingInterval = setInterval(async () => {
      try {
        const status = await postService.getTaskStatus(taskId);
        
        this.consecutiveErrors = 0;
        
        const store = useGenerationStore.getState();
        
        if (status.status === 'completed' && status.result) {
          // Task completed
          this.stopPolling();
          
          const result = status.result as GenerationResult;
          if (!result) return;
          
          // Сохраняем productAssociations если они есть
          if (result.productAssociations && Array.isArray(result.productAssociations)) {
            store.setProductAssociations(result.productAssociations);
            console.log('✅ Saved productAssociations to store:', result.productAssociations.length, 'associations');
          }
          
          // Process script
          const storyboard = processScript(result);
          
          // Process videos
          const videos = processVideos(result);
          
          if (videos.length > 0) {
            if (storyboard) {
              store.setStoryboard(storyboard);
            }
            store.setImages(videos);
            if (result.savedMedia) {
              store.setSavedMedia(result.savedMedia);
            }
            if (result.caption) {
              store.setCaption(result.caption);
            }
            if (result.description) {
              store.setDescription(result.description);
            }
            if (result.postId) {
              store.setPostId(result.postId);
            }
            store.setScriptGenerationProgress(100);
            store.setPhase('images_complete');
            store.setIsGenerating(false);
          } else {
            if (storyboard) {
              store.setStoryboard(storyboard);
            }
            store.setScriptGenerationProgress(100);
            store.setPhase('script_complete');
            store.setIsGenerating(false);
          }
        } else if (status.status === 'failed' || status.status === 'error') {
          // Task failed
          this.stopPolling();
          store.setError(status.error || 'Generation failed. Please try again.');
          store.setPhase('initial');
          store.setIsGenerating(false);
        } else {
          // Task still in progress
          const result = status.result as GenerationResult | undefined;
          
          if (result?.progress) {
            const { completed_scenes, total_scenes } = result.progress;
            const progressPercent = Math.round((completed_scenes / total_scenes) * 100);
            store.setScriptGenerationProgress(progressPercent);
            
            // Show ready videos if available
            if (result.videos && Array.isArray(result.videos) && result.videos.length > 0) {
              const videos = processVideos(result);
              if (videos.length > 0) {
                store.setImages(videos);
                store.setPhase('images_generating');
                
                if (result.savedMedia && Array.isArray(result.savedMedia)) {
                  store.setSavedMedia(result.savedMedia);
                }
              }
            }
          } else {
            store.setScriptGenerationProgress(95); // Use approximate progress
          }
        }
      } catch (error: any) {
        this.consecutiveErrors++;
        console.error(`Error polling task status (${this.consecutiveErrors}/${MAX_CONSECUTIVE_ERRORS}):`, error);
        
        if (this.consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
          console.error('Too many consecutive errors, stopping polling');
          this.stopPolling();
          const store = useGenerationStore.getState();
          store.setError('Failed to get task status. Please refresh the page and check your connection.');
          store.setIsGenerating(false);
          return;
        }
        
        // Handle specific error types
        if (error?.response?.status === 503 || error?.response?.status === 504) {
          console.log('Service temporarily unavailable, continuing polling...');
        } else if (error?.message?.includes('Server Action') || error?.message?.includes('workers')) {
          console.log('Server Action error (known Next.js issue), continuing polling...');
        } else {
          console.warn('Polling error, but continuing:', error?.message || error);
        }
      }
    }, POLLING_INTERVAL);
  }

  stopPolling() {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
    }
    this.currentTaskId = null;
    this.consecutiveErrors = 0;
  }

  getCurrentTaskId(): string | null {
    return this.currentTaskId;
  }

  isPolling(): boolean {
    return this.pollingInterval !== null;
  }

  // Восстанавливаем polling если есть активная задача
  resumePollingIfNeeded() {
    const store = useGenerationStore.getState();
    const taskId = store.currentTaskId;
    
    if (taskId && store.isGenerating && !this.isPolling()) {
      console.log('Resuming polling for task:', taskId);
      this.startPolling(taskId);
    }
  }
}

// Singleton instance
export const pollingService = new PollingService();

