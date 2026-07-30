import { Card, CardContent } from '@/shared/ui/card';
import { formatBalance } from '@/shared/utils/formatBalance';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface DesktopBalanceCardProps {
  balance: number;
  onActionClick: (key: 'send' | 'earn' | 'p2p') => void;
  activePanel: 'send' | 'earn' | 'p2p' | null;
}

export function DesktopBalanceCard({ balance, onActionClick, activePanel }: DesktopBalanceCardProps) {
  const { t } = useTranslation();

  return (
    <Card className="hidden md:block mb-6 overflow-hidden relative">
      <div className="bg-gradient-to-r from-primary-600 to-primary-800 p-6 text-[var(--foreground)]">
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-lg font-medium opacity-90 text-[var(--text-on-primary)]">{t('points.balance')}</h2>
            <p className="text-4xl font-bold mt-1 text-[var(--text-on-primary)]">
              {formatBalance(balance, 7)}
            </p>
            <p className="text-lg opacity-90 mt-1 text-[var(--text-on-primary)]">{t('profile.points')}</p>
          </div>
          <div className="bg-[var(--card-bg)]/50 backdrop-blur-sm rounded-xl p-3">
            <svg 
              className="w-8 h-8 text-white" 
              fill="currentColor" 
              viewBox="0 0 24 24"
            >
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.31-8.86c-1.77-.45-2.34-.94-2.34-1.67 0-.84.79-1.43 2.1-1.43 1.38 0 1.9.66 1.94 1.64h1.71c-.05-1.34-.87-2.57-2.49-2.97V5H10.9v1.69c-1.51.32-2.72 1.3-2.72 2.81 0 1.79 1.49 2.69 3.66 3.21 1.95.46 2.34 1.15 2.34 1.87 0 .53-.39 1.39-2.1 1.39-1.6 0-2.23-.72-2.32-1.64H8.04c.1 1.7 1.36 2.66 2.86 2.97V19h2.34v-1.67c1.52-.29 2.72-1.16 2.73-2.77-.01-2.2-1.9-2.96-3.66-3.42z"/>
            </svg>
          </div>
        </div>
      </div>
      <CardContent className="pt-6">
        <div className="grid grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onActionClick('earn')}
            className="flex flex-col items-center justify-center p-4 rounded-lg border-2 border-dashed border-primary-200 hover:border-primary-400 transition-colors"
          >
            <svg className="w-6 h-6 text-primary-600 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 104 0v-7"></path>
            </svg>
            <span className="text-sm font-medium text-[var(--foreground)]">
              {activePanel === 'earn' ? t('common.close') : t('points.receive')}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onActionClick('send')}
            className="flex flex-col items-center justify-center p-4 rounded-lg border-2 border-dashed border-primary-200 hover:border-primary-400 transition-colors"
          >
            <svg className="w-6 h-6 text-primary-600 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"></path>
            </svg>
            <span className="text-sm font-medium text-[var(--foreground)]">
              {activePanel === 'send' ? t('common.close') : t('points.transfer')}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onActionClick('p2p')}
            className="flex flex-col items-center justify-center p-4 rounded-lg border-2 border-dashed border-primary-200 hover:border-primary-400 transition-colors"
          >
            <svg className="w-6 h-6 text-primary-600 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zM8 8l4-4v4h4M16 16l-4 4v-4H8"></path>
            </svg>
            <span className="text-sm font-medium text-[var(--foreground)]">
              {activePanel === 'p2p' ? t('common.close') : t('points.p2p')}
            </span>
          </button>
        </div>
      </CardContent>
    </Card>
  );
}
