import { formatBalance } from '@/shared/utils/formatBalance';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface BalanceDisplayProps {
  balance: number;
}

export function BalanceDisplay({ balance }: BalanceDisplayProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center justify-center py-6">
      <div className="relative mb-4">
        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-yellow-400 via-yellow-500 to-yellow-600 flex items-center justify-center shadow-lg">
          <svg 
            className="w-12 h-12 text-white drop-shadow-lg" 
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
      
      <h2 className="text-lg font-medium opacity-90 mb-2">{t('points.balance')}</h2>
      <p className="text-4xl font-bold mb-1">
        {formatBalance(balance, 7)}
      </p>
      <p className="text-lg opacity-90">{t('profile.points')}</p>
    </div>
  );
}
