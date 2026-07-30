'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { Button } from '@/shared/ui/button';
import { ModelSelector } from '../components/ModelSelector';
import { Dropdown } from '@/shared/ui/dropdown';
import { LLM_MODEL_OPTIONS, SCRIPT_LOADING_TEXT } from '../../constants';
import { StoryboardFrame } from '../../types';
import { postService } from '@/entities/post';
import toast from 'react-hot-toast';
import { usePolling } from '../../hooks/usePolling';
import { processScript } from '../../lib/resultProcessor';
import { CostConfirmationDialog } from '../components/CostConfirmationDialog';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { PublishConfirmationDialog } from '../components/PublishConfirmationDialog';

interface ScenarioOnlyModeProps {
  onBack: () => void;
}

const SCENE_COUNT_OPTIONS = Array.from({ length: 10 }, (_, i) => ({
  value: String(i + 1),
  label: `${i + 1} scene${i !== 0 ? 's' : ''}`,
}));

export function ScenarioOnlyMode({ onBack }: ScenarioOnlyModeProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const [prompt, setPrompt] = useState('');
  const [llmModel, setLlmModel] = useState('llm-pro');
  const [sceneCount, setSceneCount] = useState('4');
  // Восстанавливаем состояние генерации из sessionStorage
  const [isGenerating, setIsGenerating] = useState(() => {
    const saved = sessionStorage.getItem('scenarioOnlyIsGenerating');
    return saved === 'true';
  });
  const [error, setError] = useState('');
  const [storyboard, setStoryboard] = useState<StoryboardFrame[]>(() => {
    const saved = sessionStorage.getItem('scenarioOnlyStoryboard');
    return saved ? JSON.parse(saved) : [];
  });
  const [displayedText, setDisplayedText] = useState('');
  const [showCostDialog, setShowCostDialog] = useState(false);
  const [estimatedCost, setEstimatedCost] = useState<number | null>(null);
  const [isCalculatingCost, setIsCalculatingCost] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [showPublishPromptDialog, setShowPublishPromptDialog] = useState(false);
  const [showPublishScenarioDialog, setShowPublishScenarioDialog] = useState(false);
  const [postId, setPostId] = useState<number | null>(null); // Отслеживаем опубликованный пост

  const polling = usePolling({
    onProgress: () => {},
    onComplete: (result) => {
      // result содержит { storyboard, videos, ... } от usePolling
      // Если есть storyboard, используем его напрямую
      if (result.storyboard && result.storyboard.length > 0) {
        setStoryboard(result.storyboard);
        sessionStorage.setItem('scenarioOnlyStoryboard', JSON.stringify(result.storyboard));
        const storyboardText = result.storyboard.map((s: any) => `Scene ${s.scene}: ${s.description}`).join('\n\n');
        setDisplayedText(storyboardText);
      } else {
        // Если storyboard нет, пытаемся обработать result как GenerationResult
        const processed = processScript(result as any);
        if (processed) {
          setStoryboard(processed);
          sessionStorage.setItem('scenarioOnlyStoryboard', JSON.stringify(processed));
          const storyboardText = processed.map(s => `Scene ${s.scene}: ${s.description}`).join('\n\n');
          setDisplayedText(storyboardText);
        }
      }
      setIsGenerating(false);
      sessionStorage.setItem('scenarioOnlyIsGenerating', 'false');
      sessionStorage.removeItem('scenarioOnlyTaskId');
    },
    onError: (error) => {
      setError(error);
      setIsGenerating(false);
      sessionStorage.setItem('scenarioOnlyIsGenerating', 'false');
    },
    onPhaseChange: () => {},
    setImages: () => {},
    setSavedMedia: () => {},
    setCaption: () => {},
    setDescription: () => {},
    setPostId: (id: number | null) => setPostId(id),
    setIsGenerating,
  });

  // Проверяем статус задачи при монтировании, если генерация была запущена
  useEffect(() => {
    const checkTaskStatus = async () => {
      // Если есть сохраненный storyboard, но isGenerating = true, значит генерация завершилась
      const savedStoryboard = sessionStorage.getItem('scenarioOnlyStoryboard');
      if (savedStoryboard && isGenerating) {
        try {
          const parsed = JSON.parse(savedStoryboard);
          if (parsed && parsed.length > 0) {
            setStoryboard(parsed);
            const storyboardText = parsed.map((s: any) => `Scene ${s.scene}: ${s.description}`).join('\n\n');
            setDisplayedText(storyboardText);
            setIsGenerating(false);
            sessionStorage.setItem('scenarioOnlyIsGenerating', 'false');
            sessionStorage.removeItem('scenarioOnlyTaskId');
            return;
          }
        } catch (e) {
          console.error('Error parsing saved storyboard:', e);
        }
      }

      if (!isGenerating) return;
      
      const savedTaskId = sessionStorage.getItem('scenarioOnlyTaskId');
      if (!savedTaskId) return;

      try {
        const status = await postService.getTaskStatus(savedTaskId);
        
        if (status.status === 'completed' && status.result) {
          // Задача завершена, обновляем состояние
          const processed = processScript(status.result);
          if (processed) {
            setStoryboard(processed);
            sessionStorage.setItem('scenarioOnlyStoryboard', JSON.stringify(processed));
            const storyboardText = processed.map(s => `Scene ${s.scene}: ${s.description}`).join('\n\n');
            setDisplayedText(storyboardText);
          }
          setIsGenerating(false);
          sessionStorage.setItem('scenarioOnlyIsGenerating', 'false');
          sessionStorage.removeItem('scenarioOnlyTaskId');
        } else if (status.status === 'failed' || status.status === 'error') {
          // Задача провалилась
          setError(status.error || 'Generation failed');
          setIsGenerating(false);
          sessionStorage.setItem('scenarioOnlyIsGenerating', 'false');
          sessionStorage.removeItem('scenarioOnlyTaskId');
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

  const handleGenerateClick = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Проверяем авторизацию перед генерацией
    const { isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated) {
      toast.error(t('generate.notSignedInGenerate'));
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return;
    }

    if (!prompt.trim()) {
      setError(t('generate.enterPromptForScenario'));
      return;
    }

    if (isGenerating) {
      toast.error(t('generate.generationInProgress'));
      return;
    }

    // Calculate cost and show dialog
    setIsCalculatingCost(true);
    try {
      const parameters = {
        sceneCount: parseInt(sceneCount),
      };

      const response = await postService.estimateGenerationCost(
        llmModel,
        undefined, // No video model for scenario-only
        parameters,
        prompt
      );

      if (response.success && response.cost) {
        setEstimatedCost(response.cost.totalCost);
        setShowCostDialog(true);
      } else {
        toast.error(t('generate.failedToCalculateCost'));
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
    sessionStorage.setItem('scenarioOnlyIsGenerating', 'false');
    sessionStorage.removeItem('scenarioOnlyTaskId');
    polling.stopPolling();
    setError('');
  };

  const handleConfirmGenerate = async () => {
    // Проверяем авторизацию перед генерацией
    const { isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated) {
      toast.error(t('generate.notSignedInGenerate'));
      setShowCostDialog(false);
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return;
    }

    setShowCostDialog(false);
    setIsGenerating(true);
    sessionStorage.setItem('scenarioOnlyIsGenerating', 'true');
    setStoryboard([]);
    sessionStorage.removeItem('scenarioOnlyStoryboard');
    setDisplayedText('');
    setError('');
    setPostId(null); // Сбрасываем postId при начале новой генерации

    try {
      const parameters = {
        sceneCount: parseInt(sceneCount),
        generateVideo: false, // Only generate scenario
      };

      const response = await postService.generateVideo(
        prompt,
        llmModel,
        undefined, // No video model for scenario-only
        false,
        parameters,
        undefined,
        undefined
      );

      if (response.success && response.taskId) {
        // Сохраняем taskId для проверки при возврате
        sessionStorage.setItem('scenarioOnlyTaskId', response.taskId);
        
        if (response.task?.status === 'completed' && response.task?.result) {
          const processed = processScript(response.task.result);
          if (processed) {
            setStoryboard(processed);
            sessionStorage.setItem('scenarioOnlyStoryboard', JSON.stringify(processed));
            const storyboardText = processed.map(s => `Scene ${s.scene}: ${s.description}`).join('\n\n');
            setDisplayedText(storyboardText);
          }
          setIsGenerating(false);
          sessionStorage.setItem('scenarioOnlyIsGenerating', 'false');
          sessionStorage.removeItem('scenarioOnlyTaskId');
        } else {
          polling.startPolling(response.taskId);
        }
      } else {
        setError(response.error || t('generate.failedToStartScenario'));
        setIsGenerating(false);
        sessionStorage.setItem('scenarioOnlyIsGenerating', 'false');
      }
    } catch (error: any) {
      console.error('Error generating scenario:', error);
      const errorMessage = error?.response?.data?.error || error?.message || t('generate.failedToStartScenario');
      setError(errorMessage);
      setIsGenerating(false);
      sessionStorage.setItem('scenarioOnlyIsGenerating', 'false');
      polling.stopPolling();
    }
  };

  const handlePublishPrompt = () => {
    // Проверяем авторизацию перед публикацией
    const { isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated) {
      toast.error(t('generate.notSignedInGenerate'));
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return;
    }

    if (!prompt.trim()) {
      toast.error(t('generate.enterPromptToPublish'));
      return;
    }
    setShowPublishPromptDialog(true);
  };

  const handleConfirmPublishPrompt = async () => {
    setShowPublishPromptDialog(false);
    setIsPublishing(true);
    try {
      // Проверяем дубликаты перед публикацией
      const duplicateCheck = await postService.checkDuplicatePost('prompt', {
        prompt: prompt.trim(),
        originalPrompt: prompt.trim(),
      });

      if (duplicateCheck.isDuplicate) {
        toast.error(duplicateCheck.error || t('generate.duplicatePost'));
        setIsPublishing(false);
        return;
      }

      const result = await postService.publishPrompt(prompt);
      if (result.success) {
        if (result.postId) {
          const parsedId = parseInt(result.postId, 10);
          setPostId(parsedId && !isNaN(parsedId) ? parsedId : null); // Сохраняем postId после публикации
        }
        toast.success(t('generate.promptPublished'), {
          duration: 2000,
        });
      } else {
        toast.error(result.error || t('generate.failedToPublish'));
      }
    } catch (error: any) {
      console.error('Error publishing prompt:', error);
      toast.error(error?.response?.data?.error || error?.message || t('generate.failedToPublish'));
    } finally {
      setIsPublishing(false);
    }
  };

  const handlePublishScenario = () => {
    // Проверяем авторизацию перед публикацией
    const { isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated) {
      toast.error(t('generate.notSignedInGenerate'));
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return;
    }

    if (storyboard.length === 0) {
      toast.error(t('generate.noScenarioToPublish'));
      return;
    }
    setShowPublishScenarioDialog(true);
  };

  const handleConfirmPublishScenario = async () => {
    setShowPublishScenarioDialog(false);
    setIsPublishing(true);
    try {
      // Преобразуем storyboard в формат сценария для публикации
      const scenario = storyboard.map(frame => ({
        scene: frame.scene,
        description: frame.description,
        duration: frame.duration,
      }));

      // Проверяем дубликаты перед публикацией
      const duplicateCheck = await postService.checkDuplicatePost('scenario', {
        scenario,
        originalScenario: scenario,
        prompt,
        originalPrompt: prompt || null,
      });

      if (duplicateCheck.isDuplicate) {
        toast.error(duplicateCheck.error || t('generate.duplicatePost'));
        setIsPublishing(false);
        return;
      }

      const result = await postService.publishScenario(scenario, prompt);
      if (result.success) {
        if (result.postId) {
          const parsedId = parseInt(result.postId, 10);
          setPostId(parsedId && !isNaN(parsedId) ? parsedId : null); // Сохраняем postId после публикации
        }
        toast.success(t('generate.scenarioPublished'), {
          duration: 2000,
        });
      } else {
        toast.error(result.error || t('generate.failedToPublishScenario'));
      }
    } catch (error: any) {
      console.error('Error publishing scenario:', error);
      toast.error(error?.response?.data?.error || error?.message || t('generate.failedToPublishScenario'));
    } finally {
      setIsPublishing(false);
    }
  };

  // Определяем, можно ли переключаться (когда генерация завершена или не идет)
  // Кнопка показывается только когда генерация не идет ИЛИ есть результат (storyboard)
  const canSwitchModes = !isGenerating || storyboard.length > 0;
  
  return (
    <div className="w-full flex items-center justify-center py-8 min-h-0">
      <div className="w-full max-w-2xl mx-auto px-4 h-full flex flex-col">
        {canSwitchModes && (
          <div className="mb-6 flex items-center justify-between flex-shrink-0">
            <button
              onClick={onBack}
              className="flex items-center gap-2 transition-colors text-[var(--text-secondary)] hover:text-[var(--foreground)]"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              <span>{t('generate.backToModes')}</span>
            </button>
            <div className="text-sm text-[var(--text-secondary)]">
              {t('generate.mode')}: <span className="font-semibold text-[var(--foreground)]">{t('generate.scenarioOnlyTitle')}</span>
            </div>
          </div>
        )}

        <div className="space-y-6 pb-8">
          {isGenerating ? (
            <div className="flex flex-col items-center justify-center space-y-6 py-12">
              {/* Loading spinner */}
              <div className="relative">
                <div className="w-20 h-20 border-4 border-[var(--primary-500)] border-t-transparent rounded-full animate-spin"></div>
              </div>

              {/* Loading text */}
              <div className="text-center space-y-2">
                <p className="text-lg text-[var(--foreground)] max-w-md">
                  {SCRIPT_LOADING_TEXT}
                </p>
                <p className="text-base text-[var(--text-secondary)] max-w-md">
                  {t('generate.doNotLeavePage')}
                </p>
              </div>

              {/* Cancel button */}
              <Button
                onClick={handleCancelGeneration}
                variant="secondary"
                className="px-6 py-2"
              >
                {t('common.cancel')}
              </Button>
            </div>
          ) : storyboard.length === 0 ? (
            <>
              <div className="text-center space-y-2">
                <h2 className="text-3xl font-bold text-[var(--foreground)]">
                  {t('generate.generateScenario')}
                </h2>
                <p className="text-[var(--text-secondary)]">
                  {t('generate.generateScenarioDescription')}
                </p>
              </div>

              <form onSubmit={handleGenerateClick} className="space-y-4">
                <ModelSelector
                  options={LLM_MODEL_OPTIONS}
                  value={llmModel}
                  onChange={setLlmModel}
                  label={t('generate.scriptModel')}
                  placeholder={t('generate.selectScriptModel')}
                />

                <div>
                  <label className="block text-sm font-medium mb-1 text-[var(--foreground)]">
                    {t('generate.numberOfScenes')}
                  </label>
                  <Dropdown
                    options={SCENE_COUNT_OPTIONS}
                    value={sceneCount}
                    onChange={setSceneCount}
                    placeholder={t('generate.selectNumberOfScenes')}
                  />
                </div>

                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={t('generate.enterPromptForScenario')}
                  className="w-full bg-[var(--card-bg)] text-[var(--foreground)] border border-[var(--border-color)] p-4 rounded-lg min-h-[170px] resize-y"
                  maxLength={500}
                />

                {error && (
                  <p className="mt-2 text-sm text-red-500 text-center">{error}</p>
                )}

                <div className="flex gap-2 md:gap-3">
                  <Button
                    type="button"
                    onClick={handlePublishPrompt}
                    variant="secondary"
                    className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium"
                    disabled={!prompt.trim() || isPublishing || postId !== null}
                  >
                    {postId !== null ? t('generate.postAlreadyPosted') : isPublishing ? t('generate.publishing') : t('generate.publishPrompt')}
                  </Button>
                  <Button
                    type="submit"
                    className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium"
                    disabled={!prompt.trim() || isCalculatingCost}
                    isLoading={isCalculatingCost}
                  >
                    {isCalculatingCost
                      ? t('generate.calculatingCost')
                      : t('generate.generateScenario')
                    }
                  </Button>
                </div>
              </form>

              <div className="p-4 bg-primary-500/10 border border-primary-500/20 rounded-lg">
                <p className="text-sm text-[var(--text-secondary)] text-center">
                  💡 <strong>{t('generate.note')}:</strong> {t('generate.scenarioOnlyNote')}
                </p>
              </div>
            </>
          ) : (
            <div className="space-y-6">
              <div className="text-center space-y-2">
                <h2 className="text-3xl font-bold text-[var(--foreground)]">
                  {t('generate.generatedScenario')}
                </h2>
                <p className="text-[var(--text-secondary)]">
                  {t('generate.reviewScenarioDescription')}
                </p>
              </div>

              <div className="space-y-4">
                {storyboard.map((frame, index) => (
                  <div 
                    key={index} 
                    className="space-y-3 p-4 bg-[var(--card-bg)] border border-[var(--border-color)] rounded-lg transition-all duration-200 hover:border-[var(--primary-500)]/50 hover:shadow-md"
                  >
                    <div className="space-y-2">
                      <label className="text-sm font-semibold text-[var(--foreground)]">
                        {t('generate.scene')} {frame.scene}:
                      </label>
                      <textarea
                        value={frame.description}
                        onChange={(e) => {
                          const newStoryboard = [...storyboard];
                          newStoryboard[index] = { ...newStoryboard[index], description: e.target.value };
                          setStoryboard(newStoryboard);
                        }}
                        className="w-full p-3 border border-[var(--border)] rounded-lg bg-[var(--card-bg)] text-[var(--foreground)] resize-y min-h-[100px] focus:outline-none focus:ring-2 focus:ring-[var(--primary-500)] transition-all duration-200 focus:border-[var(--primary-500)]"
                        placeholder={`${t('generate.scene')} ${frame.scene} ${t('generate.description')}...`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-2 md:gap-3">
                <Button
                  onClick={handlePublishScenario}
                  className="w-full py-2 md:py-2.5 text-sm md:text-base font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={isPublishing || postId !== null}
                >
                  {postId !== null ? t('generate.postAlreadyPosted') : isPublishing ? t('generate.publishing') : t('generate.publishScenario')}
                </Button>
                <div className="flex gap-2 md:gap-3">
                  <Button
                    onClick={() => {
                      const text = storyboard.map(s => `${t('generate.scene')} ${s.scene}: ${s.description}`).join('\n\n');
                      navigator.clipboard.writeText(text);
                      toast.success(t('generate.scenarioCopied'));
                    }}
                    variant="secondary"
                    className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium"
                  >
                    {t('generate.copyScenario')}
                  </Button>
                  <Button
                    onClick={() => {
                      setStoryboard([]);
                      setDisplayedText('');
                      setPrompt('');
                      setPostId(null); // Сбрасываем postId при создании нового
                    }}
                    variant="outline"
                    className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium"
                  >
                    {t('generate.generateNew')}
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
        isOpen={showPublishPromptDialog}
        onConfirm={handleConfirmPublishPrompt}
        onCancel={() => setShowPublishPromptDialog(false)}
        title={t('generate.publishPrompt')}
        message={t('generate.publishPromptConfirm')}
        isLoading={isPublishing}
      />
      <PublishConfirmationDialog
        isOpen={showPublishScenarioDialog}
        onConfirm={handleConfirmPublishScenario}
        onCancel={() => setShowPublishScenarioDialog(false)}
        title={t('generate.publishScenario')}
        message={t('generate.publishScenarioConfirm')}
        isLoading={isPublishing}
      />
    </div>
  );
}
