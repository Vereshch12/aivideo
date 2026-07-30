'use client';

import { useState } from 'react';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { P2PDeal, P2PChat } from '../../types';
import { formatBalance } from '@/shared/utils/formatBalance';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { XMarkIcon } from '@heroicons/react/24/outline';

function formatDealDate(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

interface DealInfoSectionProps {
  deal: P2PDeal;
  dealStatus: 'trading' | 'in_progress' | 'completed' | 'cancelled';
  chat: P2PChat | null;
  isDealCreator: boolean;
  onDeleteDeal: () => void;
  showDeleteButton: boolean;
}

const MATTE_PANEL_STYLE = {
  backgroundColor: 'rgba(0, 0, 0, 0.08)',
  border: '1px solid rgba(103, 0, 230, 0.2)',
  backdropFilter: 'blur(30px) saturate(180%)',
  WebkitBackdropFilter: 'blur(30px) saturate(180%)',
  boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 15px rgba(103, 0, 230, 0.08), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
};

export function DealInfoSection({
  deal,
  dealStatus,
  chat,
  isDealCreator,
  onDeleteDeal,
  showDeleteButton,
}: DealInfoSectionProps) {
  const { t } = useTranslation();
  const [helpOpen, setHelpOpen] = useState(false);

  const statusLabels: Record<typeof dealStatus, string> = {
    trading: t('points.statusTrading') || 'В торгах',
    in_progress: t('points.statusInProgress') || 'Активный (в процессе)',
    completed: t('points.statusCompleted') || 'Завершен',
    cancelled: t('points.statusCancelled') || 'Отменен',
  };

  // Убираем дубли: показываем buyer/seller только один раз
  // Если сделка завершена и есть chat - показываем из chat, иначе из deal
  const showBuyerSeller = dealStatus === 'completed' && (deal.buyerId || deal.sellerId);
  const buyerUsername = showBuyerSeller && chat 
    ? chat.buyerUsername 
    : deal.buyerUsername;
  const sellerUsername = showBuyerSeller && chat 
    ? chat.sellerUsername 
    : deal.sellerUsername;

  return (
    <div 
      className="relative rounded-2xl overflow-hidden p-6 mt-2"
      style={MATTE_PANEL_STYLE}
    >
      <div 
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.07) 0%, rgba(103, 0, 230, 0.02) 30%, transparent 60%)',
        }}
      />
      <div 
        className="absolute inset-0 pointer-events-none rounded-2xl"
        style={{
          background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.05) 0%, transparent 70%)',
        }}
      />
      <div 
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'rgba(255, 255, 255, 0.08)',
          mixBlendMode: 'overlay',
        }}
      />

      <div className="relative z-10">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xl font-bold text-[var(--foreground)]">
            {t('points.dealDetails')}
          </h2>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="w-8 h-8 rounded-full flex items-center justify-center text-white/50 hover:text-white/70 hover:bg-white/10 transition-all duration-200 text-base font-medium border border-white/20"
            style={{ boxShadow: '0 0 12px rgba(103, 0, 230, 0.2)' }}
            aria-label="Help"
          >
            ?
          </button>
        </div>
        <div className="text-xs text-[var(--text-secondary)] font-mono mb-2">
          ID: {deal.id}
        </div>
        <div className="mb-2 pb-2 border-b border-[var(--border-color)]/30">
          <div className="text-sm">
            <span className="text-[var(--text-secondary)]">{t('points.publishedBy') || 'Published by'}: </span>
            <Link 
              href={`/profile/${deal.type === 'buy' ? deal.buyerUsername : deal.sellerUsername}`}
              className="text-sm font-medium text-[var(--foreground)] hover:text-primary-400 transition-colors"
            >
              {deal.type === 'buy' ? t('points.buyer') : t('points.seller')} @{deal.type === 'buy' ? (deal.buyerUsername || t('common.unknown')) : (deal.sellerUsername || t('common.unknown'))}
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-y-1 gap-x-3 text-sm mb-2">
          <div className="flex flex-wrap gap-x-1">
            <span className="text-[var(--text-secondary)]">{t('points.type')}:</span>
            <span className="font-medium text-[var(--foreground)]">
              {deal.type === 'buy' ? t('points.buy') : t('points.sell')}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-1">
            <span className="text-[var(--text-secondary)]">{t('points.price')} {t('points.pricePerPoint') || 'per point'}:</span>
            <span className="font-medium text-[var(--foreground)] tabular-nums">
              ${formatBalance(deal.price, 2)}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-1">
            <span className="text-[var(--text-secondary)]">{t('points.quantity')}:</span>
            <span className="font-medium text-[var(--foreground)] tabular-nums">{deal.quantity}</span>
          </div>
          <div className="flex flex-wrap gap-x-1">
            <span className="text-[var(--text-secondary)]">{t('points.preliminaryPrice') || t('points.finalPrice') || 'Preliminary price'}:</span>
            <span className="font-medium text-[var(--foreground)] tabular-nums">
              ${formatBalance(deal.price * deal.quantity, 2)}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-1">
            <span className="text-[var(--text-secondary)]">{t('points.paymentMethod')}:</span>
            <span className="font-medium text-[var(--foreground)]">{deal.paymentMethod}</span>
          </div>
          {deal.additionalInfo && (
            <div className="col-span-2 flex flex-wrap gap-x-1">
              <span className="text-[var(--text-secondary)]">{t('points.additionalInfo')}:</span>
              <span className="font-medium text-[var(--foreground)]">{deal.additionalInfo}</span>
            </div>
          )}
        </div>

        {/* Реальные данные сделки — у всех видна в завершённой сделке */}
        {dealStatus === 'completed' && (
          <div className="pt-2 mt-2 border-t border-[var(--border-color)]/30 space-y-1">
            <h4 className="text-sm font-semibold text-[var(--foreground)] mb-1">
              {t('points.actualDealData') || 'Actual Deal Data'}
            </h4>
            <div className="grid grid-cols-2 gap-y-1 gap-x-3 text-sm">
              <div className="flex flex-wrap gap-x-1">
                <span className="text-[var(--text-secondary)]">{t('points.actualPricePerPoint') || 'Price per point'}:</span>
                <span className="font-medium text-[var(--foreground)] tabular-nums">
                  {(typeof deal.actualQuantity === 'number' && deal.actualQuantity > 0 && typeof deal.actualAmount === 'number')
                    ? `$${formatBalance(deal.actualAmount / deal.actualQuantity, 2)}`
                    : '—'}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-1">
                <span className="text-[var(--text-secondary)]">{t('points.actualQuantity') || 'Points transferred'}:</span>
                <span className="font-medium text-[var(--foreground)] tabular-nums">
                  {typeof deal.actualQuantity === 'number' ? deal.actualQuantity : '—'}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-1">
                <span className="text-[var(--text-secondary)]">{t('points.actualAmount') || 'Money transferred'}:</span>
                <span className="font-medium text-[var(--foreground)] tabular-nums">
                  {typeof deal.actualAmount === 'number' ? `$${formatBalance(deal.actualAmount, 2)}` : '—'}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="pt-2 mt-2 border-t border-[var(--border-color)]/30 space-y-1">
          <div className="flex items-center justify-between text-sm">
            <div>
              <span className="text-[var(--text-secondary)]">{t('points.status') || 'Status'}: </span>
              <span className="font-medium text-[var(--foreground)]">
                {statusLabels[dealStatus]}
              </span>
            </div>
            {showDeleteButton && (
              <button
                onClick={onDeleteDeal}
                className="px-3 py-1.5 text-xs font-medium text-white rounded-xl hover:scale-105 active:scale-90 transition-all"
                style={{
                  backgroundColor: 'rgba(239, 68, 68, 0.2)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  backdropFilter: 'blur(10px)',
                }}
              >
                {t('points.deleteDeal') || 'Delete Deal'}
              </button>
            )}
          </div>
          
          {/* Показываем buyer/seller только если сделка активна или завершена, и только один раз */}
          {((dealStatus === 'in_progress' || dealStatus === 'completed') && (deal.buyerId || deal.sellerId)) && (
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
              {deal.buyerId && (
                <div className="flex flex-wrap gap-x-1">
                  <span className="text-[var(--text-secondary)]">{t('points.buyer') || 'Buyer'}:</span>
                  <Link 
                    href={`/profile/${buyerUsername}`}
                    className="font-medium text-[var(--foreground)] hover:text-primary-400 transition-colors"
                  >
                    @{buyerUsername || t('common.unknown') || 'Unknown'}
                  </Link>
                </div>
              )}
              {deal.sellerId && (
                <div className="flex flex-wrap gap-x-1">
                  <span className="text-[var(--text-secondary)]">{t('points.seller') || 'Seller'}:</span>
                  <Link 
                    href={`/profile/${sellerUsername}`}
                    className="font-medium text-[var(--foreground)] hover:text-primary-400 transition-colors"
                  >
                    @{sellerUsername || t('common.unknown') || 'Unknown'}
                  </Link>
                </div>
              )}
            </div>
          )}
          {deal.createdAt && (
            <div className="text-xs text-[var(--text-secondary)] mt-2">
              {formatDealDate(deal.createdAt)}
            </div>
          )}
        </div>
      </div>

      {helpOpen && typeof window !== 'undefined' && createPortal(
        <div
          className="fixed z-[9999] inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="relative w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto rounded-2xl p-8 outline-none animate-in zoom-in-95 duration-200"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.08)',
              border: '1px solid rgba(103, 0, 230, 0.2)',
              backdropFilter: 'blur(30px) saturate(180%)',
              WebkitBackdropFilter: 'blur(30px) saturate(180%)',
              boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 15px rgba(103, 0, 230, 0.08), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute inset-0 pointer-events-none rounded-2xl" style={{ background: 'radial-gradient(circle at 50% 20%, rgba(103, 0, 230, 0.15) 0%, rgba(103, 0, 230, 0.04) 40%, transparent 70%)' }} />
            <div className="absolute inset-0 pointer-events-none rounded-2xl" style={{ background: 'rgba(255, 255, 255, 0.06)', mixBlendMode: 'overlay' }} />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold text-white">{t('points.detailsHelpSoon')}</h3>
                <button onClick={() => setHelpOpen(false)} className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors">
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm text-white/90 mb-6">{t('points.instructionsComingSoon')}</p>
              <button
                onClick={() => setHelpOpen(false)}
                className="w-full py-2.5 rounded-xl text-sm font-medium text-white border border-white/25 hover:bg-white/10 transition-colors"
              >
                {t('common.ok')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
