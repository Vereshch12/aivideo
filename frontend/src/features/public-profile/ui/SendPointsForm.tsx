'use client';

import { formatBalance } from '@/shared/utils/formatBalance';
import { useTranslation } from '@/shared/hooks/useTranslation';

type SendPointsFormProps = {
  amount: string;
  balance: number;
  recipientUsername: string;
  onAmountChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onConfirmClick: () => void;
};

const glassInputStyle = {
  backgroundColor: 'rgba(255, 255, 255, 0.05)',
  border: '1px solid rgba(255, 255, 255, 0.2)',
  backdropFilter: 'blur(4px)',
  WebkitBackdropFilter: 'blur(4px)',
};

const glassBlockStyle = {
  backgroundColor: 'rgba(255, 255, 255, 0.05)',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  backdropFilter: 'blur(4px)',
  WebkitBackdropFilter: 'blur(4px)',
};

export function SendPointsForm({
  amount,
  balance,
  recipientUsername,
  onAmountChange,
  onConfirmClick,
}: SendPointsFormProps) {
  const { t } = useTranslation();
  return (
    <div className="mt-4 space-y-3">
      <div>
        <label className="block text-xs text-white/80 mb-1">
          {t('points.amountLabel')}
        </label>
        <input
          type="text"
          inputMode="decimal"
          className="w-full rounded-xl px-3 py-2.5 text-sm text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white/30 transition-colors"
          style={glassInputStyle}
          value={amount}
          onChange={onAmountChange}
          placeholder={t('points.enterAmount')}
        />
        <p className="text-xs text-white/70 mt-1">
          {t('points.balance')}: {formatBalance(balance, 2)} points
        </p>
      </div>

      {amount && Number(amount) > 0 && (
        <div className="p-3 rounded-xl space-y-2" style={glassBlockStyle}>
          <div className="flex justify-between text-xs">
            <span className="text-white/70">{t('points.to')}:</span>
            <span className="font-semibold text-white">
              @{recipientUsername}
            </span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-white/70">{t('points.amountLabel')}:</span>
            <span className="font-semibold text-white">
              {formatBalance(Number(amount), 2)} points
            </span>
          </div>
          {Number(amount) > balance && (
            <p className="text-xs text-red-400 mt-2">
              {t('points.insufficientBalance')}
            </p>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={onConfirmClick}
        disabled={!amount || Number(amount) <= 0 || Number(amount) > balance}
        className="w-full mt-2 inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-medium text-white border border-white/20 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        style={{ ...glassBlockStyle, borderColor: 'rgba(103, 0, 230, 0.4)' }}
      >
        {t('points.confirmTransfer')}
      </button>
    </div>
  );
}
