'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { useRouter } from 'next/navigation';
import { p2pService } from '../api/p2pService';
import { P2PDeal } from '../types';
import { DealsList } from './DealsList';
import { ReviewsSectionWithFilters } from './ReviewsSectionWithFilters';

export type P2PStatsSubTab = 'statistics' | 'deals' | 'reviews';

const glassCardStyle = {
  backgroundColor: 'rgba(255, 255, 255, 0.06)',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  backdropFilter: 'blur(12px)',
  WebkitBackdropFilter: 'blur(12px)',
  boxShadow: 'none',
} as const;

interface P2PStatsSectionProps {
  userId: string;
  isOwnProfile?: boolean;
  initialSubTab?: P2PStatsSubTab;
}

const SUB_TABS: P2PStatsSubTab[] = ['statistics', 'deals', 'reviews'];

export function P2PStatsSection({ userId, isOwnProfile = false, initialSubTab }: P2PStatsSectionProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [subTab, setSubTab] = useState<P2PStatsSubTab>(initialSubTab ?? 'statistics');
  const [deals, setDeals] = useState<P2PDeal[]>([]);
  const [dealsLoading, setDealsLoading] = useState(false);

  useEffect(() => {
    if (initialSubTab && SUB_TABS.includes(initialSubTab)) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const loadDeals = useCallback(async () => {
    setDealsLoading(true);
    try {
      if (isOwnProfile) {
        const response = await p2pService.getDeals('my');
        if (response.success && response.deals) {
          const completed = response.deals
            .filter((d) => d.status === 'completed')
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          setDeals(completed);
        } else {
          setDeals([]);
        }
      } else {
        const response = await p2pService.getCompletedDealsByUser(userId);
        if (response.success && response.deals) {
          setDeals(response.deals.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
        } else {
          setDeals([]);
        }
      }
    } catch {
      setDeals([]);
    } finally {
      setDealsLoading(false);
    }
  }, [userId, isOwnProfile]);

  useEffect(() => {
    if (subTab === 'deals') {
      loadDeals();
    }
  }, [subTab, loadDeals]);

  const handleDealSelect = (deal: P2PDeal) => {
    router.push(`/points/p2p/${deal.id}`);
  };

  const subTabLabels: Record<P2PStatsSubTab, string> = {
    statistics: t('profile.p2pStatsStatistics'),
    deals: t('profile.p2pStatsDeals'),
    reviews: t('profile.p2pStatsReviews'),
  };

  return (
    <div className="space-y-6">
      {/* Sub-tabs */}
      <div className="flex gap-2 mb-4 overflow-x-auto pb-2 scrollbar-hide">
        {SUB_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setSubTab(tab)}
            className="flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 shrink-0"
            style={{
              ...glassCardStyle,
              ...(subTab === tab
                ? {
                    border: '1px solid rgba(103, 0, 230, 0.6)',
                    background: 'rgba(103, 0, 230, 0.12)',
                    boxShadow: '0 0 14px rgba(103, 0, 230, 0.5), inset 0 0 10px rgba(103, 0, 230, 0.12)',
                  }
                : {}),
            }}
          >
            <span className={`text-sm font-medium ${subTab === tab ? 'text-white' : 'text-white/80'}`}>
              {subTabLabels[tab]}
            </span>
          </button>
        ))}
      </div>

      {subTab === 'statistics' && (
        <div className="rounded-2xl p-8 text-center" style={glassCardStyle}>
          <p className="text-white/70 text-lg">{t('profile.comingSoon')}</p>
        </div>
      )}

      {subTab === 'deals' && (
        <DealsList
          deals={deals}
          loading={dealsLoading}
          onDealSelect={handleDealSelect}
          activeTab="my"
          userId={userId}
        />
      )}

      {subTab === 'reviews' && (
        <ReviewsSectionWithFilters userId={userId} isOwnProfile={isOwnProfile} />
      )}
    </div>
  );
}
