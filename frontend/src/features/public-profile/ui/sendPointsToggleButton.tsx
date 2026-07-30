'use client';

import { useTranslation } from '@/shared/hooks/useTranslation';
import { BanknotesIcon } from '@heroicons/react/24/outline';

type SendPointsToggleButtonProps = {
  isSendOpen: boolean;
  onSendClick: () => void;
};

const GLASS = {
  backgroundColor: 'transparent',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  backdropFilter: 'blur(2px)',
  WebkitBackdropFilter: 'blur(2px)',
  boxShadow: 'none',
};

const glassHandlers = {
  onMouseDown: (e: React.MouseEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onMouseUp: (e: React.MouseEvent) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); },
  onTouchStart: (e: React.TouchEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onTouchEnd: (e: React.TouchEvent) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); },
};

export function SendPointsToggleButton({ isSendOpen, onSendClick }: SendPointsToggleButtonProps) {
  const { t } = useTranslation();

  return (
    <button
      type="button"
      onClick={onSendClick}
      className="relative flex items-center justify-center gap-2 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
      style={GLASS}
      {...glassHandlers}
    >
      <BanknotesIcon className="w-4 h-4 text-white" />
      <span className="text-sm font-medium text-white">
        {isSendOpen ? t('common.close') : t('points.transfer')}
      </span>
    </button>
  );
}
