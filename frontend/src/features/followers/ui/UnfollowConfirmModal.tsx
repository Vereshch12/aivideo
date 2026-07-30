'use client';

import React from 'react';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { XMarkIcon } from '@heroicons/react/24/outline';

interface UnfollowConfirmModalProps {
  isOpen: boolean;
  username: string;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
}

const glassPanelStyle = {
  backgroundColor: 'rgba(0, 0, 0, 0.4)',
  border: '1px solid rgba(103, 0, 230, 0.25)',
  backdropFilter: 'blur(20px) saturate(180%)',
  WebkitBackdropFilter: 'blur(20px) saturate(180%)',
  boxShadow: '0 4px 30px rgba(0, 0, 0, 0.15), 0 0 20px rgba(103, 0, 230, 0.12), inset 0 0 0 1px rgba(255, 255, 255, 0.08)',
};

const glassButtonStyle = {
  backgroundColor: 'transparent',
  border: '1px solid rgba(255, 255, 255, 0.2)',
  backdropFilter: 'blur(4px)',
  WebkitBackdropFilter: 'blur(4px)',
};

export function UnfollowConfirmModal({
  isOpen,
  username,
  onConfirm,
  onCancel,
  isLoading = false,
}: UnfollowConfirmModalProps) {
  const { t } = useTranslation();

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="relative w-full max-w-sm rounded-2xl overflow-hidden p-6 outline-none"
        style={glassPanelStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white">
            {t('profile.unfollowConfirm', { username: `@${username}` })}
          </h2>
          <button
            onClick={onCancel}
            disabled={isLoading}
            className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
            aria-label={t('common.close')}
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-white/80 mb-6">
          {t('profile.unfollowMessage')}
        </p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            disabled={isLoading}
            className="flex-1 px-3 py-2.5 text-sm font-medium rounded-xl text-white/90 border border-white/20 hover:bg-white/10 transition-colors disabled:opacity-50"
            style={glassButtonStyle}
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={onConfirm}
            disabled={isLoading}
            className="flex-1 px-3 py-2.5 text-sm font-semibold rounded-xl text-white bg-red-600/90 hover:bg-red-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span className="text-xs">{t('profile.unfollow')}...</span>
              </>
            ) : (
              t('profile.unfollow')
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
