import React from 'react';
import { Dialog } from '@/shared/ui/dialog/dialog';
import { Button } from '@/shared/ui/button';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface PublishConfirmationDialogProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  title?: string;
  message?: string;
  isLoading?: boolean;
}

export function PublishConfirmationDialog({
  isOpen,
  onConfirm,
  onCancel,
  title,
  message,
  isLoading = false,
}: PublishConfirmationDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog isOpen={isOpen} onClose={onCancel} title={title || t('generate.publishPrompt')}>
      <div className="space-y-4">
        <p className="text-[var(--text-secondary)] text-center">
          {message || t('generate.publishPromptConfirm')}
        </p>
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
            className="flex-1"
            disabled={isLoading}
            isLoading={isLoading}
          >
            {t('generate.publish')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

