'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { XMarkIcon } from '@heroicons/react/24/outline';

interface DealModalsProps {
  showReviewModal: boolean;
  showConfirmModal: boolean;
  reviewRating: 'positive' | 'negative' | null;
  reviewComment: string;
  confirmMessage: string;
  confirmTitle?: string;
  editingReviewId: string | null;
  isImportantAction?: boolean; // Для важных событий (ready for deal, money transferred) - зеленая кнопка
  onCloseReviewModal: () => void;
  onCloseConfirmModal: () => void;
  onReviewCommentChange: (value: string) => void;
  onSubmitReview: () => void;
  onConfirmAction: () => void;
}

const MATTE_PANEL_STYLE = {
  backgroundColor: 'rgba(0, 0, 0, 0.08)',
  border: '1px solid rgba(103, 0, 230, 0.2)',
  backdropFilter: 'blur(30px) saturate(180%)',
  WebkitBackdropFilter: 'blur(30px) saturate(180%)',
  boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 15px rgba(103, 0, 230, 0.08), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
};

const glassButtonHandlers = {
  onMouseDown: (e: React.MouseEvent) => {
    (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)';
  },
  onMouseUp: (e: React.MouseEvent) => {
    const el = e.currentTarget as HTMLElement;
    setTimeout(() => { el.style.boxShadow = 'none'; }, 1000);
  },
  onTouchStart: (e: React.TouchEvent) => {
    (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)';
  },
  onTouchEnd: (e: React.TouchEvent) => {
    const el = e.currentTarget as HTMLElement;
    setTimeout(() => { el.style.boxShadow = 'none'; }, 1000);
  },
};

