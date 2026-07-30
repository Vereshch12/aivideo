'use client';

import Link from 'next/link';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { usePointsStore } from '@/features/points/model/usePointsStore';
import { formatBalance } from '@/shared/utils/formatBalance';

export function PointsBalanceInline() {
  const { isAuthenticated } = useAuthStore();
  const { balance } = usePointsStore(); // Баланс загружается централизованно через Providers

  if (!isAuthenticated) {
    return null;
  }

  return (
    <Link
      href="/points"
      className="group"
    >
      <div className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-primary-600/90 to-primary-800/90 backdrop-blur-md shadow-lg border border-white/10 transition-all duration-200 hover:scale-105 hover:shadow-primary-500/25 hover:shadow-xl">
        {/* Иконка монеты */}
        <div className="relative">
          <svg 
            className="w-4 h-4 text-yellow-400" 
            fill="currentColor" 
            viewBox="0 0 24 24"
          >
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.31-8.86c-1.77-.45-2.34-.94-2.34-1.67 0-.84.79-1.43 2.1-1.43 1.38 0 1.9.66 1.94 1.64h1.71c-.05-1.34-.87-2.57-2.49-2.97V5H10.9v1.69c-1.51.32-2.72 1.3-2.72 2.81 0 1.79 1.49 2.69 3.66 3.21 1.95.46 2.34 1.15 2.34 1.87 0 .53-.39 1.39-2.1 1.39-1.6 0-2.23-.72-2.32-1.64H8.04c.1 1.7 1.36 2.66 2.86 2.97V19h2.34v-1.67c1.52-.29 2.72-1.16 2.73-2.77-.01-2.2-1.9-2.96-3.66-3.42z"/>
          </svg>
          {/* Маленький блик */}
          <div className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-yellow-300 rounded-full opacity-80" />
        </div>
        
        {/* Баланс */}
        <span className="text-sm font-semibold text-white tabular-nums">
          {formatBalance(balance, 2)}
        </span>
        
        {/* Свечение при hover */}
        <div className="absolute inset-0 rounded-full bg-white/0 group-hover:bg-white/5 transition-colors" />
      </div>
    </Link>
  );
}

