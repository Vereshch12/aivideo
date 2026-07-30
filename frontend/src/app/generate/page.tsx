'use client';

import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { GenerationForm } from '@/features/generation/ui/GenerationForm';
import { pollingService } from '@/features/generation/services/pollingService';
import { useGenerationStore } from '@/features/generation/model/useGenerationStore';
import { useEffect, useState } from 'react';
import { AiRunnerGame } from '@/features/generation/ui/AiRunnerGame';
import { usePullToRefresh } from '@/shared/hooks/usePullToRefresh';
import { useTheme } from '@/shared/hooks/useTheme';
import dynamic from 'next/dynamic';

// Dynamic imports to prevent caching
const ModeSelection = dynamic(() => import('@/features/generation/ui/modes/ModeSelection').then(mod => ({ default: mod.ModeSelection })), { ssr: false });
const StepByStepMode = dynamic(() => import('@/features/generation/ui/modes/StepByStepMode').then(mod => ({ default: mod.StepByStepMode })), { ssr: false });
const ScenarioOnlyMode = dynamic(() => import('@/features/generation/ui/modes/ScenarioOnlyMode').then(mod => ({ default: mod.ScenarioOnlyMode })), { ssr: false });
const VideoFromScenarioMode = dynamic(() => import('@/features/generation/ui/modes/VideoFromScenarioMode').then(mod => ({ default: mod.VideoFromScenarioMode })), { ssr: false });

export type GenerationMode = 'step-by-step' | 'scenario-only' | 'video-from-scenario';