export function DealModals({
  showReviewModal,
  showConfirmModal,
  reviewRating,
  reviewComment,
  confirmMessage,
  confirmTitle,
  editingReviewId,
  isImportantAction = false,
  onCloseReviewModal,
  onCloseConfirmModal,
  onReviewCommentChange,
  onSubmitReview,
  onConfirmAction,
}: DealModalsProps) {
  const { t } = useTranslation();

  // Блокируем скролл страницы когда модальное окно открыто
  useEffect(() => {
    if (showConfirmModal || showReviewModal) {
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = 'hidden';
      document.body.style.paddingRight = `${scrollbarWidth}px`;
      document.documentElement.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
      document.documentElement.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
      document.documentElement.style.overflow = '';
    };
  }, [showConfirmModal, showReviewModal]);

  const reviewModalContent = showReviewModal && (
    <div 
          className="fixed z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm animate-in fade-in duration-200"
          style={{ 
            top: 0, 
            left: 0, 
            right: 0, 
            bottom: 0,
            touchAction: 'none',
          }}
          onClick={onCloseReviewModal}
        >
          <div 
            className="relative w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto rounded-2xl p-8 outline-none animate-in zoom-in-95 duration-200"
            style={MATTE_PANEL_STYLE}
            onClick={(e) => e.stopPropagation()}
          >
            <div 
              className="absolute inset-0 pointer-events-none rounded-2xl"
              style={{
                background: 'radial-gradient(circle at 50% 20%, rgba(103, 0, 230, 0.15) 0%, rgba(103, 0, 230, 0.04) 40%, transparent 70%)',
              }}
            />
            <div 
              className="absolute inset-0 pointer-events-none rounded-2xl"
              style={{
                background: 'rgba(255, 255, 255, 0.06)',
                mixBlendMode: 'overlay',
              }}
            />
            
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold text-white">
                  {editingReviewId ? (t('profile.reviews.editReview') || 'Edit Review') : t('points.leaveReview')}
                </h3>
                <button
                  onClick={onCloseReviewModal}
                  className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2 text-white/90">
                    {t('points.comment')} ({t('points.optional')})
                  </label>
                  <textarea
                    value={reviewComment}
                    onChange={(e) => onReviewCommentChange(e.target.value)}
                    placeholder={t('points.reviewPlaceholder') || 'Оставьте комментарий (необязательно)'}
                    className="w-full px-4 py-2.5 rounded-xl text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-primary-500/50 resize-none border border-white/20"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.1)',
                    }}
                    rows={4}
                  />
                </div>
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onCloseReviewModal}
                    className="flex-1 py-2.5 rounded-xl text-sm font-medium text-white/90 border border-white/25 hover:bg-white/10 transition-colors"
                    {...glassButtonHandlers}
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={onSubmitReview}
                    disabled={!reviewRating}
                    className="flex-1 py-2.5 rounded-xl text-sm font-medium text-white border border-primary-400/50 bg-primary-500/30 hover:bg-primary-500/40 disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500/50"
                    {...glassButtonHandlers}
                  >
                    {t('common.send') || 'Отправить'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );

  const confirmModalContent = showConfirmModal && (
        <div 
          className={`fixed z-[9999] flex items-center justify-center backdrop-blur-sm transition-all duration-200 ${showConfirmModal ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
          style={{ 
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            top: 0, 
            left: 0, 
            right: 0, 
            bottom: 0,
            margin: 0,
            padding: 0,
            touchAction: 'none',
            overscrollBehavior: 'none',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onCloseConfirmModal();
            }
          }}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => {
            if (e.target === e.currentTarget) {
              onCloseConfirmModal();
            }
            e.stopPropagation();
          }}
          onWheel={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <div 
            className={`relative w-full max-w-md mx-4 rounded-2xl p-8 outline-none overflow-hidden transition-all duration-200 ${showConfirmModal ? 'scale-100 opacity-100' : 'scale-95 opacity-0'}`}
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.08)',
              border: '1px solid rgba(103, 0, 230, 0.2)',
              backdropFilter: 'blur(30px) saturate(180%)',
              WebkitBackdropFilter: 'blur(30px) saturate(180%)',
              boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 30px rgba(103, 0, 230, 0.15), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
            }}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            {/* Фиолетовый оттенок в фоне */}
            <div 
              className="absolute inset-0 pointer-events-none"
              style={{
                background: 'radial-gradient(circle at 50% 20%, rgba(103, 0, 230, 0.4) 0%, rgba(103, 0, 230, 0.1) 40%, transparent 70%)',
              }}
            />
            {/* Liquid glass эффект */}
            <div 
              className="absolute inset-0 pointer-events-none"
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                mixBlendMode: 'overlay',
              }}
            />
            {/* Фиолетовое отражение/блик в верхней части */}
            <div 
              className="absolute top-0 left-0 right-0 h-40 pointer-events-none"
              style={{
                background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.3) 0%, rgba(103, 0, 230, 0.1) 50%, transparent 100%)',
                mixBlendMode: 'screen',
              }}
            />

            {/* Кнопка закрытия */}
            <button
              onClick={onCloseConfirmModal}
              className="absolute top-4 right-4 z-20 p-2 hover:bg-white/10 rounded-full transition-colors"
              style={{ touchAction: 'auto' }}
            >
              <XMarkIcon className="w-6 h-6 text-[var(--foreground)]" />
            </button>

            {/* Заголовок */}
            <h2 className="text-2xl md:text-3xl font-bold text-center text-[var(--foreground)] mb-6 relative z-10 mt-4">
              {confirmTitle || t('common.confirm') || 'Confirm Action'}
            </h2>

            {/* Описание */}
            <p className="text-[var(--text-secondary)] text-center mb-8 text-sm md:text-base leading-relaxed relative z-10">
              {confirmMessage}
            </p>

            {/* Кнопка подтверждения */}
            <div className="flex justify-center relative z-10">
              <button
                onClick={onConfirmAction}
                className="min-w-[120px] text-[var(--foreground)] font-semibold py-3 px-6 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-95"
                style={
                  isImportantAction
                    ? {
                        backgroundColor: 'transparent',
                        border: '1px solid rgba(34, 197, 94, 0.6)',
                        backdropFilter: 'blur(2px)',
                        WebkitBackdropFilter: 'blur(2px)',
                        boxShadow: '0 2px 8px rgba(34, 197, 94, 0.3), inset 0 1px 2px rgba(34, 197, 94, 0.1)',
                      }
                    : {
                        backgroundColor: 'transparent',
                        border: '1px solid rgba(220, 38, 38, 0.6)',
                        backdropFilter: 'blur(2px)',
                        WebkitBackdropFilter: 'blur(2px)',
                        boxShadow: '0 2px 8px rgba(220, 38, 38, 0.3), inset 0 1px 2px rgba(220, 38, 38, 0.1)',
                      }
                }
                onMouseEnter={(e) => {
                  if (isImportantAction) {
                    e.currentTarget.style.borderColor = 'rgba(34, 197, 94, 0.8)';
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(34, 197, 94, 0.4), inset 0 1px 2px rgba(34, 197, 94, 0.15)';
                  } else {
                    e.currentTarget.style.borderColor = 'rgba(220, 38, 38, 0.8)';
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(220, 38, 38, 0.4), inset 0 1px 2px rgba(220, 38, 38, 0.15)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (isImportantAction) {
                    e.currentTarget.style.borderColor = 'rgba(34, 197, 94, 0.6)';
                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(34, 197, 94, 0.3), inset 0 1px 2px rgba(34, 197, 94, 0.1)';
                  } else {
                    e.currentTarget.style.borderColor = 'rgba(220, 38, 38, 0.6)';
                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(220, 38, 38, 0.3), inset 0 1px 2px rgba(220, 38, 38, 0.1)';
                  }
                }}
              >
                {t('common.yes') || 'Yes'}
              </button>
            </div>
          </div>
        </div>
      );

  // Используем портал для рендеринга диалогов в document.body
  if (typeof window !== 'undefined') {
    return (
      <>
        {reviewModalContent && createPortal(reviewModalContent, document.body)}
        {confirmModalContent && createPortal(confirmModalContent, document.body)}
      </>
    );
  }

  return (
    <>
      {reviewModalContent}
      {confirmModalContent}
    </>
  );
}
