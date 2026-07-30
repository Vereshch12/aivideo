'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { CreateDealRequest } from '../types';
import { XMarkIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';

interface CreateDealFormProps {
  balance?: number;
  onClose: () => void;
  onSubmit: (data: CreateDealRequest) => Promise<void>;
  onError?: (error: any) => void;
}

export function CreateDealForm({ balance = Infinity, onClose, onSubmit, onError }: CreateDealFormProps) {
  const { t } = useTranslation();
  const [type, setType] = useState<'buy' | 'sell'>('sell');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [limitError, setLimitError] = useState<{ type: 'hour' | 'day'; timeLeft: number } | null>(null);

  useEffect(() => {
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    document.body.style.paddingRight = `${scrollbarWidth}px`;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
      document.documentElement.style.overflow = '';
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLimitError(null);
    const numericPrice = Number(price);
    const numericQuantity = Number(quantity);
    if (!numericPrice || numericPrice <= 0 || !Number.isFinite(numericPrice)) return;
    if (!numericQuantity || numericQuantity <= 0 || !Number.isFinite(numericQuantity)) return;
    if (!paymentMethod.trim()) return;
    if (type === 'sell' && balance <= numericQuantity) {
      toast.error(t('points.insufficientBalance') || 'Not enough points to create this sell deal.');
      return;
    }
    try {
      await onSubmit({
        type,
        price: numericPrice,
        quantity: numericQuantity,
        paymentMethod: paymentMethod.trim(),
        additionalInfo: additionalInfo.trim() || undefined,
      });
    } catch (error: any) {
      const errorData = error?.response?.data || error?.errorData;
      if (errorData?.error === 'DEAL_LIMIT_HOUR') {
        setLimitError({ type: 'hour', timeLeft: errorData.timeLeft || 60 });
      } else if (errorData?.error === 'DEAL_LIMIT_DAY') {
        setLimitError({ type: 'day', timeLeft: errorData.timeLeft || 24 });
      }
      if (typeof onError === 'function') onError(error);
    }
  };

  const dialogContent = (
    <div 
      className="fixed z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm animate-in fade-in duration-200"
      style={{ 
        top: 0, 
        left: 0, 
        right: 0, 
        bottom: 0,
        touchAction: 'none',
      }}
      onClick={onClose}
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
        <div 
          className="absolute inset-0 pointer-events-none rounded-2xl"
          style={{
            background: 'radial-gradient(circle at 50% 20%, rgba(103, 0, 230, 0.15) 0%, rgba(103, 0, 230, 0.04) 40%, transparent 70%)',
          }}
        />
        <div 
          className="absolute inset-0 pointer-events-none rounded-2xl"
          style={{
            background: 'rgba(255, 255, 255, 0.06)',
            mixBlendMode: 'overlay',
          }}
        />
        
        <div className="relative z-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-white">{t('points.createDeal')}</h2>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>

          {limitError && (
            <div className="mb-4 p-4 rounded-xl bg-red-500/10 border border-red-500/30">
              <p className="text-red-300 font-medium mb-1">
                {limitError.type === 'hour'
                  ? (t('points.dealLimitHour') || '').replace('{minutes}', String(limitError.timeLeft))
                  : (t('points.dealLimitDay') || '').replace('{hours}', String(limitError.timeLeft))}
              </p>
              <p className="text-red-300/80 text-sm">
                {limitError.type === 'hour' ? t('points.dealLimitHourReason') : t('points.dealLimitDayReason')}
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-white/80 mb-2">
                {t('points.buy')} / {t('points.sell')}
              </label>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setType('buy')}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    type === 'buy'
                      ? 'bg-primary-500/20 text-white border border-primary-400/50'
                      : 'text-white/60 border border-white/15 hover:border-white/25 hover:text-white/80'
                  }`}
                >
                  {t('points.buy')}
                </button>
                <button
                  type="button"
                  onClick={() => setType('sell')}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    type === 'sell'
                      ? 'bg-primary-500/20 text-white border border-primary-400/50'
                      : 'text-white/60 border border-white/15 hover:border-white/25 hover:text-white/80'
                  }`}
                >
                  {t('points.sell')}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-white/80 mb-2">
                {t('points.price')} ($)
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/50">$</span>
                <input
                  type="number"
                  min="0"
                  step="0.000001"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full pl-8 pr-4 py-2.5 rounded-xl text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-primary-500/50"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.15)',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                  }}
                  placeholder="0.000000"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-white/80 mb-2">
                {t('points.quantity')}
              </label>
              <input
                type="number"
                min="0.000001"
                step="0.000001"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-primary-500/50"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                }}
                placeholder="1.000000"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-white/80 mb-2">
                {t('points.paymentMethod')}
              </label>
              <input
                type="text"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-primary-500/50"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                }}
                placeholder={t('points.paymentMethod')}
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-white/80 mb-2">
                {t('points.additionalInfo')} ({t('points.optional')})
              </label>
              <textarea
                value={additionalInfo}
                onChange={(e) => setAdditionalInfo(e.target.value)}
                rows={4}
                className="w-full px-4 py-2.5 rounded-xl text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-primary-500/50 resize-none"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                }}
                placeholder={t('points.additionalInfo')}
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium text-white/80 border border-white/15 hover:bg-white/10 hover:text-white transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={!!limitError}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium text-white border border-primary-400/50 bg-primary-500/20 hover:bg-primary-500/30 disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500/50"
              >
                {t('points.createDeal')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );

  if (typeof window !== 'undefined') {
    return createPortal(dialogContent, document.body);
  }
  return dialogContent;
}