export default function GeneratePage() {
  const { isAuthenticated, loading: authLoading } = useAuthStore();
  const router = useRouter();
  const { theme, mounted: themeMounted } = useTheme();
  const { isGenerating, phase, images, postId } = useGenerationStore();
  const [isGameOpen, setIsGameOpen] = useState(false);
  const [selectedMode, setSelectedMode] = useState<GenerationMode | null>(null);
  
  // Восстанавливаем выбранный режим из sessionStorage при монтировании
  useEffect(() => {
    const savedMode = sessionStorage.getItem('generationSelectedMode') as GenerationMode | null;
    if (savedMode && ['step-by-step', 'scenario-only', 'video-from-scenario'].includes(savedMode)) {
      setSelectedMode(savedMode);
    }
  }, []);
  
  // Сохраняем выбранный режим в sessionStorage
  useEffect(() => {
    if (selectedMode) {
      sessionStorage.setItem('generationSelectedMode', selectedMode);
    } else {
      sessionStorage.removeItem('generationSelectedMode');
    }
  }, [selectedMode]);
  
  // Разрешаем переключение если генерация завершена (есть результат) или не идет
  const canSwitchModes = !isGenerating || phase === 'images_complete' || images.length > 0 || postId !== null;
  
  // Автоматически переключаемся на режим генерации, если генерация идет
  // Но только если нет сохраненного режима и мы на странице выбора режима
  useEffect(() => {
    if (isGenerating && !canSwitchModes && selectedMode === null) {
      // Проверяем, есть ли сохраненный режим
      const savedMode = sessionStorage.getItem('generationSelectedMode') as GenerationMode | null;
      if (savedMode && ['step-by-step', 'scenario-only', 'video-from-scenario'].includes(savedMode)) {
        // Восстанавливаем сохраненный режим
        setSelectedMode(savedMode);
      } else {
        // Если генерация идет и мы на странице выбора режима, автоматически переключаемся на step-by-step
        setSelectedMode('step-by-step');
      }
    }
  }, [isGenerating, canSwitchModes, selectedMode]);
  
  // Блокируем переключение режимов только во время активной генерации
  const handleSelectMode = (mode: GenerationMode) => {
    if (!canSwitchModes) {
      return; // Не позволяем переключаться только во время активной генерации
    }
    setSelectedMode(mode);
  };
  
  const handleBack = () => {
    if (!canSwitchModes) {
      return; // Не позволяем возвращаться только во время активной генерации
    }
    setSelectedMode(null);
  };

  useEffect(() => {
    // Генерация доступна без авторизации до момента нажатия кнопки
    // Восстанавливаем polling если есть активная генерация (только для авторизованных)
    if (!authLoading && isAuthenticated) {
      pollingService.resumePollingIfNeeded();
    }
  }, [isAuthenticated, authLoading]);

  // Атрибут data-page теперь устанавливается в ClientLayout
  // Оставляем этот useEffect пустым для совместимости

  // Pull-to-refresh для мобильных устройств
  const { isRefreshing, pullDistance, pullProgress } = usePullToRefresh({
    onRefresh: async () => {
      // Перезагружаем страницу для обновления формы
      window.location.reload();
    },
    enabled: true,
    threshold: 80,
  });

  if (authLoading || !themeMounted) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <>
      <div 
        key={theme}
        className="fixed inset-x-0 top-0 h-[700px] z-0 transition-colors duration-300"
        style={{
          background: theme === 'light' 
            ? 'linear-gradient(rgb(255, 200, 240), rgb(245, 245, 245))'
            : 'linear-gradient(rgb(255, 8, 186), rgb(0, 0, 0))',
        }}
      />
      <div 
        className="relative z-10 w-full flex items-start justify-center pt-8 md:pt-12 pb-16"
        data-scrollable
      >
        {/* Pull-to-refresh индикатор */}
        {pullDistance > 0 && (
          <div 
            className="fixed top-0 left-0 right-0 z-50 flex items-center justify-center pointer-events-none"
            style={{
              transform: `translateY(${Math.min(pullDistance, 80)}px)`,
              opacity: Math.min(pullProgress, 1),
            }}
          >
            <div className={`backdrop-blur-sm rounded-full p-3 ${
              theme === 'light' ? 'bg-white/70' : 'bg-black/50'
            }`}>
              {isRefreshing ? (
                <div className={`animate-spin rounded-full h-6 w-6 border-b-2 ${
                  theme === 'light' ? 'border-gray-800' : 'border-white'
                }`}></div>
              ) : (
                <svg 
                  className={`w-6 h-6 ${
                    theme === 'light' ? 'text-gray-800' : 'text-white'
                  }`}
                  fill="none" 
                  stroke="currentColor" 
                  viewBox="0 0 24 24"
                  style={{
                    transform: `rotate(${pullProgress * 180}deg)`,
                    transition: 'transform 0.2s',
                  }}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 14l-7 7m0 0l-7-7m7 7V3"></path>
                </svg>
              )}
            </div>
          </div>
        )}
        {/* top-right game button */}
        <div 
          className="fixed top-3 right-4 md:top-6 md:right-6 z-20"
          style={{
            willChange: 'transform',
            transform: 'translateZ(0)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden'
          }}
        >
          <button
            type="button"
            onClick={() => setIsGameOpen(true)}
            className={`inline-flex items-center justify-center rounded-full p-2 transition-colors ${
              theme === 'light'
                ? 'bg-white/60 border border-gray-300 text-gray-800 hover:bg-white/80'
                : 'bg-black/40 border border-white/20 text-white hover:bg-black/70'
            }`}
            aria-label="Open Neural Runner game"
            style={{
              willChange: 'transform',
              transform: 'translateZ(0)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden'
            }}
          >
            {/* simple joystick icon */}
            <svg
              className="w-6 h-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{
                willChange: 'transform',
                transform: 'translateZ(0)',
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
                shapeRendering: 'geometricPrecision'
              }}
            >
              <rect x="4" y="10" width="16" height="8" rx="3" />
              <circle cx="9" cy="14" r="1.5" />
              <path d="M15 12h2m-1-1v2" />
              <path d="M12 10V6" />
              <circle cx="12" cy="5" r="1.5" />
            </svg>
          </button>
        </div>

        <div className="w-full max-w-4xl mx-auto px-4 pt-12 md:pt-0">
          <div className="relative min-h-[400px]">
            {selectedMode === null && (
              <div
                key="mode-selection"
                className="animate-fade-in"
              >
                <ModeSelection onSelectMode={handleSelectMode} isGenerating={isGenerating} canSwitchModes={canSwitchModes} />
              </div>
            )}
            {selectedMode === 'step-by-step' && (
              <div
                key="step-by-step"
                className="animate-fade-in"
              >
                <StepByStepMode onBack={handleBack} />
              </div>
            )}
            {selectedMode === 'scenario-only' && (
              <div
                key="scenario-only"
                className="animate-fade-in"
              >
                <ScenarioOnlyMode onBack={handleBack} />
              </div>
            )}
            {selectedMode === 'video-from-scenario' && (
              <div
                key="video-from-scenario"
                className="animate-fade-in"
              >
                <VideoFromScenarioMode onBack={handleBack} />
              </div>
            )}
          </div>
        </div>
      </div>

      {isGameOpen && <AiRunnerGame onClose={() => setIsGameOpen(false)} />}
    </>
  );
}
