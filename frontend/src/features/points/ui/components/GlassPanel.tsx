import { ReactNode } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';

interface GlassPanelProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}

export function GlassPanel({ title, onClose, children, className = '' }: GlassPanelProps) {
  return (
    <div className={`md:hidden relative rounded-2xl overflow-hidden p-6 ${className}`}
      style={{
        backgroundColor: 'rgba(0, 0, 0, 0.013)',
        border: '1px solid rgba(103, 0, 230, 0.2)',
        backdropFilter: 'blur(20px) saturate(180%)',
        WebkitBackdropFilter: 'blur(20px) saturate(180%)',
        boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 20px rgba(103, 0, 230, 0.07), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
      }}
    >
      {/* Фиолетовое свечение по всей ширине сверху плашки */}
      <div className="absolute inset-0 pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.07) 0%, rgba(103, 0, 230, 0.02) 30%, transparent 60%)',
        }}
      />
      {/* Свечение по кругу */}
      <div className="absolute inset-0 pointer-events-none rounded-2xl"
        style={{
          background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.05) 0%, transparent 70%)',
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
      
      <div className="relative z-10">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-[var(--foreground)]">{title}</h3>
          <button
            onClick={onClose}
            className="text-[var(--text-secondary)] hover:text-[var(--foreground)] transition-colors p-1 rounded hover:bg-[var(--foreground)]/10"
            aria-label="Close"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
