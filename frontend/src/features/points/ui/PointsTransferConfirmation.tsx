import React, { useCallback } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { formatBalance } from '@/shared/utils/formatBalance';

interface PointsTransferConfirmationProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  recipientUsername: string;
  amount: number;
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

export function PointsTransferConfirmation({
  isOpen,
  onClose,
  onConfirm,
  recipientUsername,
  amount,
  isLoading = false,
}: PointsTransferConfirmationProps) {
  const { t } = useTranslation();

  const handleConfirm = useCallback(() => {
    onConfirm();
  }, [onConfirm]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl overflow-hidden p-6 outline-none"
        style={glassPanelStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white">
            {t('points.confirmTransfer')}
          </h2>
          <button
            onClick={onClose}
            disabled={isLoading}
            className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
            aria-label="Close"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="relative w-full overflow-hidden rounded-xl border border-white/10 p-4 mb-4 bg-white/5">
          <div className="flex flex-col items-center justify-center space-y-4">
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center text-xl font-bold text-white"
              style={{
                background: 'linear-gradient(135deg, rgba(103, 0, 230, 0.8) 0%, rgba(139, 92, 246, 0.8) 100%)',
                boxShadow: '0 0 20px rgba(103, 0, 230, 0.4)',
              }}
            >
              💎
            </div>
            <div className="text-center space-y-2">
              <p className="text-xs text-white/70">{t('points.transferTo', { username: recipientUsername })}</p>
              <p className="text-base font-bold text-white">@{recipientUsername}</p>
              <div className="pt-2">
                <p className="text-2xl font-bold text-white">
                  {formatBalance(amount, 2)}
                </p>
                <p className="text-xs text-white/70 mt-1">points</p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onClose}
            disabled={isLoading}
            className="flex-1 px-3 py-2.5 text-sm font-medium rounded-xl text-white/90 border border-white/20 hover:bg-white/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            style={glassButtonStyle}
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleConfirm}
            disabled={isLoading}
            className="flex-1 px-3 py-2.5 text-sm font-semibold rounded-xl text-white bg-primary-600 hover:bg-primary-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            style={{ boxShadow: '0 0 20px rgba(103, 0, 230, 0.3)' }}
          >
            {isLoading ? (
              <>
                <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span className="text-xs">{t('points.transferring')}</span>
              </>
            ) : (
              t('common.confirm')
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
