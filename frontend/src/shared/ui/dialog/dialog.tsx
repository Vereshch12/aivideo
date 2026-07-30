import React, { useEffect } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';

interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

export const Dialog: React.FC<DialogProps> = ({ 
  isOpen, 
  onClose, 
  title, 
  children,
  className = '' 
}) => {
  useEffect(() => {
    if (isOpen) {
      // Сохраняем текущую ширину скроллбара
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      // Блокируем скролл и компенсируем ширину скроллбара чтобы контент не сдвигался
      document.body.style.overflow = 'hidden';
      document.body.style.paddingRight = `${scrollbarWidth}px`;
      // Убираем возможные отступы сверху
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

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const glassPanelStyle = {
    background: 'rgba(0, 0, 0, 0.013)',
    border: '1px solid rgba(103, 0, 230, 0.2)',
    backdropFilter: 'blur(20px) saturate(180%)',
    WebkitBackdropFilter: 'blur(20px) saturate(180%)',
    boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 20px rgba(103, 0, 230, 0.1), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
  };

  return (
    <div 
      className="fixed z-[60] flex items-center justify-center animate-in fade-in duration-200"
      style={{ 
        top: 0, 
        left: 0, 
        right: 0, 
        bottom: 0,
        margin: 0,
        padding: 0,
        background: 'rgba(0, 0, 0, 0.5)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
      }}
    >
      <div 
        className={`relative w-full max-w-lg mx-4 rounded-2xl shadow-xl p-6 outline-none animate-in zoom-in-95 duration-300 ${className}`}
        style={glassPanelStyle}
      >
        {title && (
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-white">{title}</h2>
            <button
              onClick={onClose}
              className="text-white/80 hover:text-white transition-colors p-1 rounded hover:bg-white/10"
              aria-label="Close dialog"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        )}
        <div className="overflow-hidden text-white">
          {children}
        </div>
      </div>
    </div>
  );
};

