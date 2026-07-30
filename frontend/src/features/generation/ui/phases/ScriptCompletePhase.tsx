import { useState, useEffect } from 'react';
import { Button } from '@/shared/ui/button';
import { Dropdown } from '@/shared/ui/dropdown';
import { Collapsible } from '@/shared/ui/collapsible/Collapsible';
import { VIDEO_MODEL_OPTIONS, getDurationOptionsForModel, getAspectRatioOptionsForModel, getDefaultAspectRatioForModel, VIDEO_STYLE_OPTIONS, VIDEO_MOOD_OPTIONS } from '../../constants';
import { StoryboardFrame } from '../../types';
import { postService } from '@/entities/post';
import { CostConfirmationDialog } from '../components/CostConfirmationDialog';
import { PublishConfirmationDialog } from '../components/PublishConfirmationDialog';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface ScriptCompletePhaseProps {
  storyboard: StoryboardFrame[];
  videoModel: string;
  aspectRatio: string;
  videoStyle: string;
  videoMood: string;
  llmTemperature: number;
  isGenerating: boolean;
  prompt?: string;
  postId?: number | string | null;
  onStoryboardChange: (storyboard: StoryboardFrame[]) => void;
  onVideoModelChange: (value: string) => void;
  onAspectRatioChange: (value: string) => void;
  onVideoStyleChange: (value: string) => void;
  onVideoMoodChange: (value: string) => void;
  onLlmTemperatureChange: (value: number) => void;
  onCancel: () => void;
  onGenerate: () => void;
  onPostIdChange?: (postId: string) => void;
}

