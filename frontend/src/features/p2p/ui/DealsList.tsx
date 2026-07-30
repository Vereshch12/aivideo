'use client';

import { P2PDeal } from '../types';
import { formatBalance } from '@/shared/utils/formatBalance';
import { useTranslation } from '@/shared/hooks/useTranslation';
import Link from 'next/link';

interface DealsListProps {
  deals: P2PDeal[];
  loading: boolean;
  onDealSelect: (deal: P2PDeal) => void;
  activeTab: 'buy' | 'sell' | 'my' | 'active';
  userId: string;
}

const STATUS_COLORS: Record<P2PDeal['status'], string> = {
  trading: '#22c55e',
  in_progress: '#a855f7',
  cancelled: '#ef4444',
  completed: '#e2e8f0',
};

const GLASS = {
  backgroundColor: 'transparent',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  backdropFilter: 'blur(2px)',
  WebkitBackdropFilter: 'blur(2px)',
  boxShadow: 'none',
};

const glassButtonHandlers = {
  onMouseDown: (e: React.MouseEvent) => {
    (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)';
  },
  onMouseUp: (e: React.MouseEvent) => {
    const el = e.currentTarget as HTMLElement;
    setTimeout(() => { el.style.boxShadow = 'none'; }, 1000);
  },
  onTouchStart: (e: React.TouchEvent) => {
    (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)';
  },
  onTouchEnd: (e: React.TouchEvent) => {
    const el = e.currentTarget as HTMLElement;
    setTimeout(() => { el.style.boxShadow = 'none'; }, 1000);
  },
};

function parsePaymentMethods(value: string): string[] {
  if (!value?.trim()) return [];
  return value.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
}

function DotIndicator({ color, hasGlow }: { color: string; hasGlow?: boolean }) {
  return (
    <div
      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
      style={{
        backgroundColor: color,
        boxShadow: hasGlow ? `0 0 8px ${color}, 0 0 12px ${color}40` : undefined,
        border: '1px solid rgba(255,255,255,0.2)',
      }}
    />
  );
}

function formatDateTime(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function DealsList({ deals, loading, onDealSelect, activeTab, userId }: DealsListProps) {
  const { t } = useTranslation();
  const statusLabels: Record<P2PDeal['status'], string> = {
    trading: t('points.statusTrading') || 'В торгах',
    in_progress: t('points.statusInProgress') || 'Активный (в процессе)',
    completed: t('points.statusCompleted') || 'Завершен',
    cancelled: t('points.statusCancelled') || 'Отменен',
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500" />
      </div>
    );
  }

  if (deals.length === 0) {
    return (
      <div className="text-center py-12 text-white/60 text-sm">
        {t('points.noDeals')}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {deals.map((deal) => {
        const paymentMethods = parsePaymentMethods(deal.paymentMethod);
        const showPaymentEllipsis = paymentMethods.length > 2;
        const displayPayments = paymentMethods.slice(0, 2);
        const statusColor = STATUS_COLORS[deal.status];
        const isCreator = (deal.type === 'sell' && deal.sellerId === userId) || (deal.type === 'buy' && deal.buyerId === userId);
        const actionLabel = isCreator
          ? t('points.view')
          : activeTab === 'buy'
            ? t('points.buy')
            : activeTab === 'sell'
              ? t('points.sell')
              : t('points.view');

        return (
          <div
            key={deal.id}
            className="block relative rounded-2xl overflow-hidden"
            style={{
              ...GLASS,
              border: '1px solid rgba(255,255,255,0.12)',
              padding: '12px 14px',
            }}
          >
            <div className="flex gap-3 items-stretch">
              {/* Left: publisher, price, quantity, status + strip */}
              <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                <div className="text-xs text-white/50">
                  <span className="text-white/50">{t('points.publisher')}: </span>
                  <Link 
                    href={`/profile/${deal.sellerUsername}`}
                    onClick={(e) => e.stopPropagation()}
                    className="text-sm font-medium text-white hover:text-primary-400 transition-colors"
                  >
                    @{deal.sellerUsername}
                  </Link>
                </div>
                <div className="text-xl font-bold text-white tabular-nums whitespace-nowrap">
                  ${formatBalance(deal.price, 2)}<span className="text-xs font-normal text-white/60 ml-0.5">{t('points.pricePerPoint')}</span>
                </div>
                <div className="text-xs text-white/50 whitespace-nowrap">
                  <span className="text-white/50">{t('points.quantity')}: </span>
                  <span className="text-sm font-medium text-white/90 tabular-nums">{deal.quantity}</span>
                </div>
                <div className="flex items-center gap-2 mt-0.5 whitespace-nowrap">
                  <div
                    className="w-1 h-4 rounded-full flex-shrink-0"
                    style={{ backgroundColor: statusColor }}
                  />
                  <span
                    className="text-xs font-medium text-white/70"
                    style={{ opacity: 0.85 }}
                  >
                    {statusLabels[deal.status]}
                  </span>
                </div>
              </div>

              {/* Right: Payment method + Button + Date — метод платежа в правой половине слева от кнопки */}
              <div className="flex items-start flex-shrink-0 ml-auto">
                {/* Payment method(s) — слева от кнопки, прижато вплотную, выровнено с Publisher */}
                <div className="flex items-start flex-shrink-0" style={{ maxWidth: '55px' }}>
                  <div className="text-xs text-white/50 w-full">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-white/50 whitespace-nowrap">{t('points.paymentMethod')}:</span>
                      <span 
                        className="text-xs font-medium text-white/80 break-words"
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          wordBreak: 'break-word',
                        }}
                      >
                        {displayPayments.length
                          ? (showPaymentEllipsis ? displayPayments.join(', ') + '...' : displayPayments.join(', '))
                          : deal.paymentMethod}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Indicators, button, date — справа */}
                <div className="flex flex-col items-end justify-between flex-shrink-0 h-full">
                  <div className="flex flex-col items-end">
                    {/* Dot indicators above button - только фиолетовая и красная */}
                    <div className="flex items-center gap-1 mb-2">
                      {deal.hasUnreadMessages && (
                        <DotIndicator color="#a855f7" hasGlow />
                      )}
                      {deal.hasImportantEvent && (
                        <DotIndicator color="#ef4444" hasGlow />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDealSelect(deal);
                      }}
                      className="inline-flex px-4 py-2 rounded-xl text-sm font-medium text-white transition-all duration-200 hover:scale-105 active:scale-90"
                      style={{
                        ...GLASS,
                        border: '1px solid rgba(103, 0, 230, 0.4)',
                        boxShadow: '0 0 12px rgba(103, 0, 230, 0.2)',
                      }}
                      {...glassButtonHandlers}
                    >
                      {actionLabel}
                    </button>
                  </div>
                  {/* Date в правом нижнем углу */}
                  <div
                    className="text-xs text-white/60 tabular-nums mt-auto"
                    style={{ opacity: 0.85 }}
                  >
                    {formatDateTime(deal.createdAt)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
