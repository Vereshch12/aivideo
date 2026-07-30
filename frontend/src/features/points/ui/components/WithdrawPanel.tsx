import { useRouter } from 'next/navigation';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { GlassPanel } from './GlassPanel';

interface WithdrawPanelProps {
  onClose: () => void;
}

export function WithdrawPanel({ onClose }: WithdrawPanelProps) {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <>
      {/* Мобильная версия */}
      <GlassPanel title={t('points.withdraw')} onClose={onClose}>
        <p className="text-sm text-white/80 mb-4">{t('points.withdrawMethods')}</p>
        <button
          type="button"
          onClick={() => router.push('/points/p2p')}
          className="w-full mt-2 inline-flex items-center justify-center rounded-2xl px-4 py-3 text-sm font-medium text-white transition-all duration-200 hover:scale-105 active:scale-90"
          style={{
            backgroundColor: 'transparent',
            border: '1px solid rgba(103, 0, 230, 0.4)',
            backdropFilter: 'blur(2px)',
            WebkitBackdropFilter: 'blur(2px)',
          }}
        >
          {t('points.p2p')}
        </button>
      </GlassPanel>

      {/* Десктопная версия */}
      <div className="hidden md:block p-4 bg-gradient-to-r from-purple-500/10 via-blue-500/10 to-cyan-500/10 rounded-lg border border-purple-500/20">
        <h3 className="text-lg font-semibold text-[var(--foreground)] mb-3">{t('points.withdraw')}</h3>
        <p className="text-sm text-[var(--text-secondary)] mb-4">{t('points.withdrawMethods')}</p>
        <button
          type="button"
          onClick={() => router.push('/points/p2p')}
          className="w-full inline-flex items-center justify-center rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 transition-colors"
        >
          {t('points.p2p')}
        </button>
      </div>
    </>
  );
}
