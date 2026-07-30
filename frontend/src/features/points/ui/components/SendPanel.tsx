import { useState } from 'react';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { formatBalance } from '@/shared/utils/formatBalance';
import { GlassPanel } from './GlassPanel';
import { UserSuggestions } from './UserSuggestions';
import { useUserSuggestions } from '../hooks/useUserSuggestions';

interface UserSuggestion {
  id: string;
  username: string;
  pointsBalance?: number;
}

interface SendPanelProps {
  onClose: () => void;
  onConfirm: (username: string, amount: number) => Promise<void>;
  balance: number;
  onSuccess?: () => void;
}

export function SendPanel({ onClose, onConfirm, balance, onSuccess }: SendPanelProps) {
  const { t } = useTranslation();
  const [username, setUsername] = useState('');
  const [amount, setAmount] = useState('');
  const [selectedUsername, setSelectedUsername] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const suggestions = useUserSuggestions(username, true, selectedUsername);

  const handleSelectSuggestion = (user: UserSuggestion) => {
    setUsername(user.username);
    setSelectedUsername(user.username);
  };

  const handleSubmit = async () => {
    const trimmedUsername = username.trim();
    const numericAmount = Number(amount);

    if (!trimmedUsername || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return;
    }

    if (numericAmount > balance) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onConfirm(trimmedUsername, numericAmount);
      setAmount('');
      setUsername('');
      setSelectedUsername(null);
      onSuccess?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  const isValid = username.trim() && amount && Number(amount) > 0 && Number(amount) <= balance;

  return (
    <>
      {/* Мобильная версия */}
      <GlassPanel title="Send Points" onClose={onClose}>
        <div className="space-y-4">
          <div>
            <label className="block text-sm text-white/80 mb-2">
              {t('points.to')}
            </label>
            <input
              type="text"
              className="w-full rounded-2xl border border-white/15 bg-white/5 backdrop-blur-sm px-4 py-3 text-sm text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 transition-all"
              style={{
                backdropFilter: 'blur(2px)',
                WebkitBackdropFilter: 'blur(2px)',
              }}
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder={t('points.enterUsername')}
            />
            <UserSuggestions
              suggestions={suggestions}
              onSelect={handleSelectSuggestion}
              isMobile={true}
            />
          </div>
          <div>
            <label className="block text-sm text-white/80 mb-2">
              {t('points.amountLabel')}
            </label>
            <input
              type="number"
              min={0}
              className="w-full rounded-2xl border border-white/15 bg-white/5 backdrop-blur-sm px-4 py-3 text-sm text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 transition-all"
              style={{
                backdropFilter: 'blur(2px)',
                WebkitBackdropFilter: 'blur(2px)',
              }}
              value={amount}
              onChange={e => setAmount(e.target.value)}
              placeholder={t('points.amountExample')}
            />
          </div>
          {amount && Number(amount) > 0 && (
            <div className="p-4 rounded-2xl border border-purple-500/30 backdrop-blur-sm"
              style={{
                backgroundColor: 'rgba(103, 0, 230, 0.1)',
                backdropFilter: 'blur(10px)',
                WebkitBackdropFilter: 'blur(10px)',
              }}
            >
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-white/70">{t('points.to')}:</span>
                  <span className="font-semibold text-white">
                    @{username.trim() || '...'}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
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
            </div>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!isValid || isSubmitting}
            className="w-full mt-2 inline-flex items-center justify-center rounded-2xl px-4 py-3 text-sm font-medium text-white transition-all duration-200 hover:scale-105 active:scale-90 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:scale-100"
            style={{
              backgroundColor: 'transparent',
              border: '1px solid rgba(103, 0, 230, 0.4)',
              backdropFilter: 'blur(2px)',
              WebkitBackdropFilter: 'blur(2px)',
            }}
          >
            {t('points.confirmTransfer')}
          </button>
        </div>
      </GlassPanel>

      {/* Десктопная версия */}
      <div className="hidden md:block space-y-3">
        <div>
          <label className="block text-sm text-[var(--text-secondary)] mb-1">
            {t('points.to')}
          </label>
          <input
            type="text"
            className="w-full rounded-md border border-[var(--border-color)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
            value={username}
            onChange={e => setUsername(e.target.value)}
            placeholder={t('points.enterUsername')}
          />
          <UserSuggestions
            suggestions={suggestions}
            onSelect={handleSelectSuggestion}
            isMobile={false}
          />
        </div>
        <div>
          <label className="block text-sm text-[var(--text-secondary)] mb-1">
            {t('points.amountLabel')}
          </label>
          <input
            type="number"
            min={0}
            className="w-full rounded-md border border-[var(--border-color)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            placeholder={t('points.amountExample')}
          />
        </div>
        {amount && Number(amount) > 0 && (
          <div className="p-3 bg-gradient-to-r from-cyan-500/10 via-purple-500/10 to-blue-500/10 rounded-lg border border-cyan-500/20 mb-3">
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-[var(--text-secondary)]">{t('points.to')}:</span>
                <span className="font-semibold text-[var(--foreground)]">
                  @{username.trim() || '...'}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-[var(--text-secondary)]">{t('points.amountLabel')}:</span>
                <span className="font-semibold text-[var(--foreground)]">
                  {formatBalance(Number(amount), 2)} points
                </span>
              </div>
              {Number(amount) > balance && (
                <p className="text-xs text-red-500 mt-2">
                  {t('points.insufficientBalance')}
                </p>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={!isValid || isSubmitting}
          className="w-full mt-2 inline-flex items-center justify-center rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {t('points.confirmTransfer')}
        </button>
      </div>
    </>
  );
}
