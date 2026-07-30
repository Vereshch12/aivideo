import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePointsStore } from '@/features/points/model/usePointsStore';
import { PointsTransferConfirmation } from '@/features/points/ui/PointsTransferConfirmation';
import { useTranslation } from '@/shared/hooks/useTranslation';
import toast from 'react-hot-toast';
import { usersService } from '@/entities/user';
import { MobileBalanceCard } from './components/MobileBalanceCard';
import { DesktopBalanceCard } from './components/DesktopBalanceCard';
import { EarnPanel } from './components/EarnPanel';
import { SendPanel } from './components/SendPanel';

interface PointsCardProps {
  balance: number;
}

export function PointsCard({ balance }: PointsCardProps) {
  const router = useRouter();
  const { transferPoints, balance: storeBalance } = usePointsStore();
  const { t } = useTranslation();
  const [openPanel, setOpenPanel] = useState<'earn' | 'send' | 'p2p' | null>(null);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [recipientUserId, setRecipientUserId] = useState<string | null>(null);
  const [recipientUsername, setRecipientUsername] = useState('');
  const [transferAmount, setTransferAmount] = useState(0);
  const [isTransferring, setIsTransferring] = useState(false);

  const handleActionClick = (key: 'send' | 'earn' | 'p2p') => {
    if (key === 'p2p') {
      router.push('/points/p2p');
      return;
    }
    setOpenPanel(prev => prev === key ? null : key);
  };

  const handleSendConfirm = async (username: string, amount: number) => {
    try {
      const profileRes = await usersService.getProfile(username, 0);
      if (!profileRes.success || !profileRes.user) {
        toast.error(t('points.userNotFound'));
        return;
      }

      setRecipientUserId(profileRes.user.id);
      setRecipientUsername(username);
      setTransferAmount(amount);
      setShowConfirmation(true);
    } catch (error: any) {
      toast.error(t('points.userNotFound'));
    }
  };

  const handleConfirmTransfer = async () => {
    if (!recipientUserId) return;

    if (!transferAmount || transferAmount <= 0) {
      toast.error(t('points.invalidAmount'));
      setShowConfirmation(false);
      return;
    }

    try {
      setIsTransferring(true);
      const success = await transferPoints(recipientUserId, transferAmount);
      
      if (success) {
        toast.success(t('points.transferSuccess'));
        setOpenPanel(null);
        setShowConfirmation(false);
        setRecipientUserId(null);
        setRecipientUsername('');
        setTransferAmount(0);
      } else {
        toast.error(t('points.transferFailed'));
      }
    } catch (error: any) {
      const rawMsg: string | undefined = error?.response?.data?.error || error?.message;
      let msg = 'Failed to send points';

      if (rawMsg) {
        if (/insufficient balance/i.test(rawMsg)) {
          msg = 'Insufficient balance';
        } else if (/invalid transfer amount/i.test(rawMsg)) {
          msg = 'Amount must be greater than 0';
        } else if (/recipient not found/i.test(rawMsg)) {
          msg = 'User not found';
        } else {
          msg = rawMsg;
        }
      }

      toast.error(msg);
    } finally {
      setIsTransferring(false);
      setShowConfirmation(false);
    }
  };

  return (
    <div className="mb-6 relative">
      {/* Мобильная версия */}
      <MobileBalanceCard
        balance={balance}
        onActionClick={handleActionClick}
        activePanel={openPanel}
      />

      {/* Десктопная версия */}
      <DesktopBalanceCard
        balance={balance}
        onActionClick={handleActionClick}
        activePanel={openPanel}
      />

      {/* Выпадающие панели - мобильная версия */}
      <div className="md:hidden">
        {openPanel === 'earn' && (
          <div className="mt-4 space-y-4">
            <EarnPanel onClose={() => setOpenPanel(null)} />
          </div>
        )}

        {openPanel === 'send' && (
          <div className="mt-4 space-y-3">
            <SendPanel
              onClose={() => setOpenPanel(null)}
              onConfirm={handleSendConfirm}
              balance={storeBalance}
              onSuccess={() => setOpenPanel(null)}
            />
          </div>
        )}

      </div>

      {/* Выпадающие панели - десктопная версия */}
      <div className="hidden md:block">
        {openPanel === 'earn' && (
          <div className="mt-4 space-y-4">
            <EarnPanel onClose={() => setOpenPanel(null)} />
          </div>
        )}

        {openPanel === 'send' && (
          <div className="mt-4 space-y-3">
            <SendPanel
              onClose={() => setOpenPanel(null)}
              onConfirm={handleSendConfirm}
              balance={storeBalance}
              onSuccess={() => setOpenPanel(null)}
            />
          </div>
        )}
      </div>

      {showConfirmation && recipientUserId && (
        <PointsTransferConfirmation
          isOpen={showConfirmation}
          onClose={() => {
            setShowConfirmation(false);
            setRecipientUserId(null);
          }}
          onConfirm={handleConfirmTransfer}
          recipientUsername={recipientUsername}
          amount={transferAmount}
          isLoading={isTransferring}
        />
      )}
    </div>
  );
}
