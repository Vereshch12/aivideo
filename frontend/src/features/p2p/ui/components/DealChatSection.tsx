'use client';

import { useRef, useEffect, useState } from 'react';
import { useTranslation, type TranslationKey } from '@/shared/hooks/useTranslation';
import { P2PDeal, P2PChat, P2PMessage } from '../../types';
import { formatBalance } from '@/shared/utils/formatBalance';
import { Avatar } from '@/shared/ui/avatar';
import { formatDistanceToNow } from 'date-fns';
import Link from 'next/link';
import { PaperAirplaneIcon } from '@heroicons/react/24/solid';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { createPortal } from 'react-dom';
import { XMarkIcon } from '@heroicons/react/24/outline';

interface DealChatSectionProps {
  deal: P2PDeal;
  dealStatus: 'trading' | 'in_progress' | 'completed' | 'cancelled';
  chat: P2PChat;
  userId: string;
  isSeller: boolean;
  isBuyer: boolean;
  isChatParticipant: boolean;
  shouldBlockChat: boolean;
  shouldHideChat: boolean;
  isReadOnlyChat: boolean;
  bothReady: boolean;
  dealInProgress: boolean;
  dealCompleted: boolean;
  moneyTransferred: boolean;
  transferringPoints: boolean;
  messageText: string;
  sendingMessage: boolean;
  transferAmount: number | null;
  transferQuantity: number | null;
  onMessageTextChange: (text: string) => void;
  onSendMessage: () => void;
  onReadyForDeal: () => void;
  onMoneyTransferred: () => void;
  onTransferPoints: () => void;
  onTransferAmountChange: (amount: number) => void;
  onTransferQuantityChange: (quantity: number) => void;
}