export function ScriptCompletePhase({
  storyboard,
  videoModel,
  aspectRatio,
  videoStyle,
  videoMood,
  llmTemperature,
  isGenerating,
  prompt,
  postId,
  onStoryboardChange,
  onVideoModelChange,
  onAspectRatioChange,
  onVideoStyleChange,
  onVideoMoodChange,
  onLlmTemperatureChange,
  onCancel,
  onGenerate,
  onPostIdChange,
}: ScriptCompletePhaseProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const [durationOptions, setDurationOptions] = useState(getDurationOptionsForModel(videoModel));
  const [aspectRatioOptions, setAspectRatioOptions] = useState(getAspectRatioOptionsForModel(videoModel));
  const [showCostDialog, setShowCostDialog] = useState(false);
  const [estimatedCost, setEstimatedCost] = useState<number | null>(null);
  const [isCalculatingCost, setIsCalculatingCost] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [showPublishDialog, setShowPublishDialog] = useState(false);

  useEffect(() => {
    const options = getDurationOptionsForModel(videoModel);
    const ratioOptions = getAspectRatioOptionsForModel(videoModel);
    setDurationOptions(options);
    setAspectRatioOptions(ratioOptions);
    // Reset durations to first available option when model changes
    if (storyboard.length > 0) {
      const defaultDuration = parseInt(options[0]?.value || '5');
      const newStoryboard = storyboard.map(frame => ({
        ...frame,
        duration: frame.duration && options.some(opt => parseInt(opt.value) === frame.duration) 
          ? frame.duration 
          : defaultDuration,
      }));
      // Only update if durations actually changed
      const hasChanged = newStoryboard.some((frame, idx) => frame.duration !== storyboard[idx]?.duration);
      if (hasChanged) {
        onStoryboardChange(newStoryboard);
      }
    }
    // Reset aspect ratio to first available option when model changes
    const defaultRatio = getDefaultAspectRatioForModel(videoModel);
    if (!ratioOptions.find(opt => opt.value === aspectRatio)) {
      onAspectRatioChange(defaultRatio);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoModel]);

  const handleGenerateClick = async () => {
    // Проверяем авторизацию перед генерацией
    const { isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated) {
      toast.error('Вы не в аккаунте. Пожалуйста, войдите или зарегистрируйтесь');
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return;
    }

    if (storyboard.length === 0) {
      return;
    }

    setIsCalculatingCost(true);
    try {
      const parameters = {
        sceneCount: storyboard.length,
        scenario: storyboard,
        aspectRatio: aspectRatio as '9:16' | '16:9' | '1:1',
        style: videoStyle as 'realistic' | 'animated' | '3d' | 'drawn' | 'minimalistic',
        mood: videoMood as 'happy' | 'serious' | 'dramatic' | 'calm' | 'energetic',
        temperature: llmTemperature,
      };

      const response = await postService.estimateGenerationCost(
        'local', // LLM already used for script
        videoModel,
        parameters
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

  const handleConfirmGenerate = () => {
    setShowCostDialog(false);
    onGenerate();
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

    if (storyboard.length === 0) {
      toast.error('No scenario to publish');
      return;
    }
    setShowPublishDialog(true);
  };

  const handleConfirmPublish = async () => {
    setShowPublishDialog(false);
    setIsPublishing(true);
    try {
      // Проверяем дубликаты перед публикацией
      const duplicateCheck = await postService.checkDuplicatePost('scenario', {
        scenario: storyboard,
        originalScenario: storyboard,
        prompt,
        originalPrompt: prompt || null,
      });

      if (duplicateCheck.isDuplicate) {
        toast.error(duplicateCheck.error || 'You have already published a similar scenario');
        setIsPublishing(false);
        return;
      }

      const response = await postService.publishScenario(storyboard, prompt);
      if (response.success) {
        toast.success('Scenario published successfully!');
        // Сохраняем postId для блокировки повторной публикации
        if (response.postId && onPostIdChange) {
          onPostIdChange(response.postId);
        }
      } else {
        toast.error(response.error || 'Failed to publish scenario');
      }
    } catch (error: any) {
      console.error('Error publishing scenario:', error);
      toast.error(error?.message || 'Failed to publish scenario');
    } finally {
      setIsPublishing(false);
    }
  };

  const updateSceneDuration = (index: number, duration: string) => {
    const newStoryboard = [...storyboard];
    newStoryboard[index] = { ...newStoryboard[index], duration: parseInt(duration) };
    onStoryboardChange(newStoryboard);
  };

  return (
    <div className="w-full py-4 md:py-8">
      <div className="w-full max-w-2xl mx-auto px-4">
        <div className="space-y-4 md:space-y-6 pb-8">
          {/* Video Model selection - always visible */}
          <div>
            <Dropdown
              options={VIDEO_MODEL_OPTIONS}
              value={videoModel}
              onChange={onVideoModelChange}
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
                onChange={onAspectRatioChange}
                label="Video Orientation"
                placeholder="Select video aspect ratio"
              />
              <Dropdown
                options={VIDEO_STYLE_OPTIONS}
                value={videoStyle}
                onChange={onVideoStyleChange}
                label="Video Style"
                placeholder="Select video style"
              />
              <Dropdown
                options={VIDEO_MOOD_OPTIONS}
                value={videoMood}
                onChange={onVideoMoodChange}
                label="Video Mood"
                placeholder="Select video mood"
              />
              <div>
                <label className="block text-sm font-semibold text-[var(--foreground)] mb-2">
                  Creativity (Temperature): {llmTemperature.toFixed(1)}
                </label>
                <input
                  type="range"
                  min="0.1"
                  max="1.5"
                  step="0.1"
                  value={llmTemperature}
                  onChange={(e) => onLlmTemperatureChange(parseFloat(e.target.value))}
                  className="w-full h-2 bg-[var(--border)] rounded-lg appearance-none cursor-pointer accent-[var(--primary-500)] transition-all duration-200"
                />
                <div className="flex justify-between text-xs text-[var(--text-secondary)] mt-1">
                  <span>Conservative (0.1)</span>
                  <span>Creative (1.5)</span>
                </div>
              </div>
            </div>
          </Collapsible>

          {/* Editable storyboard */}
          {storyboard.length > 0 && (
            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
              {storyboard.map((frame, index) => (
                <div 
                  key={index} 
                  className="space-y-3 p-4 bg-[var(--card-bg)] border border-[var(--border-color)] rounded-lg transition-all duration-200 hover:border-[var(--primary-500)]/50 hover:shadow-md"
                >
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-[var(--foreground)]">
                      Scene {frame.scene}:
                    </label>
                    <textarea
                      value={frame.description}
                      onChange={(e) => {
                        const newStoryboard = [...storyboard];
                        newStoryboard[index] = { ...newStoryboard[index], description: e.target.value };
                        onStoryboardChange(newStoryboard);
                      }}
                      className="w-full p-3 border border-[var(--border)] rounded-lg bg-[var(--background)] text-[var(--foreground)] resize-y min-h-[100px] text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--primary-500)] transition-all duration-200 focus:border-[var(--primary-500)]"
                      placeholder={`Scene ${frame.scene} description...`}
                    />
                  </div>
                  <div>
                    <Dropdown
                      options={durationOptions}
                      value={frame.duration?.toString() || durationOptions[0]?.value || '5'}
                      onChange={(value) => updateSceneDuration(index, value)}
                      label="Scene Duration"
                      placeholder="Select duration for this scene"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-col md:flex-row gap-2 md:gap-3 pt-4 pb-2">
            <Button
              onClick={onCancel}
              variant="secondary"
              className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium"
            >
              Cancel
            </Button>
            <Button
              onClick={handlePublishScenario}
              variant="secondary"
              className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={storyboard.length === 0 || isPublishing || isGenerating || (postId !== null && postId !== undefined)}
            >
              {postId !== null && postId !== undefined ? t('generate.postAlreadyPosted') : t('generate.publish')}
            </Button>
            <Button
              onClick={handleGenerateClick}
              className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={isGenerating || isCalculatingCost}
              isLoading={isCalculatingCost}
            >
              {isGenerating 
                ? 'Generating...' 
                : isCalculatingCost
                ? 'Calculating Cost...'
                : 'Generate Video'
              }
            </Button>
          </div>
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
        title="Publish Scenario"
        message="Are you sure you want to publish this scenario?"
        isLoading={isPublishing}
      />
    </div>
  );
}
