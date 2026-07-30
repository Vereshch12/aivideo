'use client';

import React from 'react';
import { useTranslation } from '@/shared/hooks/useTranslation';

export type GenerationMode = 'step-by-step' | 'scenario-only' | 'video-from-scenario';

interface ModeSelectionProps {
  onSelectMode: (mode: GenerationMode) => void;
  isGenerating?: boolean;
  canSwitchModes?: boolean;
}

export function ModeSelection({ onSelectMode, isGenerating = false, canSwitchModes = true }: ModeSelectionProps) {
  const { t } = useTranslation();
  const modes: Array<{
    id: GenerationMode;
    title: string;
    description: string;
    icon: string;
  }> = [
    {
      id: 'step-by-step',
      title: t('generate.stepByStepTitle'),
      description: t('generate.stepByStepDescription'),
      icon: '🎬',
    },
    {
      id: 'scenario-only',
      title: t('generate.scenarioOnlyTitle'),
      description: t('generate.scenarioOnlyDescription'),
      icon: '📝',
    },
    {
      id: 'video-from-scenario',
      title: t('generate.videoFromScenarioTitle'),
      description: t('generate.videoFromScenarioDescription'),
      icon: '🎥',
    },
  ];

  return (
    <div className="w-full flex items-center justify-center py-4 md:py-8">
      <div className="w-full max-w-5xl mx-auto px-4">
        <div className="space-y-4 md:space-y-8">
          <div className="text-center space-y-1 md:space-y-2">
            <h1 className="text-2xl md:text-4xl lg:text-5xl font-bold text-[var(--foreground)]">
              {t('generate.chooseMode')}
            </h1>
            <p className="text-sm md:text-lg text-[var(--text-secondary)]">
              {t('generate.selectModeDescription')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4 lg:gap-6">
            {modes.map((mode) => {
              const isStepByStep = mode.id === 'step-by-step';
              return (
                <button
                  key={mode.id}
                  onClick={() => canSwitchModes && onSelectMode(mode.id)}
                  disabled={!canSwitchModes}
                  className={`group relative p-4 md:p-6 bg-[var(--card-bg)] border border-[var(--border-color)] rounded-xl md:rounded-2xl transition-all duration-300 text-left ${
                    !canSwitchModes 
                      ? 'opacity-50 cursor-not-allowed' 
                      : 'hover:border-primary-500/50 hover:shadow-md'
                  }`}
                >
                  {isStepByStep && (
                    <div className="absolute top-2 right-2 px-2 py-0.5 bg-primary-500 text-white text-xs font-semibold rounded-full">
                      {t('generate.recommended')}
                    </div>
                  )}
                  <div className="space-y-2 md:space-y-4">
                    <div className="text-3xl md:text-4xl lg:text-5xl mb-1 md:mb-2">{mode.icon}</div>
                    <h3 className="text-base md:text-lg lg:text-xl font-semibold text-[var(--foreground)] group-hover:text-primary-500 transition-colors">
                      {mode.title}
                    </h3>
                    <p className="text-xs md:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {mode.description}
                    </p>
                    <div className="pt-1 md:pt-2">
                      <span className="text-primary-500 font-medium text-xs md:text-sm group-hover:underline">
                        {t('generate.selectMode')} →
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-4 md:mt-8 p-3 md:p-4 bg-primary-500/10 border border-primary-500/20 rounded-lg">
            <p className="text-xs md:text-sm text-[var(--text-secondary)] text-center">
              💡 <strong>{t('generate.tip')}:</strong> {t('generate.tipText')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