const MATTE_PANEL_STYLE = {
  backgroundColor: 'rgba(0, 0, 0, 0.08)',
  border: '1px solid rgba(103, 0, 230, 0.2)',
  backdropFilter: 'blur(30px) saturate(180%)',
  WebkitBackdropFilter: 'blur(30px) saturate(180%)',
  boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 15px rgba(103, 0, 230, 0.08), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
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

export function DealChatSection({
  deal,
  dealStatus,
  chat,
  userId,
  isSeller,
  isBuyer,
  isChatParticipant,
  shouldBlockChat,
  shouldHideChat,
  isReadOnlyChat,
  bothReady,
  dealInProgress,
  dealCompleted,
  moneyTransferred,
  transferringPoints,
  messageText,
  sendingMessage,
  transferAmount,
  transferQuantity,
  onMessageTextChange,
  onSendMessage,
  onReadyForDeal,
  onMoneyTransferred,
  onTransferPoints,
  onTransferAmountChange,
  onTransferQuantityChange,
}: DealChatSectionProps) {
  const { t } = useTranslation();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevMessageCountRef = useRef(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [textareaHeight, setTextareaHeight] = useState(40);
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const otherUsername = isSeller ? chat.buyerUsername : chat.sellerUsername;
  const otherProfileUrl = otherUsername ? `/profile/${otherUsername}` : '#';
  const allReviewsUrl = otherUsername ? `/profile/${otherUsername}?tab=p2pStats&subTab=reviews` : '#';

  const handleSend = () => {
    if (!messageText.trim() || sendingMessage || isReadOnlyChat) return;
    onSendMessage();
    setTimeout(() => textareaRef.current?.focus(), 50);
  };

  useEffect(() => {
    if (chat && chat.messages.length > prevMessageCountRef.current) {
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
      prevMessageCountRef.current = chat.messages.length;
    } else if (chat) {
      prevMessageCountRef.current = chat.messages.length;
    }
  }, [chat?.messages.length]);

  // Автоматическое изменение высоты textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = '40px';
      const scrollHeight = textareaRef.current.scrollHeight;
      const newHeight = Math.min(Math.max(40, scrollHeight), 120);
      setTextareaHeight(newHeight);
      textareaRef.current.style.height = `${newHeight}px`;
    }
  }, [messageText]);

  if (shouldHideChat) {
    return null;
  }

  return (
    <div 
      className="relative rounded-2xl overflow-hidden flex flex-col"
      style={{
        ...MATTE_PANEL_STYLE,
        height: '600px',
      }}
    >
      <div 
        className="absolute inset-0 pointer-events-none rounded-2xl"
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

      <div className="relative z-10 flex flex-col h-full">
        {/* Header */}
        <div className="p-4 border-b border-[var(--border-color)]/30">
          <div className="grid grid-cols-[auto_1fr_auto] gap-x-3 gap-y-0.5 items-center">
            <Link 
              href={otherProfileUrl}
              className="hover:opacity-80 transition-opacity flex-shrink-0 self-start"
            >
              <Avatar
                avatarUrl={undefined}
                username={otherUsername}
                size="sm"
              />
            </Link>
            <div className="min-w-0 flex flex-col gap-0">
              <h3 className="font-semibold text-[var(--foreground)]">
                <Link 
                  href={otherProfileUrl}
                  className="hover:text-primary-400 transition-colors"
                >
                  @{otherUsername || '—'}
                </Link>
              </h3>
              <Link
                href={allReviewsUrl}
                className="text-[11px] font-medium underline self-start transition-all hover:opacity-90 lowercase"
                style={{
                  textDecoration: 'underline',
                  textDecorationColor: 'rgba(255, 255, 255, 0.9)',
                  textDecorationThickness: '2px',
                }}
              >
                {t('points.allUserReviews').toLowerCase()}
              </Link>
              {dealCompleted && (
                <span className="text-sm text-green-400 mt-0.5">
                  {t('points.dealCompleted')}
                </span>
              )}
            </div>
            <div className="flex items-center flex-shrink-0 justify-end self-start">
              <button
                type="button"
                onClick={() => setDisclaimerOpen(true)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-red-400 hover:text-red-300 transition-all duration-200"
                style={{
                  boxShadow: '0 0 12px rgba(239, 68, 68, 0.45)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                }}
                aria-label="Disclaimer"
              >
                <ExclamationTriangleIcon className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {chat.messages.map((message: P2PMessage, idx: number) => {
            if (message.isSystem) {
              // Бэкенд всегда шлёт русский текст — определяем тип и username для локализации
              const detectSystemMessage = (text: string): { type: string; username?: string } | null => {
                const trim = text.trim();
                const buyerReady = /^Покупатель\s+(\S+)\s+готов к сделке$/.exec(trim);
                if (buyerReady) return { type: 'buyerReady', username: buyerReady[1] };
                const sellerReady = /^Продавец\s+(\S+)\s+готов к сделке$/.exec(trim);
                if (sellerReady) return { type: 'sellerReady', username: sellerReady[1] };
                if (/^Сделка открыта\.\s*Ожидание перевода денег от покупателя\.?$/.test(trim)) return { type: 'dealStarted' };
                if (/^Покупатель выбрал другого продавца\.?$/.test(trim)) return { type: 'creatorChoseOtherBuyer' };
                if (/^Продавец выбрал другого покупателя\.?$/.test(trim)) return { type: 'creatorChoseOtherSeller' };
                const moneyTr = /^Покупатель\s+(\S+)\s+перевел деньги$/.exec(trim);
                if (moneyTr) return { type: 'moneyTransferred', username: moneyTr[1] };
                const pointsTr = /^Продавец\s+(\S+)\s+перевел поинтсы?\.\s*Сделка завершена\.?$/.exec(trim);
                if (pointsTr) return { type: 'pointsTransferred', username: pointsTr[1] };
                if (/^Ожидание перевода поинтов от продавца\.?$/.test(trim)) return { type: 'waitingForSellerPoints' };
                return null;
              };

              const detected = detectSystemMessage(message.text);
              const key = detected ? `points.chatSystem.${detected.type}` : null;
              const hasUsername = detected?.username != null;

              let content: React.ReactNode;
              if (key && hasUsername && detected!.username) {
                const username = detected!.username;
                const formatted = t(key as TranslationKey, { username });
                const parts = formatted.split(username);
                content = (
                  <>
                    {parts[0]}
                    <Link href={`/profile/${username}`} className="font-medium text-primary-400 hover:text-primary-300 transition-colors">
                      {username}
                    </Link>
                    {parts.slice(1).join(username)}
                  </>
                );
              } else if (key) {
                content = t(key as TranslationKey);
              } else {
                content = message.text;
              }

              return (
                <div key={message.id} className="flex justify-center">
                  <div
                    className="max-w-[80%] rounded-xl p-2 text-center"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.15)',
                      border: '1px solid rgba(255, 255, 255, 0.25)',
                    }}
                  >
                    <div className="text-xs text-[var(--text-secondary)]">{content}</div>
                  </div>
                </div>
              );
            }
            const isOwnMessage = message.senderId === userId;
            const bubbleColor = isOwnMessage ? 'rgba(139, 92, 246, 0.92)' : 'rgba(120, 120, 120, 0.42)';
            const tailBottom = 6;
            let nextSameSender = false;
            for (let i = idx + 1; i < chat.messages.length; i++) {
              const m = chat.messages[i];
              if (!m.isSystem) {
                nextSameSender = m.senderId === message.senderId;
                break;
              }
            }
            const showTail = !nextSameSender;
            const tailW = 8;
            const tailH = 14;
            const tailOverlap = 2;
            const tailPath = 'M 0 0 Q 3 3.5 8 7 L 0 14 Z';
            return (
              <div
                key={message.id}
                className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'} mb-2`}
              >
                <div className={`${isOwnMessage ? 'max-w-[66%]' : 'max-w-[80%]'} relative flex`}>
                  {!isOwnMessage && showTail && (
                    <svg
                      className="absolute flex-shrink-0"
                      width={tailW}
                      height={tailH}
                      viewBox="0 0 8 14"
                      style={{ left: -tailW + tailOverlap, bottom: tailBottom, transform: 'scaleX(-1)' }}
                    >
                      <path d={tailPath} fill={bubbleColor} />
                    </svg>
                  )}
                  <div
                    className={`rounded-2xl p-3 flex-1 min-w-0 ${isOwnMessage && showTail ? 'rounded-br-lg' : ''} ${!isOwnMessage && showTail ? 'rounded-bl-lg' : ''} ${isOwnMessage ? 'text-white' : 'text-[var(--foreground)]'}`}
                    style={{
                      backgroundColor: bubbleColor,
                      border: 'none',
                    }}
                  >
                    <p className="text-sm break-words leading-relaxed">{message.text}</p>
                  </div>
                  {isOwnMessage && showTail && (
                    <svg
                      className="absolute flex-shrink-0"
                      width={tailW}
                      height={tailH}
                      viewBox="0 0 8 14"
                      style={{ right: -tailW + tailOverlap, bottom: tailBottom }}
                    >
                      <path d={tailPath} fill={bubbleColor} />
                    </svg>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        {!isReadOnlyChat && (
          <div className="p-4 border-t border-[var(--border-color)]/30">
            <div className="flex gap-2 items-end">
              <textarea
                ref={textareaRef}
                value={messageText}
                onChange={(e) => {
                  onMessageTextChange(e.target.value);
                  e.target.style.height = '40px';
                  const scrollHeight = e.target.scrollHeight;
                  const newHeight = Math.min(Math.max(40, scrollHeight), 120);
                  setTextareaHeight(newHeight);
                  e.target.style.height = `${newHeight}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.ctrlKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={t('points.typeMessage') || t('points.chat')}
                className="flex-1 px-4 py-2 rounded-xl text-[var(--foreground)] placeholder-[var(--text-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-primary-500/50 resize-none leading-relaxed"
                style={{
                  height: `${textareaHeight}px`,
                  minHeight: '40px',
                  maxHeight: '120px',
                  backgroundColor: 'rgba(255, 255, 255, 0.15)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  overflowY: 'auto',
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                }}
                disabled={sendingMessage || isReadOnlyChat}
              />
              <button
                type="button"
                onClick={handleSend}
                disabled={!messageText.trim() || sendingMessage || isReadOnlyChat}
                className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-2xl disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:scale-105 active:scale-95 disabled:hover:scale-100 xl:w-10 xl:h-10"
                style={{
                  touchAction: 'manipulation',
                  backgroundColor: 'transparent',
                  border: '1px solid rgba(103, 0, 230, 0.4)',
                  backdropFilter: 'blur(2px)',
                  WebkitBackdropFilter: 'blur(2px)',
                  boxShadow: '0 2px 8px rgba(103, 0, 230, 0.2), inset 0 1px 2px rgba(103, 0, 230, 0.1)',
                }}
                onMouseEnter={(e) => {
                  if (!e.currentTarget.disabled) {
                    e.currentTarget.style.borderColor = 'rgba(103, 0, 230, 0.6)';
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(103, 0, 230, 0.3), inset 0 1px 2px rgba(103, 0, 230, 0.15)';
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(103, 0, 230, 0.4)';
                  e.currentTarget.style.boxShadow = '0 2px 8px rgba(103, 0, 230, 0.2), inset 0 1px 2px rgba(103, 0, 230, 0.1)';
                }}
              >
                <PaperAirplaneIcon className="w-5 h-5 text-white" />
              </button>
            </div>
          </div>
        )}
        
        {isReadOnlyChat && !shouldBlockChat && (
          <div className="p-4 border-t border-[var(--border-color)]/30">
            <p className="text-sm text-center text-[var(--text-secondary)]">
              {t('points.chatBlocked') || 'Chat is blocked'}
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="p-4 border-t border-[var(--border-color)]/30 space-y-2">
          {!bothReady && !dealInProgress && !shouldBlockChat && (
            <>
              {((isBuyer && chat.buyerReady) || (isSeller && chat.sellerReady)) && (
                <div className="text-sm text-[var(--text-secondary)] text-center mb-2">
                  {isBuyer && chat.buyerReady 
                    ? (t('points.waitingForSeller') || 'Ожидаем пока готов будет продавец')
                    : (t('points.waitingForBuyer') || 'Ожидаем пока готов будет покупатель')}
                </div>
              )}
              <button
                onClick={onReadyForDeal}
                disabled={(isBuyer && chat.buyerReady) || (isSeller && chat.sellerReady)}
                className="w-full px-4 py-2.5 rounded-xl text-white disabled:opacity-50 disabled:cursor-not-allowed transition-all hover:scale-105 active:scale-90 font-medium"
                style={{
                  backgroundColor: 'rgba(34, 197, 94, 0.3)',
                  border: '1px solid rgba(34, 197, 94, 0.4)',
                }}
                {...glassButtonHandlers}
              >
                {t('points.readyForDeal')}
              </button>
            </>
          )}

          {bothReady && dealInProgress && !dealCompleted && !shouldBlockChat && (
            <div className="text-sm text-green-400 text-center">
              {t('points.dealStarted')}
            </div>
          )}

          {dealInProgress && isBuyer && !isSeller && !moneyTransferred && !shouldBlockChat && (
            <div className="space-y-2">
              <div className="text-sm text-[var(--text-secondary)] text-center mb-2">
                {t('points.transferMoneyInstruction')}
                <p className="text-xs mt-1">
                  {t('points.amountCanBeChanged')}
                </p>
              </div>
              <div className="relative mb-2">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]">$</span>
                <input
                  type="number"
                  step="0.000001"
                  min="0"
                  value={transferAmount === null || transferAmount === 0 ? '' : transferAmount}
                  onChange={(e) => {
                    if (e.target.value === '') {
                      onTransferAmountChange(null as any);
                    } else {
                      const value = parseFloat(e.target.value);
                      if (!isNaN(value) && value > 0) {
                        onTransferAmountChange(value);
                      }
                    }
                  }}
                  onBlur={(e) => {
                    if (e.target.value === '' || parseFloat(e.target.value) === 0 || isNaN(parseFloat(e.target.value))) {
                      onTransferAmountChange(deal.price * deal.quantity);
                    }
                  }}
                  className="w-full pl-8 pr-4 py-2 rounded-xl text-sm text-[var(--foreground)] text-center focus:outline-none focus:ring-2 focus:ring-primary-500/50"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.15)',
                    border: '1px solid rgba(103, 0, 230, 0.4)',
                    backdropFilter: 'blur(10px)',
                    WebkitBackdropFilter: 'blur(10px)',
                  }}
                />
                <div 
                  className="absolute inset-0 pointer-events-none rounded-xl"
                  style={{
                    background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.1) 0%, transparent 70%)',
                  }}
                />
              </div>
              <button
                onClick={onMoneyTransferred}
                className="w-full px-4 py-2.5 rounded-xl text-[var(--text-on-primary)] transition-all hover:scale-105 active:scale-90 font-medium"
                style={{
                  backgroundColor: 'rgba(59, 130, 246, 0.3)',
                  border: '1px solid rgba(59, 130, 246, 0.4)',
                }}
                {...glassButtonHandlers}
              >
                {t('points.confirmMoneyTransfer')}
              </button>
            </div>
          )}

          {dealInProgress && isSeller && !isBuyer && moneyTransferred && !shouldBlockChat && (
            <div className="space-y-2">
              <div className="text-sm text-green-400 text-center mb-2">
                {t('points.moneyReceived')}
                <p className="text-xs mt-1 text-[var(--text-secondary)]">
                  {t('points.quantityCanBeChanged')}
                </p>
              </div>
              <div className="relative mb-2">
                <input
                  type="number"
                  step="0.000001"
                  min="0.000001"
                  value={transferQuantity === null || transferQuantity === 0 ? '' : transferQuantity}
                  onChange={(e) => {
                    if (e.target.value === '') {
                      onTransferQuantityChange(null as any);
                    } else {
                      const value = parseFloat(e.target.value);
                      if (!isNaN(value) && value > 0) {
                        onTransferQuantityChange(value);
                      }
                    }
                  }}
                  onBlur={(e) => {
                    if (e.target.value === '' || parseFloat(e.target.value) === 0 || isNaN(parseFloat(e.target.value))) {
                      onTransferQuantityChange(deal.quantity);
                    }
                  }}
                  className="w-full px-4 py-2 rounded-xl text-sm text-[var(--foreground)] text-center focus:outline-none focus:ring-2 focus:ring-primary-500/50"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.15)',
                    border: '1px solid rgba(103, 0, 230, 0.4)',
                    backdropFilter: 'blur(10px)',
                    WebkitBackdropFilter: 'blur(10px)',
                  }}
                />
                <div 
                  className="absolute inset-0 pointer-events-none rounded-xl"
                  style={{
                    background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.1) 0%, transparent 70%)',
                  }}
                />
              </div>
              <button
                onClick={onTransferPoints}
                disabled={transferringPoints || chat.status === 'completed'}
                className="w-full px-4 py-2.5 rounded-xl text-[var(--text-on-primary)] disabled:opacity-50 disabled:cursor-not-allowed transition-all hover:scale-105 active:scale-90 font-medium"
                style={{
                  backgroundColor: 'rgba(34, 197, 94, 0.3)',
                  border: '1px solid rgba(34, 197, 94, 0.4)',
                }}
                {...glassButtonHandlers}
              >
                {transferringPoints ? t('common.loading') || 'Загрузка...' : t('points.transferPoints')}
              </button>
            </div>
          )}

          {dealInProgress && isSeller && !isBuyer && !moneyTransferred && !shouldBlockChat && (
            <div className="text-sm text-[var(--text-secondary)] text-center">
              {t('points.waitingForMoney')}
            </div>
          )}
          
          {shouldBlockChat && (
            <div className="text-sm text-[var(--text-secondary)] text-center">
              {dealStatus === 'completed' 
                ? (t('points.chatBlocked') || 'Chat is blocked')
                : (t('points.dealInProgress') || 'This deal is in progress. Actions are only available to active deal participants.')}
            </div>
          )}
        </div>
      </div>

      {disclaimerOpen && typeof window !== 'undefined' && createPortal(
        <div
          className="fixed z-[9999] inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setDisclaimerOpen(false)}
        >
          <div
            className="relative w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto rounded-2xl p-8 outline-none animate-in zoom-in-95 duration-200"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              backdropFilter: 'blur(30px) saturate(180%)',
              WebkitBackdropFilter: 'blur(30px) saturate(180%)',
              boxShadow: '0 4px 30px rgba(0,0,0,0.02), 0 0 20px rgba(239, 68, 68, 0.25), inset 0 0 0 1px rgba(239, 68, 68, 0.15)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute inset-0 pointer-events-none rounded-2xl" style={{ background: 'radial-gradient(circle at 50% 20%, rgba(239, 68, 68, 0.15) 0%, rgba(239, 68, 68, 0.04) 40%, transparent 70%)' }} />
            <div className="absolute inset-0 pointer-events-none rounded-2xl" style={{ background: 'rgba(255, 255, 255, 0.06)', mixBlendMode: 'overlay' }} />
            <div className="relative z-10">
              <p className="text-sm text-white/90 leading-relaxed mb-6">
                {t('points.p2pDisclaimer')}
              </p>
              <button
                onClick={() => setDisclaimerOpen(false)}
                className="w-full py-2.5 rounded-xl text-sm font-medium text-white border border-red-400/50 hover:bg-red-500/20 transition-colors"
                style={{ boxShadow: '0 0 12px rgba(239, 68, 68, 0.3)' }}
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
