import { useState } from 'react';
import { Button } from '@/shared/ui/button';
import { ModelSelector } from '../components/ModelSelector';
import { Dropdown } from '@/shared/ui/dropdown';
import { LLM_MODEL_OPTIONS } from '../../constants';
import { postService } from '@/entities/post';
import { CostConfirmationDialog } from '../components/CostConfirmationDialog';
import { PublishConfirmationDialog } from '../components/PublishConfirmationDialog';
import { useTranslation } from '@/shared/hooks/useTranslation';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';

interface InitialPhaseProps {
  prompt: string;
  error: string;
  llmModel: string;
  sceneCount?: string;
  isGenerating: boolean;
  postId?: number | string | null;
  onPromptChange: (value: string) => void;
  onLlmModelChange: (value: string) => void;
  onSceneCountChange?: (value: string) => void;
  onSubmit: (e?: React.FormEvent) => void;
  onPostIdChange?: (postId: string) => void;
}

const SCENE_COUNT_OPTIONS = Array.from({ length: 10 }, (_, i) => ({
  value: String(i + 1),
  label: `${i + 1} scene${i !== 0 ? 's' : ''}`,
}));

export function InitialPhase({
  prompt,
  error,
  llmModel,
  sceneCount = '4',
  isGenerating,
  postId,
  onPromptChange,
  onLlmModelChange,
  onSceneCountChange,
  onSubmit,
  onPostIdChange,
}: InitialPhaseProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const [showCostDialog, setShowCostDialog] = useState(false);
  const [estimatedCost, setEstimatedCost] = useState<number | null>(null);
  const [isCalculatingCost, setIsCalculatingCost] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [showPublishDialog, setShowPublishDialog] = useState(false);

  const handleSubmitClick = async (e: React.FormEvent) => {
    e.preventDefault();
    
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
      return;
    }

    setIsCalculatingCost(true);
    try {
      const parameters = {
        sceneCount: parseInt(sceneCount || '4'),
      };

      const response = await postService.estimateGenerationCost(
        llmModel,
        undefined, // No video model at this stage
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

  const handleConfirmGenerate = (e?: React.FormEvent) => {
    setShowCostDialog(false);
    if (e) {
      e.preventDefault();
    }
    onSubmit();
  };

  const handlePublishPrompt = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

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
    setShowPublishDialog(true);
  };

  const handleConfirmPublish = async () => {
    setShowPublishDialog(false);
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

      const response = await postService.publishPrompt(prompt.trim());
      if (response.success) {
        toast.success(t('generate.promptPublished'));
        // Сохраняем postId для блокировки повторной публикации
        if (response.postId && onPostIdChange) {
          onPostIdChange(response.postId);
        }
      } else {
        toast.error(response.error || t('generate.failedToPublish'));
      }
    } catch (error: any) {
      console.error('Error publishing prompt:', error);
      toast.error(error?.message || t('generate.failedToPublish'));
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="w-full py-8">
      <div className="w-full max-w-2xl mx-auto px-4">
        <div className="space-y-6">
          {/* Model selection */}
          <ModelSelector
            options={LLM_MODEL_OPTIONS}
            value={llmModel}
            onChange={onLlmModelChange}
            label={t('generate.scriptModel')}
            placeholder={t('generate.selectScriptModel')}
          />

          {onSceneCountChange && (
            <div>
              <Dropdown
                options={SCENE_COUNT_OPTIONS}
                value={sceneCount}
                onChange={onSceneCountChange}
                label={t('generate.numberOfScenes')}
                placeholder={t('generate.selectNumberOfScenes')}
              />
            </div>
          )}

          <form onSubmit={handleSubmitClick} className="space-y-4">
            <h1 className="text-2xl md:text-4xl text-center text-[var(--foreground)] font-medium px-2">
              {t('generate.newEraContent')}
            </h1>
            <textarea
              id="prompt"
              value={prompt}
              onChange={(e) => onPromptChange(e.target.value)}
              placeholder={t('generate.promptPlaceholder')}
              className="w-full bg-[var(--card-bg)] text-[var(--foreground)] border border-[var(--border-color)] p-4 rounded-lg min-h-[170px] resize-y"
              maxLength={500}
            />
            {error && (
              <p className="mt-2 text-sm text-red-500 text-center">{error}</p>
            )}

            <div className="flex gap-2 md:gap-3">
              <Button
                type="submit"
                className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium rounded-lg"
                disabled={!prompt.trim() || isGenerating || isCalculatingCost}
                isLoading={isCalculatingCost}
              >
                {isGenerating 
                  ? t('generate.generating') 
                  : isCalculatingCost
                  ? t('generate.calculatingCost')
                  : t('generate.generate')
                }
              </Button>
              <Button
                type="button"
                onClick={handlePublishPrompt}
                variant="secondary"
                className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium rounded-lg"
                disabled={!prompt.trim() || isPublishing || isGenerating || (postId !== null && postId !== undefined)}
                isLoading={isPublishing}
              >
                {postId !== null && postId !== undefined ? t('generate.postAlreadyPosted') : isPublishing ? t('generate.publishing') : t('generate.publish')}
              </Button>
            </div>
          </form>

          <p className="text-center text-[var(--foreground)] mt-4 text-sm md:text-base font-normal px-2">
            {t('generate.earnPoints')}
          </p>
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
        isOpen={showPublishDialog}
        onConfirm={handleConfirmPublish}
        onCancel={() => setShowPublishDialog(false)}
        title={t('generate.publishPrompt')}
        message={t('generate.publishPromptConfirm')}
        isLoading={isPublishing}
      />
    </div>
  );
}
