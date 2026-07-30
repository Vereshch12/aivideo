'use client';

import React from 'react';
import { Dialog } from '@/shared/ui/dialog';
import { Button } from '@/shared/ui/button';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface CostConfirmationDialogProps {
  isOpen: boolean;
  cost: number | null;
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function CostConfirmationDialog({
  isOpen,
  cost,
  isLoading = false,
  onConfirm,
  onCancel,
}: CostConfirmationDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog isOpen={isOpen} onClose={onCancel} title={t('generate.generationCost')}>
      <div className="space-y-4">
        <div className="text-center">
          <p className="text-[var(--text-secondary)] mb-2">
            {t('generate.estimatedCost')}
          </p>
          <div className="text-3xl font-bold text-[var(--foreground)] mb-1">
            {cost !== null ? `${cost.toFixed(3)} pts` : t('generate.calculating')}
          </div>
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            {cost !== null && cost === 0 
              ? t('generate.freeGeneration') 
              : cost !== null && cost > 0
              ? t('generate.pointsDeducted')
              : t('common.pleaseWait')
            }
          </p>
          {cost !== null && cost > 0 && (
            <p className="text-xs text-[var(--text-secondary)] opacity-70 italic">
              {t('generate.costWarning')}
            </p>
          )}
        </div>

        <div className="flex gap-3 pt-2">
          <Button
            onClick={onCancel}
            variant="secondary"
            className="flex-1"
            disabled={isLoading}
          >
            {t('common.cancel')}
          </Button>
          <Button
            onClick={onConfirm}
            className="flex-1 bg-gradient-to-l from-[#ff00cc] to-[#333399] text-white font-bold"
            disabled={isLoading || cost === null}
            isLoading={isLoading}
          >
            {t('generate.generate')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

