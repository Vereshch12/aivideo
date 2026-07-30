'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { Dialog } from '@/shared/ui/dialog';
import { Button } from '@/shared/ui/button';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface DeletePostDialogProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export function DeletePostDialog({
  isOpen,
  onConfirm,
  onCancel,
  isLoading = false,
}: DeletePostDialogProps) {
  const { t } = useTranslation();

  if (!isOpen) return null;

  const dialogContent = (
    <Dialog isOpen={isOpen} onClose={onCancel} title={t('posts.deletePost')}>
      <div className="space-y-4">
        <p className="text-[var(--text-secondary)]">
          {t('posts.deletePostConfirm')}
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
            className="flex-1 bg-red-600 hover:bg-red-700 text-white"
            disabled={isLoading}
            isLoading={isLoading}
          >
            {t('common.delete')}
          </Button>
        </div>
      </div>
    </Dialog>
  );

  // Используем портал для рендеринга диалога в document.body,
  // чтобы он всегда был в видимой области экрана
  if (typeof window !== 'undefined') {
    return createPortal(dialogContent, document.body);
  }

  return dialogContent;
}

