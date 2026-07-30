import { useEffect, useRef } from 'react';
import { pollingService } from '../services/pollingService';
import { useGenerationStore } from '../model/useGenerationStore';
import { postService } from '@/entities/post';
import { GenerationResult } from '../types';
import { processScript, processVideos } from '../lib/resultProcessor';
import { POLLING_INTERVAL, MAX_CONSECUTIVE_ERRORS } from '../constants';

interface UsePollingProps {
  onProgress: (progress: number) => void;
  onComplete: (result: {
    storyboard?: any[];
    videos: string[];
    savedMedia?: any[];
    caption?: string;
    description?: string;
    postId?: number;
  }) => void;
  onError: (error: string) => void;
  onPhaseChange: (phase: string) => void;
  setImages: (images: string[]) => void;
  setSavedMedia: (media: any[]) => void;
  setCaption: (caption: string) => void;
  setDescription: (description: string) => void;
  setPostId: (postId: number | null) => void;
  setIsGenerating: (isGenerating: boolean) => void;
}

/**
 * Hook for polling task status
 * Если callback'и пустые (как в GenerationForm) - использует глобальный pollingService
 * Если callback'и активные (как в режимах с локальным состоянием) - создает локальный polling
 */
export function usePolling({
  onProgress,
  onComplete,
  onError,
  onPhaseChange,
  setImages,
  setSavedMedia,
  setCaption,
  setDescription,
  setPostId,
  setIsGenerating,
}: UsePollingProps) {
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const currentTaskIdRef = useRef<string | null>(null);
  const callbacksRef = useRef({ onProgress, onComplete, onError, onPhaseChange, setImages, setSavedMedia, setCaption, setDescription, setPostId, setIsGenerating });
  
  // Обновляем ref при изменении callback'ов
  useEffect(() => {
    callbacksRef.current = { onProgress, onComplete, onError, onPhaseChange, setImages, setSavedMedia, setCaption, setDescription, setPostId, setIsGenerating };
  }, [onProgress, onComplete, onError, onPhaseChange, setImages, setSavedMedia, setCaption, setDescription, setPostId, setIsGenerating]);

  // Проверяем, пустые ли callback'и
  const isCallbackEmpty = (fn: Function) => {
    const fnStr = fn.toString().replace(/\s/g, '');
    return fnStr === '()=>{}' || fnStr === 'function(){}' || fnStr.includes('()=>{}');
  };
  
  const hasActiveCallbacks = 
    !isCallbackEmpty(onComplete) || 
    !isCallbackEmpty(onError) || 
    (!isCallbackEmpty(onProgress) && !isCallbackEmpty(setImages));

  // Восстанавливаем polling при монтировании компонента
  useEffect(() => {
    if (!hasActiveCallbacks) {
      // Используем глобальный pollingService для режимов без локального состояния
      pollingService.resumePollingIfNeeded();
    }
  }, [hasActiveCallbacks]);

  const startPolling = (taskId: string) => {
    if (!hasActiveCallbacks) {
      // Используем глобальный pollingService
      pollingService.startPolling(taskId);
      return;
    }

    // Создаем локальный polling для режимов с локальным состоянием
    currentTaskIdRef.current = taskId;
    
    // Останавливаем предыдущий polling если есть
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
    }

    let consecutiveErrors = 0;
    const callbacks = callbacksRef.current;

    pollingIntervalRef.current = setInterval(async () => {
      try {
        const status = await postService.getTaskStatus(taskId);
        
        consecutiveErrors = 0;
        
        if (status.status === 'completed' && status.result) {
          // Task completed
          if (pollingIntervalRef.current) {
            clearInterval(pollingIntervalRef.current);
            pollingIntervalRef.current = null;
          }
          
          const result = status.result as GenerationResult;
          if (!result) return;
          
          // Process script
          const storyboard = processScript(result);
          
          // Process videos
          const videos = processVideos(result);
          
          callbacks.onComplete({
            storyboard: storyboard || undefined,
            videos,
            savedMedia: result.savedMedia,
            caption: result.caption,
            description: result.description,
            postId: result.postId,
          });
          
          callbacks.setIsGenerating(false);
        } else if (status.status === 'failed' || status.status === 'error') {
          // Task failed
          if (pollingIntervalRef.current) {
            clearInterval(pollingIntervalRef.current);
            pollingIntervalRef.current = null;
          }
          callbacks.onError(status.error || 'Generation failed. Please try again.');
          callbacks.setIsGenerating(false);
        } else {
          // Task still in progress
          const result = status.result as GenerationResult | undefined;
          
          if (result?.progress) {
            const { completed_scenes, total_scenes } = result.progress;
            const progressPercent = Math.round((completed_scenes / total_scenes) * 100);
            callbacks.onProgress(progressPercent);
            
            // Show ready videos if available
            if (result.videos && Array.isArray(result.videos) && result.videos.length > 0) {
              const videos = processVideos(result);
              if (videos.length > 0) {
                callbacks.setImages(videos);
                callbacks.onPhaseChange('images_generating');
                
                if (result.savedMedia && Array.isArray(result.savedMedia)) {
                  callbacks.setSavedMedia(result.savedMedia);
                }
              }
            }
          } else {
            callbacks.onProgress(95);
          }
        }
      } catch (error: any) {
        consecutiveErrors++;
        console.error(`Error polling task status (${consecutiveErrors}/${MAX_CONSECUTIVE_ERRORS}):`, error);
        
        if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
          console.error('Too many consecutive errors, stopping polling');
          if (pollingIntervalRef.current) {
            clearInterval(pollingIntervalRef.current);
            pollingIntervalRef.current = null;
          }
          callbacks.onError('Failed to get task status. Please refresh the page and check your connection.');
          callbacks.setIsGenerating(false);
          return;
        }
      }
    }, POLLING_INTERVAL);
  };

  const stopPolling = () => {
    if (hasActiveCallbacks) {
      // Останавливаем локальный polling
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
      currentTaskIdRef.current = null;
    } else {
      // Останавливаем глобальный polling
      pollingService.stopPolling();
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
      }
    };
  }, []);

  return {
    startPolling,
    stopPolling,
    currentTaskId: hasActiveCallbacks ? currentTaskIdRef.current : pollingService.getCurrentTaskId(),
  };
}

