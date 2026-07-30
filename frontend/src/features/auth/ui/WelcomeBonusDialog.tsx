'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { formatBalance } from '@/shared/utils/formatBalance';

interface WelcomeBonusDialogProps {
  isOpen: boolean;
  onClose: () => void;
  bonusAmount: number;
  isReferral?: boolean;
  referrerUsername?: string | null;
}

export function WelcomeBonusDialog({
  isOpen,
  onClose,
  bonusAmount,
  isReferral = false,
  referrerUsername = null,
}: WelcomeBonusDialogProps) {
  const { t } = useTranslation();

  // Блокируем скролл страницы когда модальное окно открыто
  useEffect(() => {
    if (isOpen) {
      // Сохраняем текущую ширину скроллбара
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      // Блокируем скролл и компенсируем ширину скроллбара чтобы контент не сдвигался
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

  if (!isOpen) return null;

  const formattedAmount = formatBalance(bonusAmount, 2);
  const referrerName = referrerUsername ? `@${referrerUsername}` : 'your referrer';

  const dialogContent = (
    <div 
      className="fixed z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm"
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
        // Не закрываем при клике вне модалки - пользователь должен нажать OK
        e.stopPropagation();
      }}
      onTouchStart={(e) => {
        // Блокируем все touch события для предотвращения листания видео
        e.preventDefault();
        e.stopPropagation();
      }}
      onTouchMove={(e) => {
        // Блокируем все touch события для предотвращения листания видео
        e.preventDefault();
        e.stopPropagation();
      }}
      onTouchEnd={(e) => {
        // Блокируем все touch события для предотвращения листания видео
        e.preventDefault();
        e.stopPropagation();
      }}
      onWheel={(e) => {
        // Блокируем прокрутку колесиком мыши
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div 
        className="relative w-full max-w-md mx-4 rounded-2xl p-8 outline-none overflow-hidden"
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
        {/* Фиолетовый оттенок в фоне (liquid glass эффект) - более видимый */}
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
        {/* Фиолетовое отражение/блик в верхней части - более видимое */}
        <div 
          className="absolute top-0 left-0 right-0 h-40 pointer-events-none"
          style={{
            background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.3) 0%, rgba(103, 0, 230, 0.1) 50%, transparent 100%)',
            mixBlendMode: 'screen',
          }}
        />
        {/* Иконка поздравления */}
        <div className="flex justify-center mb-6 relative z-10">
          <div className="relative">
            <div className="w-24 h-24 rounded-full bg-gradient-to-br from-yellow-400 via-yellow-500 to-yellow-600 flex items-center justify-center shadow-2xl animate-pulse">
              <svg 
                className="w-14 h-14 text-white drop-shadow-lg" 
                fill="currentColor" 
                viewBox="0 0 24 24"
              >
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.31-8.86c-1.77-.45-2.34-.94-2.34-1.67 0-.84.79-1.43 2.1-1.43 1.38 0 1.9.66 1.94 1.64h1.71c-.05-1.34-.87-2.57-2.49-2.97V5H10.9v1.69c-1.51.32-2.72 1.3-2.72 2.81 0 1.79 1.49 2.69 3.66 3.21 1.95.46 2.34 1.15 2.34 1.87 0 .53-.39 1.39-2.1 1.39-1.6 0-2.23-.72-2.32-1.64H8.04c.1 1.7 1.36 2.66 2.86 2.97V19h2.34v-1.67c1.52-.29 2.72-1.16 2.73-2.77-.01-2.2-1.9-2.96-3.66-3.42z"/>
              </svg>
            </div>
            {/* Блестящие частицы вокруг монеты */}
            <div className="absolute -top-2 -right-2 w-4 h-4 bg-yellow-300 rounded-full opacity-80 animate-ping" style={{ animationDelay: '0s', animationDuration: '2s' }} />
            <div className="absolute -bottom-2 -left-2 w-3 h-3 bg-yellow-400 rounded-full opacity-70 animate-ping" style={{ animationDelay: '0.7s', animationDuration: '2s' }} />
            <div className="absolute top-1/2 -left-4 w-2 h-2 bg-yellow-500 rounded-full opacity-60 animate-ping" style={{ animationDelay: '1.4s', animationDuration: '2s' }} />
            <div className="absolute top-1/2 -right-4 w-2.5 h-2.5 bg-yellow-300 rounded-full opacity-75 animate-ping" style={{ animationDelay: '0.3s', animationDuration: '2s' }} />
          </div>
        </div>

        {/* Заголовок */}
        <h2 className="text-2xl md:text-3xl font-bold text-center text-white mb-6 relative z-10">
          {isReferral 
            ? t('auth.congratulationsReferral', { amount: formattedAmount, referrer: referrerName }).replace(/🎉\s*/, '')
            : t('auth.welcomeBonus', { amount: formattedAmount }).replace(/🎉\s*/, '')
          }
        </h2>

        {/* Блок с суммой бонуса */}
        <div className="text-center mb-6 relative z-10">
          <div className="inline-flex flex-col items-center gap-2 px-6 py-4 rounded-2xl shadow-lg"
            style={{
              backgroundColor: 'rgba(250, 204, 21, 0.1)',
              border: '1px solid rgba(250, 204, 21, 0.3)',
              backdropFilter: 'blur(2px)',
              WebkitBackdropFilter: 'blur(2px)',
            }}
          >
            <div className="flex items-baseline gap-1">
              <span className="text-4xl font-bold bg-gradient-to-br from-yellow-400 to-yellow-600 bg-clip-text text-transparent">
                +{formattedAmount}
              </span>
              <span className="text-lg text-[var(--text-secondary)] font-medium">
                Points
              </span>
            </div>
          </div>
        </div>

        {/* Описание */}
        <p className="text-white/70 text-center mb-8 text-sm md:text-base leading-relaxed relative z-10">
          {isReferral
            ? t('auth.welcomeBonusReferralDescription', { referrer: referrerName })
            : t('auth.welcomeBonusDescription')
          }
        </p>

        {/* Кнопка OK */}
        <div className="flex justify-center relative z-10">
          <button
            onClick={onClose}
            className="min-w-[120px] text-white font-semibold py-3 px-6 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-95"
            style={{
              backgroundColor: 'transparent',
              border: '1px solid rgba(103, 0, 230, 0.4)',
              backdropFilter: 'blur(2px)',
              WebkitBackdropFilter: 'blur(2px)',
              boxShadow: '0 2px 8px rgba(103, 0, 230, 0.2), inset 0 1px 2px rgba(103, 0, 230, 0.1)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'rgba(103, 0, 230, 0.6)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(103, 0, 230, 0.3), inset 0 1px 2px rgba(103, 0, 230, 0.15)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'rgba(103, 0, 230, 0.4)';
              e.currentTarget.style.boxShadow = '0 2px 8px rgba(103, 0, 230, 0.2), inset 0 1px 2px rgba(103, 0, 230, 0.1)';
            }}
          >
            {t('common.ok')}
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