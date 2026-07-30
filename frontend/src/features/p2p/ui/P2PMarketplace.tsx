'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import React from 'react';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { usePointsStore } from '@/features/points/model/usePointsStore';
import { useSearch } from '@/features/search/context/SearchContext';
import { CreateDealForm } from './CreateDealForm';
import { DealsList } from './DealsList';
import { P2PDeal } from '../types';
import { p2pService } from '../api/p2pService';
import { getSocket } from '@/shared/api/socket';
import { P2PHelpPopup } from './P2PHelpPopup';
import { InfiniteScrollTrigger } from '@/shared/ui/InfiniteScrollTrigger';
import toast from 'react-hot-toast';

const DEALS_PAGE_SIZE = 10;
type TabType = 'buy' | 'sell' | 'my' | 'active';

const GLASS = {
  backgroundColor: 'transparent',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  backdropFilter: 'blur(2px)',
  WebkitBackdropFilter: 'blur(2px)',
  boxShadow: 'none',
};

const glassHandlers = {
  onMouseDown: (e: React.MouseEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onMouseUp: (e: React.MouseEvent) => {
    const el = e.currentTarget as HTMLElement;
    setTimeout(() => { el.style.boxShadow = 'none'; }, 1000);
  },
  onTouchStart: (e: React.TouchEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onTouchEnd: (e: React.TouchEvent) => {
    const el = e.currentTarget as HTMLElement;
    setTimeout(() => { el.style.boxShadow = 'none'; }, 1000);
  },
};

export function P2PMarketplace() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const { balance } = usePointsStore();
  const { isSearchOpen } = useSearch();
  const [activeTab, setActiveTab] = useState<TabType>('buy');
  const [showCreateForm, setShowCreateForm] = useState(false);
  
  // Синхронизируем ref с состоянием
  useEffect(() => {
    showCreateFormRef.current = showCreateForm;
  }, [showCreateForm]);
  const [deals, setDeals] = useState<P2PDeal[]>([]);
  const [loading, setLoading] = useState(false);
  const [displayedCount, setDisplayedCount] = useState(DEALS_PAGE_SIZE);
  const isLoadingRef = useRef(false);
  const showCreateFormRef = useRef(false);

  const tabs: { id: TabType; label: string }[] = [
    { id: 'buy', label: t('points.buy') },
    { id: 'sell', label: t('points.sell') },
    { id: 'my', label: t('points.myDeals') },
    { id: 'active', label: t('points.activeAndCompleted') },
  ];

  const loadDeals = useCallback(async () => {
    if (isLoadingRef.current) return; // Предотвращаем параллельные загрузки
    isLoadingRef.current = true;
    setLoading(true);
    try {
      let newDeals: P2PDeal[] = [];
      if (activeTab === 'active') {
        const response = await p2pService.getDeals('active');
        if (response.success && response.deals) {
          newDeals = response.deals.sort((a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        } else {
          toast.error(response.error || t('points.transferFailed'));
        }
      } else {
        const response = await p2pService.getDeals(activeTab);
        if (response.success && response.deals) {
          newDeals = response.deals.sort((a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        } else {
          toast.error(response.error || t('points.transferFailed'));
        }
      }
      setDeals(prevDeals => {
        const indicatorMap = new Map<string, { hasUnreadMessages: boolean; hasImportantEvent: boolean }>();
        prevDeals.forEach(deal => {
          if (deal.hasUnreadMessages || deal.hasImportantEvent) {
            indicatorMap.set(deal.id, {
              hasUnreadMessages: deal.hasUnreadMessages || false,
              hasImportantEvent: deal.hasImportantEvent || false,
            });
          }
        });
        return newDeals.map(deal => {
          const saved = indicatorMap.get(deal.id);
          if (saved) {
            return {
              ...deal,
              hasUnreadMessages: deal.hasUnreadMessages || saved.hasUnreadMessages,
              hasImportantEvent: deal.hasImportantEvent || saved.hasImportantEvent,
            };
          }
          return deal;
        });
      });
    } catch (err: any) {
      toast.error(err?.message || t('points.transferFailed'));
    } finally {
      isLoadingRef.current = false;
      setLoading(false);
    }
  }, [activeTab, t]);

  // Загружаем сделки при изменении таба
  useEffect(() => {
    if (!isLoadingRef.current) {
      loadDeals();
      setDisplayedCount(DEALS_PAGE_SIZE);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useEffect(() => {
    if (!user?.id) return;
    const socket = getSocket();
    let dealsListUpdateTimeout: NodeJS.Timeout | null = null;

    const handleDealStatusUpdated = (data: { dealId: string; status: string; buyerId?: string; sellerId?: string }) => {
      if ((data.status === 'in_progress' || data.status === 'completed') && (activeTab === 'buy' || activeTab === 'sell')) {
        setDeals(prev => prev.filter(d => d.id !== data.dealId));
      } else if (data.status === 'trading' && activeTab === 'active') {
        setDeals(prev => prev.filter(d => d.id !== data.dealId));
      } else if ((data.status === 'in_progress' || data.status === 'completed') && activeTab === 'active') {
        setDeals(prev => {
          if (prev.some(d => d.id === data.dealId)) return prev;
          p2pService.getDeal(data.dealId).then(res => {
            if (res.success && res.deal) {
              setDeals(p => (p.some(d => d.id === data.dealId) ? p : [res.deal!, ...p]));
            }
          }).catch(() => {});
          return prev;
        });
      } else {
        setDeals(prev =>
          prev.map(d =>
            d.id === data.dealId
              ? { ...d, status: data.status as P2PDeal['status'], buyerId: data.buyerId || d.buyerId, sellerId: data.sellerId || d.sellerId }
              : d
          )
        );
      }
    };

    const handleDealsListUpdated = () => {
      // Debounce: перезагружаем только если не идет уже загрузка и прошло достаточно времени
      if (dealsListUpdateTimeout) {
        clearTimeout(dealsListUpdateTimeout);
      }
      dealsListUpdateTimeout = setTimeout(() => {
        if (!isLoadingRef.current) {
          loadDeals();
        }
      }, 500); // 500ms debounce
    };
    const handleChatUpdate = (data: { chatId: string; chat: any; dealId?: string }) => {
      if (data.dealId && user?.id) {
        setDeals(prev =>
          prev.map(deal => {
            if (deal.id !== data.dealId) return deal;
            const isParticipant = String(deal.buyerId || '') === String(user.id) || String(deal.sellerId || '') === String(user.id);
            if (!isParticipant) return deal;
            return { ...deal, hasUnreadMessages: true, hasImportantEvent: true };
          })
        );
      }
    };

    const handleNewMessage = (data: { chatId: string; message: any; chat: any; dealId?: string }) => {
      if (!user?.id || !data.dealId) return;
      setDeals(prev =>
        prev.map(deal => {
          if (deal.id !== data.dealId) return deal;
          const isParticipant = String(deal.buyerId || '') === String(user.id) || String(deal.sellerId || '') === String(user.id);
          if (!isParticipant) return deal;
          const fromOther = data.message && String(data.message.senderId) !== String(user.id);
          return { ...deal, hasUnreadMessages: fromOther ? true : deal.hasUnreadMessages };
        })
      );
    };

    const handleDealUnreadUpdated = (data: { dealId: string; participantIds?: string[] }) => {
      if (!user?.id) return;
      if (data.participantIds?.length && !data.participantIds.map(String).includes(String(user.id))) return;
      setDeals(prev =>
        prev.map(deal => {
          if (deal.id !== data.dealId) return deal;
          const isParticipant = String(deal.buyerId || '') === String(user.id) || String(deal.sellerId || '') === String(user.id);
          if (!isParticipant) return deal;
          return { ...deal, hasUnreadMessages: true };
        })
      );
    };

    socket.on('deals_list_updated', handleDealsListUpdated);
    socket.on('chat_updated', handleChatUpdate);
    socket.on('deal_unread_updated', handleDealUnreadUpdated);
    socket.on('deal_status_updated', handleDealStatusUpdated);
    socket.on('new_message', handleNewMessage);
    return () => {
      if (dealsListUpdateTimeout) {
        clearTimeout(dealsListUpdateTimeout);
      }
      socket.off('deals_list_updated', handleDealsListUpdated);
      socket.off('chat_updated', handleChatUpdate);
      socket.off('deal_unread_updated', handleDealUnreadUpdated);
      socket.off('deal_status_updated', handleDealStatusUpdated);
      socket.off('new_message', handleNewMessage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, activeTab]);

  const handleCreateDeal = async (dealData: any) => {
    try {
      const response = await p2pService.createDeal(dealData);
      if (response.success && response.deal) {
        setShowCreateForm(false);
        loadDeals();
      } else {
        if (response.error === 'DEAL_LIMIT_HOUR' || response.error === 'DEAL_LIMIT_DAY' || response.errorData) {
          const error = new Error(response.error || 'DEAL_LIMIT_ERROR');
          (error as any).response = { data: response.errorData || { error: response.error } };
          throw error;
        }
        toast.error(response.error || t('points.dealCreationFailed'));
      }
    } catch (err: any) {
      if (err?.response?.data?.error === 'DEAL_LIMIT_HOUR' || err?.response?.data?.error === 'DEAL_LIMIT_DAY') throw err;
      toast.error(err?.response?.data?.message || err?.message || t('points.dealCreationFailed'));
      throw err;
    }
  };

  const handleDealSelect = (deal: P2PDeal) => {
    window.location.href = `/points/p2p/${deal.id}`;
  };

  const displayedDeals = deals.slice(0, displayedCount);
  const hasMore = displayedCount < deals.length;
  const loadMore = () => setDisplayedCount(c => Math.min(c + DEALS_PAGE_SIZE, deals.length));

  return (
    <div className="space-y-2">
      {/* ? button и Tabs — на одном уровне */}
      <div className="flex items-center gap-2 xl:hidden mt-8">
        {/* Tabs — с одинаковым окаймлением для всех, равномерное распределение */}
        <div
          className="relative rounded-2xl overflow-hidden flex-1"
          style={{
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            backdropFilter: 'blur(4px)',
            padding: '4px',
          }}
        >
          <div 
            className="flex gap-1 items-center"
            style={{ 
              WebkitOverflowScrolling: 'touch',
            }}
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative rounded-xl text-xs font-medium transition-all flex-1 ${
                  activeTab === tab.id
                    ? 'text-white'
                    : 'text-white/60 hover:text-white/80'
                }`}
                style={{
                  height: '36px',
                  minWidth: 0,
                }}
              >
                {activeTab === tab.id && (
                  <>
                    {/* Прозрачный овал по контуру — одинаковый размер для всех */}
                    <div
                      className="absolute inset-0 rounded-xl"
                      style={{
                        border: '1px solid rgba(255, 255, 255, 0.3)',
                        background: 'rgba(255, 255, 255, 0.05)',
                      }}
                    />
                    {/* Эффект лупы (маленький) */}
                    <div
                      className="absolute inset-0 rounded-xl opacity-50"
                      style={{
                        background: 'radial-gradient(circle at center, rgba(103, 0, 230, 0.3) 0%, transparent 70%)',
                        filter: 'blur(2px)',
                      }}
                    />
                  </>
                )}
                {tab.id === 'active' ? (
                  <span className="relative z-10 px-1 flex flex-col items-center justify-center" style={{ fontSize: '10px', lineHeight: 1 }}>
                    <span>Active</span>
                    <span>&</span>
                    <span>Completed</span>
                  </span>
                ) : (
                  <span className="relative z-10 px-1 whitespace-nowrap overflow-hidden text-ellipsis block">{tab.label}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* ? button — квадратный с закругленными углами, той же высоты */}
        <P2PHelpPopup>
          <button
            type="button"
            className="rounded-xl flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-90 flex-shrink-0"
            style={{
              ...GLASS,
              width: '44px',
              height: '44px',
            }}
            {...glassHandlers}
          >
            <span className="text-white font-semibold text-lg">?</span>
          </button>
        </P2PHelpPopup>
      </div>

      {/* Desktop tabs + Create deal */}
      <div className="hidden xl:flex xl:items-center xl:justify-between xl:border-b xl:border-[var(--border-color)]">
        <div className="flex gap-4">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 font-medium transition-colors ${
                activeTab === tab.id ? 'text-primary-600 border-b-2 border-primary-600' : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setShowCreateForm(true)}
          className="px-4 py-2 rounded-xl font-medium text-white transition-all hover:scale-105 active:scale-95"
          style={{
            ...GLASS,
            boxShadow: '0 0 20px rgba(103, 0, 230, 0.3)',
          }}
        >
          {t('points.createDeal')}
        </button>
      </div>

      <DealsList
        deals={displayedDeals}
        loading={loading}
        onDealSelect={handleDealSelect}
        activeTab={activeTab}
        userId={user?.id || ''}
      />

      <InfiniteScrollTrigger
        hasMore={hasMore}
        isLoadingMore={false}
        onLoadMore={loadMore}
      />

      {showCreateForm && (
        <CreateDealForm
          balance={balance}
          onClose={() => setShowCreateForm(false)}
          onSubmit={handleCreateDeal}
          onError={() => {}}
        />
      )}

      {/* Create deal — fixed bottom center, glass с матовым фоном, улетает вниз при открытии поиска */}
      <button
        onClick={() => setShowCreateForm(true)}
        className={`fixed bottom-6 left-1/2 -translate-x-1/2 xl:hidden z-40 px-6 py-3 rounded-2xl font-medium text-white transition-all duration-300 hover:scale-105 active:scale-95 ${
          isSearchOpen ? 'opacity-0 translate-y-full pointer-events-none' : 'opacity-100 translate-y-0'
        }`}
        style={{
          ...GLASS,
          backgroundColor: 'rgba(255, 255, 255, 0.03)',
          boxShadow: '0 0 20px rgba(103, 0, 230, 0.3)',
        }}
      >
        {t('points.createDeal')}
      </button>
    </div>
  );
}
