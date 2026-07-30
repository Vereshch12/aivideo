'use client';

import { useState, ReactNode, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface P2PHelpPopupProps {
  children: ReactNode;
}

export function P2PHelpPopup({ children }: P2PHelpPopupProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    if (open) {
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
  }, [open]);

  const dialogContent = open ? (
    <div 
      className="fixed z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm"
      style={{ 
        top: 0, 
        left: 0, 
        right: 0, 
        bottom: 0,
        touchAction: 'none',
      }}
      onClick={() => setOpen(false)}
    >
      <div 
        className="relative w-full max-w-md mx-4 rounded-2xl p-8 outline-none overflow-hidden"
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.08)',
          border: '1px solid rgba(103, 0, 230, 0.2)',
          backdropFilter: 'blur(30px) saturate(180%)',
          WebkitBackdropFilter: 'blur(30px) saturate(180%)',
          boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 15px rgba(103, 0, 230, 0.08), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Фиолетовый оттенок в фоне — уменьшенное свечение */}
        <div 
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'radial-gradient(circle at 50% 20%, rgba(103, 0, 230, 0.2) 0%, rgba(103, 0, 230, 0.05) 40%, transparent 70%)',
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
        {/* Фиолетовое отражение/блик — уменьшенное свечение */}
        <div 
          className="absolute top-0 left-0 right-0 h-40 pointer-events-none"
          style={{
            background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.15) 0%, rgba(103, 0, 230, 0.05) 50%, transparent 100%)',
            mixBlendMode: 'screen',
          }}
        />
        
        <div className="relative z-10">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-2xl font-bold text-white">
              {t('points.p2pHelpTitle')}
            </h3>
            <button
              onClick={() => setOpen(false)}
              className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          <p className="text-white/70 text-sm mb-4">
            {t('points.p2pHelpIntro')}
          </p>
          
          {/* Swipable placeholder media */}
          <div
            className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-hide pb-2 mb-6"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {[
              { bg: 'linear-gradient(135deg, #6700e6 0%, #4a00a3 100%)', label: t('points.p2pHelpPurple') },
              { bg: 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)', label: t('points.p2pHelpRed') },
              { bg: 'linear-gradient(135deg, #1e3a5f 0%, #0f172a 100%)', label: t('points.p2pHelpSlide3') },
            ].map((item, i) => (
              <div
                key={i}
                className="flex-shrink-0 w-40 h-28 rounded-xl snap-center flex items-center justify-center"
                style={{ background: item.bg }}
              >
                <span className="text-white/90 text-xs font-medium px-2 text-center">
                  {item.label}
                </span>
              </div>
            ))}
          </div>
          
          <div className="flex justify-center">
            <button
              onClick={() => setOpen(false)}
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
    </div>
  ) : null;

  return (
    <>
      <div role="button" tabIndex={0} onClick={() => setOpen(true)} onKeyDown={(e) => e.key === 'Enter' && setOpen(true)}>
        {children}
      </div>
      {typeof window !== 'undefined' && dialogContent
        ? createPortal(dialogContent, document.body)
        : dialogContent}
    </>
  );
}
