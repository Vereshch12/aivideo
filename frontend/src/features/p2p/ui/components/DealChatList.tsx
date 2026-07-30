'use client';

import { useTranslation } from '@/shared/hooks/useTranslation';
import { P2PDeal, P2PChat } from '../../types';

interface DealChatListProps {
  deal: P2PDeal;
  dealStatus: 'trading' | 'in_progress' | 'completed' | 'cancelled';
  chats: P2PChat[];
  userId: string;
  activeChat: P2PChat | undefined;
  onSelectChat: (chat: P2PChat) => void;
}

const GLASS_STYLE = {
  backgroundColor: 'rgba(0, 0, 0, 0.08)',
  border: '1px solid rgba(103, 0, 230, 0.2)',
  backdropFilter: 'blur(30px) saturate(180%)',
  WebkitBackdropFilter: 'blur(30px) saturate(180%)',
  boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 20px rgba(103, 0, 230, 0.07), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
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

export function DealChatList({
  deal,
  dealStatus,
  chats,
  userId,
  activeChat,
  onSelectChat,
}: DealChatListProps) {
  const { t } = useTranslation();

  return (
    <div 
      className="relative rounded-2xl overflow-hidden p-6"
      style={GLASS_STYLE}
    >
      {/* Фиолетовое свечение */}
      <div 
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.07) 0%, rgba(103, 0, 230, 0.02) 30%, transparent 60%)',
        }}
      />
      {/* Свечение по кругу */}
      <div 
        className="absolute inset-0 pointer-events-none rounded-2xl"
        style={{
          background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.05) 0%, transparent 70%)',
        }}
      />
      {/* Liquid glass эффект */}
      <div 
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'rgba(255, 255, 255, 0.08)',
          mixBlendMode: 'overlay',
        }}
      />

      <div className="relative z-10">
        <h3 className="text-lg font-semibold text-[var(--foreground)] mb-4">
          {t('points.chat')}s
        </h3>
        <div className="space-y-2">
          {chats.map((c) => {
            const counterpartUsername = deal.type === 'buy' ? c.sellerUsername : c.buyerUsername;
            const lastRead = deal.type === 'buy' ? c.lastReadByBuyer : c.lastReadBySeller;
            const hasUnread = lastRead 
              ? c.messages.some(m => 
                  !m.isSystem && 
                  m.senderId !== userId && 
                  new Date(m.createdAt) > new Date(lastRead || 0)
                )
              : c.messages.some(m => !m.isSystem && m.senderId !== userId);
            
            const hasImportantEvent = lastRead
              ? c.messages.some(m => {
                  if (!m.isSystem) return false;
                  const isReadyMessage = m.text && (
                    m.text.includes('готов к сделке') || 
                    m.text.includes('ready for deal') ||
                    m.text.includes('перевел деньги') ||
                    m.text.includes('transferred money') ||
                    m.text.includes('перевел поинтсы') ||
                    m.text.includes('transferred points')
                  );
                  const isMoneyTransferred = m.moneyTransferred === true;
                  return (isReadyMessage || isMoneyTransferred) && new Date(m.createdAt) > new Date(lastRead || 0);
                })
              : c.messages.some(m => {
                  if (!m.isSystem) return false;
                  const isReadyMessage = m.text && (
                    m.text.includes('готов к сделке') || 
                    m.text.includes('ready for deal') ||
                    m.text.includes('перевел деньги') ||
                    m.text.includes('transferred money') ||
                    m.text.includes('перевел поинтсы') ||
                    m.text.includes('transferred points')
                  );
                  return isReadyMessage || m.moneyTransferred === true;
                });
            
            const isActiveChat = c.status === 'in_progress' && c.buyerReady && c.sellerReady;
            const isThisChatParticipant = String(c.buyerId) === String(userId) || String(c.sellerId) === String(userId);
            const isReadOnlyListItem = Boolean(activeChat && !isActiveChat && !isThisChatParticipant);
            
            return (
              <button
                key={c.id}
                onClick={() => onSelectChat(c)}
                className={`w-full text-left p-3 rounded-xl border transition-all relative ${
                  isReadOnlyListItem ? 'opacity-70' : ''
                }`}
                style={{
                  backgroundColor: c.status === 'blocked' && dealStatus !== 'completed'
                    ? 'rgba(239, 68, 68, 0.1)'
                    : c.status === 'blocked' && dealStatus === 'completed'
                    ? 'rgba(34, 197, 94, 0.1)'
                    : c.status === 'in_progress'
                    ? 'rgba(34, 197, 94, 0.1)'
                    : 'rgba(255, 255, 255, 0.03)',
                  border: c.status === 'blocked' && dealStatus !== 'completed'
                    ? '1px solid rgba(239, 68, 68, 0.3)'
                    : c.status === 'blocked' && dealStatus === 'completed'
                    ? '1px solid rgba(34, 197, 94, 0.3)'
                    : c.status === 'in_progress'
                    ? '1px solid rgba(34, 197, 94, 0.3)'
                    : '1px solid rgba(255, 255, 255, 0.15)',
                }}
                {...glassButtonHandlers}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[var(--foreground)]">
                      @{counterpartUsername}
                    </span>
                    {hasUnread && <DotIndicator color="#a855f7" hasGlow />}
                    {hasImportantEvent && <DotIndicator color="#ef4444" hasGlow />}
                  </div>
                  <div className="flex items-center gap-2">
                    {c.status === 'blocked' && dealStatus !== 'completed' && (
                      <span className="text-xs text-red-400">
                        {deal.type === 'buy' 
                          ? t('points.buyerChoseAnother') || 'Покупатель выбрал другого продавца'
                          : t('points.sellerChoseAnother')}
                      </span>
                    )}
                    {c.status === 'blocked' && dealStatus === 'completed' && (
                      <span className="text-xs text-green-400">{t('points.dealCompleted')}</span>
                    )}
                    {c.status === 'in_progress' && (
                      <span className="text-xs text-green-400">{t('points.dealStarted')}</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
