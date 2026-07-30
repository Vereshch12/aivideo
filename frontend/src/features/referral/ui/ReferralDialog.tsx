'use client';

import React, { useState, useEffect } from 'react';
import { Dialog } from '@/shared/ui/dialog';
import { Button } from '@/shared/ui/button';
import { 
  UserPlusIcon, 
  ClipboardDocumentIcon,
  CheckIcon 
} from '@heroicons/react/24/outline';
import { QRCodeSVG } from 'qrcode.react';
import { authService } from '@/entities/user';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { formatBalance } from '@/shared/utils/formatBalance';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface ReferralDialogProps {
  isOpen: boolean;
  onClose: () => void;
  referralCode: string | null | undefined;
}

export function ReferralDialog({ isOpen, onClose, referralCode: initialReferralCode }: ReferralDialogProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [referralCode, setReferralCode] = useState<string | null | undefined>(initialReferralCode);
  const [isGenerating, setIsGenerating] = useState(false);
  const { refreshUser, user } = useAuthStore();

  // Обновляем код при изменении в user или initialReferralCode
  useEffect(() => {
    const currentCode = user?.referralCode || initialReferralCode;
    if (currentCode && currentCode !== referralCode) {
      setReferralCode(currentCode);
    }
  }, [user?.referralCode, initialReferralCode]);

  // При открытии диалога проверяем наличие кода и генерируем, если его нет
  useEffect(() => {
    if (!isOpen) return;

    const currentCode = user?.referralCode || initialReferralCode;
    if (!currentCode && !isGenerating) {
      setIsGenerating(true);
      authService.generateReferralCode()
        .then((response) => {
          if (response.success && response.user?.referralCode) {
            setReferralCode(response.user.referralCode);
            // Обновляем пользователя в store
            refreshUser();
          }
        })
        .catch((error) => {
          console.error('Error generating referral code:', error);
        })
        .finally(() => {
          setIsGenerating(false);
        });
    }
  }, [isOpen, user?.referralCode, initialReferralCode]); // Запускаем при открытии или изменении кода

  const handleCopy = async () => {
    if (!referralCode) return;
    
    try {
      await navigator.clipboard.writeText(referralCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const referralLink = referralCode 
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/login?ref=${referralCode}`
    : '';

  const handleCopyLink = async () => {
    if (!referralLink) return;
    
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy link:', err);
    }
  };

  const handleQRCodeClick = async () => {
    if (referralLink) {
      await handleCopyLink();
    }
  };

  const referralBonus = user?.referralBonus ?? 15;

  if (!referralCode && !isGenerating) {
    return (
      <Dialog isOpen={isOpen} onClose={onClose} title={t('referral.title')}>
        <div className="text-center py-4">
          <UserPlusIcon className="w-12 h-12 mx-auto text-[var(--text-secondary)] mb-4" />
          <p className="text-[var(--text-secondary)]">
            {t('referral.generating')}
          </p>
        </div>
      </Dialog>
    );
  }

  if (isGenerating) {
    return (
      <Dialog isOpen={isOpen} onClose={onClose} title={t('referral.title')}>
        <div className="text-center py-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-[var(--text-secondary)]">
            {t('referral.generating')}
          </p>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog isOpen={isOpen} onClose={onClose} title={t('referral.title')}>
      <div className="space-y-4">
        <div className="text-center">
          <UserPlusIcon className="w-12 h-12 mx-auto text-primary-600 mb-2" />
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            {t('referral.earnPercent')}
          </p>
          <p className="text-sm text-[var(--text-secondary)] font-semibold text-primary-600">
            {t('referral.bonusPerReferral')}
          </p>
        </div>

        {referralLink && (
          <div className="space-y-3">
            <div className="text-center">
              <p className="text-xs text-[var(--text-secondary)] mb-2">
                <span dangerouslySetInnerHTML={{ __html: t('referral.referralBonus', { amount: formatBalance(referralBonus, 2) }) }} />
              </p>
            </div>

            <div className="flex flex-col items-center">
              <button
                onClick={handleQRCodeClick}
                className="group relative cursor-pointer transition-transform active:scale-95"
                aria-label="Click to copy referral link"
              >
                <div className="bg-gradient-to-br from-primary-50 to-primary-100 dark:from-primary-900/30 dark:to-primary-800/20 p-4 rounded-2xl border-2 border-primary-200 dark:border-primary-800 shadow-lg">
                  {/* QR-код с закруглёнными краями */}
                  <div className="rounded-xl overflow-hidden">
                    <QRCodeSVG
                      value={referralLink}
                      size={160}
                      level="H"
                      includeMargin={true}
                      bgColor="transparent"
                      fgColor="currentColor"
                      className="text-primary-600"
                    />
                  </div>
                  {/* Код под QR - компактно */}
                  <div className="mt-2">
                    <p className="font-mono text-lg text-center font-bold text-primary-600 tracking-widest">
                      {referralCode}
                    </p>
                  </div>
                </div>
                {copied && (
                  <div className="absolute inset-0 flex items-center justify-center bg-primary-600/90 rounded-2xl backdrop-blur-sm">
                    <div className="text-white text-sm font-medium flex items-center gap-2">
                      <CheckIcon className="w-5 h-5" />
                      {t('referral.copied')}
                    </div>
                  </div>
                )}
              </button>
            </div>

            <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-lg p-3">
              <div className="flex items-center gap-2">
                <div className="flex-1 bg-[var(--background)] border border-[var(--border-color)] rounded px-3 py-2 text-sm text-[var(--text-secondary)] break-all">
                  {referralLink}
                </div>
                <Button
                  onClick={handleCopyLink}
                  variant="outline"
                  className="px-3 shrink-0"
                  aria-label="Copy link"
                  type="button"
                >
                  {copied ? (
                    <CheckIcon className="w-4 h-4 text-green-500" />
                  ) : (
                    <ClipboardDocumentIcon className="w-4 h-4" />
                  )}
                </Button>
              </div>
            </div>

            <div className="text-center pt-2">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {t('referral.monthlyLimit')}
              </p>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
