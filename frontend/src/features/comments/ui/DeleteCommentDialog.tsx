'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { XMarkIcon } from '@heroicons/react/24/outline';

interface DeleteCommentDialogProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DeleteCommentDialog({
  isOpen,
  onConfirm,
  onCancel,
}: DeleteCommentDialogProps) {
  const { t } = useTranslation();

  // Блокируем скролл страницы когда модальное окно открыто
  useEffect(() => {
    if (isOpen) {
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
  }, [isOpen]);

  const dialogContent = (
    <div 
      className={`fixed z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm transition-all duration-200 ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      style={{ 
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
        // Закрываем при клике вне модалки
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
      onTouchStart={(e) => {
        // Блокируем распространение события, но не вызываем preventDefault на passive listener
        e.stopPropagation();
      }}
      onTouchMove={(e) => {
        // Блокируем распространение события
        e.stopPropagation();
      }}
      onTouchEnd={(e) => {
        // При touchend на фоне закрываем диалог
        if (e.target === e.currentTarget) {
          onCancel();
        }
        e.stopPropagation();
      }}
      onWheel={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div 
        className={`relative w-full max-w-md mx-4 rounded-2xl p-8 outline-none overflow-hidden transition-all duration-200 ${isOpen ? 'scale-100 opacity-100' : 'scale-95 opacity-0'}`}
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.013)',
          border: '1px solid rgba(103, 0, 230, 0.2)',
          backdropFilter: 'blur(20px) saturate(180%)',
          WebkitBackdropFilter: 'blur(20px) saturate(180%)',
          boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 30px rgba(103, 0, 230, 0.15), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
        }}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
      >
        {/* Фиолетовый оттенок в фоне (liquid glass эффект) */}
        <div 
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'radial-gradient(circle at 50% 20%, rgba(103, 0, 230, 0.4) 0%, rgba(103, 0, 230, 0.1) 40%, transparent 70%)',
          }}
        />
        {/* Liquid glass эффект - верхний слой с наложением */}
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

        {/* Кнопка закрытия (крестик) */}
        <button
          onClick={onCancel}
          className="absolute top-4 right-4 z-20 p-2 hover:bg-white/10 rounded-full transition-colors"
          style={{ touchAction: 'auto' }}
        >
          <XMarkIcon className="w-6 h-6 text-white" />
        </button>

        {/* Заголовок */}
        <h2 className="text-2xl md:text-3xl font-bold text-center text-white mb-6 relative z-10 mt-4">
          {t('comments.deleteConfirmTitle')}
        </h2>

        {/* Описание */}
        <p className="text-white/70 text-center mb-8 text-sm md:text-base leading-relaxed relative z-10">
          {t('comments.deleteConfirmDescription')}
        </p>

        {/* Кнопка подтверждения (Да) */}
        <div className="flex justify-center relative z-10">
          <button
            onClick={onConfirm}
            className="min-w-[120px] text-white font-semibold py-3 px-6 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-95"
            style={{
              backgroundColor: 'transparent',
              border: '1px solid rgba(220, 38, 38, 0.6)',
              backdropFilter: 'blur(2px)',
              WebkitBackdropFilter: 'blur(2px)',
              boxShadow: '0 2px 8px rgba(220, 38, 38, 0.3), inset 0 1px 2px rgba(220, 38, 38, 0.1)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'rgba(220, 38, 38, 0.8)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(220, 38, 38, 0.4), inset 0 1px 2px rgba(220, 38, 38, 0.15)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'rgba(220, 38, 38, 0.6)';
              e.currentTarget.style.boxShadow = '0 2px 8px rgba(220, 38, 38, 0.3), inset 0 1px 2px rgba(220, 38, 38, 0.1)';
            }}
          >
            {t('common.yes')}
          </button>
        </div>
      </div>
    </div>
  );

  // Используем портал для рендеринга диалога в document.body
  if (typeof window !== 'undefined') {
    return createPortal(dialogContent, document.body);
  }

  return dialogContent;
}
