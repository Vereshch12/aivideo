'use client';

import React from 'react';
import { GenerationForm } from '../GenerationForm';
import { useGenerationStore } from '../../model/useGenerationStore';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface StepByStepModeProps {
  onBack: () => void;
}

export function StepByStepMode({ onBack }: StepByStepModeProps) {
  const { t } = useTranslation();
  const { isGenerating, phase, images, postId } = useGenerationStore();
  const canSwitchModes = !isGenerating || phase === 'images_complete' || images.length > 0 || postId !== null;
  
  return (
    <div className="w-full">
      {canSwitchModes && (
        <div className="mb-6 flex items-center justify-between px-4">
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
            {t('generate.mode')}: <span className="font-semibold text-[var(--foreground)]">{t('generate.stepByStepTitle')}</span>
          </div>
        </div>
      )}
      <GenerationForm mode="step-by-step" />
    </div>
  );
}
