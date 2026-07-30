'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { Button } from '@/shared/ui/button';
import { Dropdown } from '@/shared/ui/dropdown';
import { Collapsible } from '@/shared/ui/collapsible/Collapsible';
import { VIDEO_MODEL_OPTIONS, getDurationOptionsForModel, getAspectRatioOptionsForModel, getDefaultAspectRatioForModel, VIDEO_STYLE_OPTIONS, VIDEO_MOOD_OPTIONS, DEFAULT_VIDEO_STYLE, DEFAULT_VIDEO_MOOD, IMAGE_LOADING_TEXT } from '../../constants';
import { StoryboardFrame } from '../../types';
import { postService } from '@/entities/post';
import toast from 'react-hot-toast';
import { usePolling } from '../../hooks/usePolling';
import { processVideos } from '../../lib/resultProcessor';
import { GenerationResult } from '../../types';
import { CostConfirmationDialog } from '../components/CostConfirmationDialog';
import { PublishConfirmationDialog } from '../components/PublishConfirmationDialog';
import { publishPost } from '../../lib/publishUtils';
import { VideoCarousel } from '../components/VideoCarousel';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface VideoFromScenarioModeProps {
  onBack: () => void;
}

export function VideoFromScenarioMode({ onBack }: VideoFromScenarioModeProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const initialDurationOptions = getDurationOptionsForModel('text-to-video-pro');
  const initialDuration = parseInt(initialDurationOptions[0]?.value || '4');
  const [scenes, setScenes] = useState<StoryboardFrame[]>([
    { scene: 1, description: '', duration: initialDuration },
  ]);
  const [videoModel, setVideoModel] = useState('text-to-video-pro');
  const [durationOptions, setDurationOptions] = useState(initialDurationOptions);
  const [aspectRatio, setAspectRatio] = useState(getDefaultAspectRatioForModel('text-to-video-pro'));
  const [aspectRatioOptions, setAspectRatioOptions] = useState(getAspectRatioOptionsForModel('text-to-video-pro'));
  const [videoStyle, setVideoStyle] = useState(DEFAULT_VIDEO_STYLE);
  const [videoMood, setVideoMood] = useState(DEFAULT_VIDEO_MOOD);
  // Восстанавливаем состояние генерации из sessionStorage
  const [isGenerating, setIsGenerating] = useState(() => {
    const saved = sessionStorage.getItem('videoFromScenarioIsGenerating');
    return saved === 'true';
  });
  const [error, setError] = useState('');
  const [videos, setVideos] = useState<string[]>(() => {
    const saved = sessionStorage.getItem('videoFromScenarioVideos');
    return saved ? JSON.parse(saved) : [];
  });
  const [showCostDialog, setShowCostDialog] = useState(false);
  const [estimatedCost, setEstimatedCost] = useState<number | null>(null);
  const [isCalculatingCost, setIsCalculatingCost] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [showPublishScenarioDialog, setShowPublishScenarioDialog] = useState(false);
  const [showPublishVideoDialog, setShowPublishVideoDialog] = useState(false);
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);
  const [postId, setPostId] = useState<number | null>(null); // Отслеживаем опубликованный пост
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  useEffect(() => {
    const options = getDurationOptionsForModel(videoModel);
    const ratioOptions = getAspectRatioOptionsForModel(videoModel);
    setDurationOptions(options);
    setAspectRatioOptions(ratioOptions);
    // Reset durations to first available option when model changes
    const defaultDuration = parseInt(options[0]?.value || '5');
    const newScenes = scenes.map(scene => ({
      ...scene,
      duration: parseInt(options.find(opt => parseInt(opt.value) === scene.duration)?.value || options[0]?.value || '5'),
    }));
    setScenes(newScenes);
    // Reset aspect ratio to first available option when model changes
    const defaultRatio = getDefaultAspectRatioForModel(videoModel);
    if (!ratioOptions.find(opt => opt.value === aspectRatio)) {
      setAspectRatio(defaultRatio);
    }
  }, [videoModel]);


  const polling = usePolling({
    onProgress: () => {},
    onComplete: (result) => {
      // result содержит { storyboard, videos, ... } от usePolling
      // Используем videos напрямую, если они есть
      if (result.videos && result.videos.length > 0) {
        setVideos(result.videos);
        sessionStorage.setItem('videoFromScenarioVideos', JSON.stringify(result.videos));
        setCurrentVideoIndex(0);
      } else {
        // Если videos нет, пытаемся обработать result как GenerationResult
        const processedVideos = processVideos(result as any);
        if (processedVideos.length > 0) {
          setVideos(processedVideos);
          sessionStorage.setItem('videoFromScenarioVideos', JSON.stringify(processedVideos));
          setCurrentVideoIndex(0);
        }
      }
      setIsGenerating(false);
      sessionStorage.setItem('videoFromScenarioIsGenerating', 'false');
      sessionStorage.removeItem('videoFromScenarioTaskId');
    },
    onError: (error) => {
      setError(error);
      setIsGenerating(false);
      sessionStorage.setItem('videoFromScenarioIsGenerating', 'false');
      sessionStorage.removeItem('videoFromScenarioTaskId');
    },
    onPhaseChange: () => {},
    setImages: setVideos,
    setSavedMedia: () => {},
    setCaption: () => {},
    setDescription: () => {},
    setPostId: (id: number | null) => setPostId(id),
    setIsGenerating,
  });

  // Проверяем статус задачи при монтировании, если генерация была запущена
  useEffect(() => {
    const checkTaskStatus = async () => {
      // Если есть сохраненные видео, но isGenerating = true, значит генерация завершилась
      const savedVideos = sessionStorage.getItem('videoFromScenarioVideos');
      if (savedVideos && isGenerating) {
        try {
          const parsed = JSON.parse(savedVideos);
          if (parsed && parsed.length > 0) {
            setVideos(parsed);
            setCurrentVideoIndex(0);
            setIsGenerating(false);
            sessionStorage.setItem('videoFromScenarioIsGenerating', 'false');
            sessionStorage.removeItem('videoFromScenarioTaskId');
            return;
          }
        } catch (e) {
          console.error('Error parsing saved videos:', e);
        }
      }

      if (!isGenerating) return;
      
      const savedTaskId = sessionStorage.getItem('videoFromScenarioTaskId');
      if (!savedTaskId) return;

      try {
        const status = await postService.getTaskStatus(savedTaskId);
        
        if (status.status === 'completed' && status.result) {
          // Задача завершена, обновляем состояние
          const processedVideos = processVideos(status.result);
          if (processedVideos.length > 0) {
            setVideos(processedVideos);
            sessionStorage.setItem('videoFromScenarioVideos', JSON.stringify(processedVideos));
            setCurrentVideoIndex(0);
          }
          setIsGenerating(false);
          sessionStorage.setItem('videoFromScenarioIsGenerating', 'false');
          sessionStorage.removeItem('videoFromScenarioTaskId');
        } else if (status.status === 'failed' || status.status === 'error') {
          // Задача провалилась
          setError(status.error || 'Generation failed');
          setIsGenerating(false);
          sessionStorage.setItem('videoFromScenarioIsGenerating', 'false');
          sessionStorage.removeItem('videoFromScenarioTaskId');
        } else {
          // Задача еще идет, возобновляем polling
          polling.startPolling(savedTaskId);
        }
      } catch (error) {
        console.error('Error checking task status:', error);
        // Если не удалось проверить статус, оставляем как есть - polling продолжит работу
      }
    };

    checkTaskStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Только при монтировании

  const addScene = () => {
    const defaultDuration = parseInt(durationOptions[0]?.value || '5');
    setScenes([...scenes, { scene: scenes.length + 1, description: '', duration: defaultDuration }]);
  };

  const removeScene = (index: number) => {
    if (scenes.length > 1) {
      const newScenes = scenes.filter((_, i) => i !== index);
      // Renumber scenes
      setScenes(newScenes.map((s, i) => ({ ...s, scene: i + 1 })));
    }
  };

  const updateScene = (index: number, description: string) => {
    const newScenes = [...scenes];
    newScenes[index] = { ...newScenes[index], description };
    setScenes(newScenes);
  };

  const updateSceneDuration = (index: number, duration: string) => {
    const newScenes = [...scenes];
    newScenes[index] = { ...newScenes[index], duration: parseInt(duration) };
    setScenes(newScenes);
  };

  const handleGenerateClick = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Проверяем авторизацию перед генерацией
    const { isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated) {
      toast.error('Вы не в аккаунте. Пожалуйста, войдите или зарегистрируйтесь');
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return;
    }

    // Validate all scenes have descriptions
    const emptyScenes = scenes.filter(s => !s.description.trim());
    if (emptyScenes.length > 0) {
      setError('Please fill in all scene descriptions');
      return;
    }

    if (isGenerating) {
      toast.error('Generation is already in progress. Please wait for it to complete.');
      return;
    }

    // Calculate cost and show dialog
    setIsCalculatingCost(true);
    try {
      const prompt = scenes.map(s => `Scene ${s.scene}: ${s.description}`).join('\n\n');
      const parameters = {
        sceneCount: scenes.length,
        scenario: scenes,
        aspectRatio: aspectRatio as '9:16' | '16:9' | '1:1',
        style: videoStyle as 'realistic' | 'animated' | '3d' | 'drawn' | 'minimalistic',
        mood: videoMood as 'happy' | 'serious' | 'dramatic' | 'calm' | 'energetic',
      };

      const response = await postService.estimateGenerationCost(
        'llm-pro', // LLM model not needed when scenario is provided, but required for API
        videoModel,
        parameters,
        prompt
      );

      if (response.success && response.cost) {
        setEstimatedCost(response.cost.totalCost);
        setShowCostDialog(true);
      } else {
        toast.error('Failed to calculate cost. Please try again.');
      }
    } catch (error) {
      console.error('Error calculating cost:', error);
      toast.error('Failed to calculate cost. Please try again.');
    } finally {
      setIsCalculatingCost(false);
    }
  };

  const handleCancelGeneration = () => {
    setIsGenerating(false);
    sessionStorage.setItem('videoFromScenarioIsGenerating', 'false');
    sessionStorage.removeItem('videoFromScenarioTaskId');
    polling.stopPolling();
    setError('');
  };

  const handleConfirmGenerate = async () => {
    // Проверяем авторизацию перед генерацией
    const { isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated) {
      toast.error('Вы не в аккаунте. Пожалуйста, войдите или зарегистрируйтесь');
      setShowCostDialog(false);
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return;
    }

    setShowCostDialog(false);
    setIsGenerating(true);
    sessionStorage.setItem('videoFromScenarioIsGenerating', 'true');
    setVideos([]);
    sessionStorage.removeItem('videoFromScenarioVideos');
    setError('');
    setPostId(null); // Сбрасываем postId при начале новой генерации

    try {
      // Create prompt from scenario
      const prompt = scenes.map(s => `Scene ${s.scene}: ${s.description}`).join('\n\n');
      
      const parameters = {
        sceneCount: scenes.length,
        scenario: scenes, // Pass the scenario directly with durations
        aspectRatio: aspectRatio as '9:16' | '16:9' | '1:1',
        style: videoStyle as 'realistic' | 'animated' | '3d' | 'drawn' | 'minimalistic',
        mood: videoMood as 'happy' | 'serious' | 'dramatic' | 'calm' | 'energetic',
      };

      const response = await postService.generateVideo(
        prompt,
        'llm-pro', // LLM model not needed when scenario is provided, but required for API
        videoModel,
        false,
        parameters,
        undefined,
        undefined
      );

      if (response.success && response.taskId) {
        // Сохраняем taskId для проверки при возврате
        sessionStorage.setItem('videoFromScenarioTaskId', response.taskId);
        
        if (response.task?.status === 'completed' && response.task?.result) {
          const processedVideos = processVideos(response.task.result as GenerationResult);
          if (processedVideos.length > 0) {
            setVideos(processedVideos);
            sessionStorage.setItem('videoFromScenarioVideos', JSON.stringify(processedVideos));
          }
          setIsGenerating(false);
          sessionStorage.setItem('videoFromScenarioIsGenerating', 'false');
          sessionStorage.removeItem('videoFromScenarioTaskId');
        } else {
          polling.startPolling(response.taskId);
        }
      } else {
      setError(response.error || 'Failed to start video generation');
      setIsGenerating(false);
      sessionStorage.setItem('videoFromScenarioIsGenerating', 'false');
      sessionStorage.removeItem('videoFromScenarioTaskId');
      }
    } catch (error: any) {
      console.error('Error generating video:', error);
      const errorMessage = error?.response?.data?.error || error?.message || 'Failed to start video generation';
      setError(errorMessage);
      setIsGenerating(false);
      sessionStorage.setItem('videoFromScenarioIsGenerating', 'false');
      sessionStorage.removeItem('videoFromScenarioTaskId');
      polling.stopPolling();
    }
  };

  const handlePublishScenario = () => {
    // Проверяем авторизацию перед публикацией
    const { isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated) {
      toast.error('Вы не в аккаунте. Пожалуйста, войдите или зарегистрируйтесь');
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return;
    }

    // Validate all scenes have descriptions
    const emptyScenes = scenes.filter(s => !s.description.trim());
    if (emptyScenes.length > 0) {
      toast.error('Please fill in all scene descriptions');
      return;
    }
    setShowPublishScenarioDialog(true);
  };

  const handleConfirmPublishScenario = async () => {
    setShowPublishScenarioDialog(false);
    setIsPublishing(true);
    try {
      // Преобразуем scenes в формат сценария для публикации
      // Используем index + 1 для гарантии уникальных и последовательных номеров сцен
      const scenario = scenes.map((scene, index) => ({
        scene: index + 1,
        description: scene.description,
        duration: scene.duration,
      }));

      // Проверяем дубликаты перед публикацией
      const duplicateCheck = await postService.checkDuplicatePost('scenario', {
        scenario,
        originalScenario: scenario,
        prompt: undefined,
        originalPrompt: null,
      });

      if (duplicateCheck.isDuplicate) {
        toast.error(duplicateCheck.error || 'You have already published a similar scenario');
        setIsPublishing(false);
        return;
      }

      // Для scenario постов prompt не нужен (будет создан из scenario на бэкенде)
      // Передаем undefined, чтобы избежать дублирования сцен в description
      const result = await postService.publishScenario(scenario, undefined);
      if (result.success) {
        if (result.postId) {
          const parsedId = result.postId ? parseInt(result.postId, 10) : null;
          setPostId(parsedId && !isNaN(parsedId) ? parsedId : null); // Сохраняем postId после публикации
        }
        toast.success('✅ Scenario published successfully!', {
          duration: 2000,
        });
      } else {
        toast.error(result.error || 'Failed to publish scenario');
      }
    } catch (error: any) {
      console.error('Error publishing scenario:', error);
      toast.error(error?.response?.data?.error || error?.message || 'Failed to publish scenario. Please try again.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handlePublishVideo = () => {
    // Проверяем авторизацию перед публикацией
    const { isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated) {
      toast.error('Вы не в аккаунте. Пожалуйста, войдите или зарегистрируйтесь');
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return;
    }

    if (videos.length === 0) {
      toast.error('No videos to publish. Please generate videos first.');
      return;
    }
    setShowPublishVideoDialog(true);
  };

  const handleConfirmPublishVideo = async () => {
    setShowPublishVideoDialog(false);
    setIsPublishing(true);

    try {
      // Преобразуем scenes в формат сценария для сохранения
      const scenario = scenes.map(scene => ({
        scene: scene.scene,
        description: scene.description,
        duration: scene.duration,
      }));

      // Create prompt from scenario
      const prompt = scenes.map(s => `Scene ${s.scene}: ${s.description}`).join('\n\n');

      // Проверяем дубликаты перед публикацией
      const duplicateCheck = await postService.checkDuplicatePost('media', {
        originalPrompt: prompt,
        originalScenario: scenario,
      });

      if (duplicateCheck.isDuplicate) {
        toast.error(duplicateCheck.error || 'You have already published similar content');
        setIsPublishing(false);
        return;
      }

      const mediaToUse = videos.map((url, idx) => ({
        mediaType: 'video' as const,
        mediaUrl: url,
        thumbnailUrl: url,
        orderIndex: idx,
      }));

      const publishedPostId = await publishPost(
        mediaToUse,
        prompt,
        undefined,
        prompt,
        scenario
      );

      // Сохраняем postId после публикации
      setPostId(publishedPostId);

      toast.success('✅ Video published successfully!', {
        duration: 2000,
      });
    } catch (error: any) {
      console.error('Error publishing video:', error);
      toast.error(error?.response?.data?.error || error?.message || 'Failed to publish video. Please try again.');
    } finally {
      setIsPublishing(false);
    }
  };

  // Определяем, можно ли переключаться (когда генерация завершена или не идет)
  // Кнопка показывается только когда генерация не идет ИЛИ есть результат (videos)
  const canSwitchModes = !isGenerating || videos.length > 0;
  
  return (
    <div className="w-full py-4 md:py-8">
      <div className="w-full max-w-2xl mx-auto px-4">
        {canSwitchModes && (
          <div className="mb-4 md:mb-6 flex items-center justify-between animate-in fade-in slide-in-from-top-4 duration-200">
            <button
              onClick={onBack}
              className="flex items-center gap-2 transition-all duration-200 text-[var(--text-secondary)] hover:text-[var(--foreground)] hover:scale-105"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              <span className="hidden sm:inline">Back to modes</span>
            </button>
            <div className="text-xs md:text-sm text-[var(--text-secondary)]">
              Mode: <span className="font-semibold text-[var(--foreground)]">Video from Scenario</span>
            </div>
          </div>
        )}

        <div className="space-y-4 md:space-y-6 pb-8">
          {isGenerating ? (
            <div className="flex flex-col items-center justify-center space-y-6 py-12">
              {/* Loading spinner */}
              <div className="relative">
                <div className="w-20 h-20 border-4 border-[var(--primary-500)] border-t-transparent rounded-full animate-spin"></div>
              </div>

              {/* Loading text */}
              <div className="text-center space-y-2">
                <p className="text-lg text-[var(--foreground)] max-w-md">
                  {IMAGE_LOADING_TEXT}
                </p>
                <p className="text-base text-[var(--text-secondary)] max-w-md">
                  Please do not leave this page while generation is in progress
                </p>
              </div>

              {/* Cancel button */}
              <Button
                onClick={handleCancelGeneration}
                variant="secondary"
                className="px-6 py-2"
              >
                Cancel
              </Button>
            </div>
          ) : videos.length === 0 ? (
            <>
              <div className="text-center space-y-2 animate-in fade-in slide-in-from-bottom-4 duration-200">
                <h2 className="text-2xl md:text-3xl font-bold text-[var(--foreground)] bg-gradient-to-r from-[var(--foreground)] to-[var(--text-secondary)] bg-clip-text text-transparent">
                  {t('servers.createVideoFromScenario')}
                </h2>
                <p className="text-sm md:text-base text-[var(--text-secondary)]">
                  {t('servers.fillScenarioScenes')}
                </p>
              </div>

              <form onSubmit={handleGenerateClick} className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-200">
                {/* Video Model selection - always visible */}
                <div>
                  <Dropdown
                    options={VIDEO_MODEL_OPTIONS}
                    value={videoModel}
                    onChange={setVideoModel}
                    label="Video Model"
                    placeholder="Select model for video generation"
                  />
                </div>

                {/* Additional Settings - Collapsible */}
                <Collapsible title="Additional Settings" defaultOpen={false}>
                  <div className="space-y-3">
                    <Dropdown
                      options={aspectRatioOptions}
                      value={aspectRatio}
                      onChange={setAspectRatio}
                      label="Video Orientation"
                      placeholder="Select video aspect ratio"
                    />
                    <Dropdown
                      options={VIDEO_STYLE_OPTIONS}
                      value={videoStyle}
                      onChange={setVideoStyle}
                      label="Video Style"
                      placeholder="Select video style"
                    />
                    <Dropdown
                      options={VIDEO_MOOD_OPTIONS}
                      value={videoMood}
                      onChange={setVideoMood}
                      label="Video Mood"
                      placeholder="Select video mood"
                    />
                  </div>
                </Collapsible>

                {/* Scenes */}
                <div className="space-y-4">
                  {scenes.map((scene, index) => (
                    <div 
                      key={index} 
                      className="p-4 bg-[var(--card-bg)] border border-[var(--border-color)] rounded-lg space-y-3 transition-all duration-200 hover:border-[var(--primary-500)]/50 hover:shadow-md"
                    >
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-semibold text-[var(--foreground)]">
                          Scene {scene.scene}:
                        </label>
                        {scenes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeScene(index)}
                            className="text-red-500 hover:text-red-600 text-sm font-medium transition-all duration-200 hover:scale-110 active:scale-95"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <textarea
                        value={scene.description}
                        onChange={(e) => updateScene(index, e.target.value)}
                        className="w-full p-3 border border-[var(--border)] rounded-lg bg-[var(--card-bg)] text-[var(--foreground)] resize-y min-h-[80px] focus:outline-none focus:ring-2 focus:ring-[var(--primary-500)] transition-all duration-200 focus:border-[var(--primary-500)]"
                        placeholder={`Scene ${scene.scene} description...`}
                      />
                      <div>
                        <Dropdown
                          options={durationOptions}
                          value={scene.duration?.toString() || durationOptions[0]?.value || '5'}
                          onChange={(value) => updateSceneDuration(index, value)}
                          label="Scene Duration"
                          placeholder="Select duration for this scene"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <Button
                  type="button"
                  onClick={addScene}
                  variant="outline"
                  className="w-full transition-all duration-200 hover:scale-[1.01] hover:shadow-md"
                >
                  + Add Scene
                </Button>

                {error && (
                  <p className="mt-2 text-sm text-red-500 text-center">{error}</p>
                )}

                <div className="flex flex-col gap-2 md:gap-3">
                  <Button
                    type="button"
                    onClick={handlePublishScenario}
                    variant="secondary"
                    className="w-full py-2 md:py-2.5 text-sm md:text-base font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={isPublishing || scenes.some(s => !s.description.trim()) || postId !== null}
                  >
                    {postId !== null ? t('generate.postAlreadyPosted') : isPublishing ? t('generate.publishing') : 'Publish Scenario'}
                  </Button>
                  <Button
                    type="submit"
                    className="w-full py-2 md:py-2.5 text-sm md:text-base font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={isCalculatingCost}
                    isLoading={isCalculatingCost}
                  >
                    {isCalculatingCost
                      ? 'Calculating Cost...'
                      : 'Generate Video'
                    }
                  </Button>
                </div>
              </form>

              <div className="p-4 bg-primary-500/10 border border-primary-500/20 rounded-lg">
                <p className="text-sm text-[var(--text-secondary)] text-center">
                  💡 <strong>Tip:</strong> Add as many scenes as needed. Each scene will be converted into a video segment with its own duration.
                </p>
              </div>
            </>
          ) : (
            <div className="space-y-6">
              <div className="text-center space-y-2">
                <h2 className="text-3xl font-bold text-[var(--foreground)]">
                  Video Generated!
                </h2>
                <p className="text-[var(--text-secondary)]">
                  Your video has been successfully created.
                </p>
              </div>

              {/* Video carousel */}
              {videos.length > 0 && (
                <VideoCarousel
                  images={videos}
                  currentImageIndex={currentVideoIndex}
                  onPrev={() => setCurrentVideoIndex(prev => (prev - 1 + videos.length) % videos.length)}
                  onNext={() => setCurrentVideoIndex(prev => (prev + 1) % videos.length)}
                  onIndexChange={setCurrentVideoIndex}
                  onTouchStart={(e) => {
                    touchStartX.current = e.touches[0].clientX;
                  }}
                  onTouchMove={(e) => {
                    touchEndX.current = e.touches[0].clientX;
                  }}
                  onTouchEnd={() => {
                    if (touchStartX.current !== null && touchEndX.current !== null) {
                      const diff = touchStartX.current - touchEndX.current;
                      const minSwipeDistance = 50;
                      if (Math.abs(diff) > minSwipeDistance) {
                        if (diff > 0) {
                          setCurrentVideoIndex(prev => (prev + 1) % videos.length);
                        } else {
                          setCurrentVideoIndex(prev => (prev - 1 + videos.length) % videos.length);
                        }
                      }
                      touchStartX.current = null;
                      touchEndX.current = null;
                    }
                  }}
                  aspectRatio={aspectRatio as '9:16' | '16:9' | '1:1'}
                />
              )}

              <div className="flex flex-col gap-2 md:gap-3">
                <Button
                  onClick={handlePublishVideo}
                  className="w-full py-2 md:py-2.5 text-sm md:text-base font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={isPublishing || postId !== null}
                >
                  {postId !== null ? t('generate.postAlreadyPosted') : isPublishing ? t('generate.publishing') : 'Publish to Feed'}
                </Button>
                <div className="flex gap-2 md:gap-3">
                  <Button
                    onClick={() => {
                      setVideos([]);
                      const defaultDuration = parseInt(durationOptions[0]?.value || '5');
                      setScenes([{ scene: 1, description: '', duration: defaultDuration }]);
                      setPostId(null); // Сбрасываем postId при создании нового
                    }}
                    variant="secondary"
                    className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium"
                  >
                    Generate New
                  </Button>
                  <Button
                    onClick={() => {
                      videos.forEach(video => {
                        const link = document.createElement('a');
                        link.href = video;
                        link.download = `video-${Date.now()}.mp4`;
                        link.click();
                      });
                      toast.success('Videos downloaded!');
                    }}
                    variant="secondary"
                    className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium"
                  >
                    Download All
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <CostConfirmationDialog
        isOpen={showCostDialog}
        cost={estimatedCost}
        isLoading={isGenerating}
        onConfirm={handleConfirmGenerate}
        onCancel={() => {
          setShowCostDialog(false);
          setEstimatedCost(null);
        }}
      />
      <PublishConfirmationDialog
        isOpen={showPublishScenarioDialog}
        onConfirm={handleConfirmPublishScenario}
        onCancel={() => setShowPublishScenarioDialog(false)}
        title="Publish Scenario"
        message="Are you sure you want to publish this scenario?"
        isLoading={isPublishing}
      />
      <PublishConfirmationDialog
        isOpen={showPublishVideoDialog}
        onConfirm={handleConfirmPublishVideo}
        onCancel={() => setShowPublishVideoDialog(false)}
        title="Publish Video"
        message="Are you sure you want to publish this video?"
        isLoading={isPublishing}
      />
    </div>
  );
}
