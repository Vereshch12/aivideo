'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { p2pService } from '../api/p2pService';
import { Review } from '../types';
import { HandThumbUpIcon, HandThumbDownIcon, PencilIcon, TrashIcon, FunnelIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import Link from 'next/link';
import { InfiniteScrollTrigger } from '@/shared/ui/InfiniteScrollTrigger';

const REVIEWS_PAGE_SIZE = 15;

interface ReviewsSectionWithFiltersProps {
  userId: string;
  isOwnProfile?: boolean;
}

export function ReviewsSectionWithFilters({ userId, isOwnProfile = false }: ReviewsSectionWithFiltersProps) {
  const { t } = useTranslation();
  const [filterPositive, setFilterPositive] = useState(true);
  const [filterNegative, setFilterNegative] = useState(true);
  const [filterReceived, setFilterReceived] = useState(true);
  const [filterSent, setFilterSent] = useState(true);
  const [receivedReviews, setReceivedReviews] = useState<Review[]>([]);
  const [sentReviews, setSentReviews] = useState<Review[]>([]);
  const [receivedSkip, setReceivedSkip] = useState(0);
  const [sentSkip, setSentSkip] = useState(0);
  const [receivedHasMore, setReceivedHasMore] = useState(true);
  const [sentHasMore, setSentHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [editingReview, setEditingReview] = useState<string | null>(null);
  const [editRating, setEditRating] = useState<'positive' | 'negative' | null>(null);
  const [editComment, setEditComment] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const receivedSkipRef = useRef(0);
  const sentSkipRef = useRef(0);
  receivedSkipRef.current = receivedSkip;
  sentSkipRef.current = sentSkip;

  const loadReceived = useCallback(
    async (reset: boolean, skipOverride?: number) => {
      if (!filterReceived) {
        if (reset) setReceivedReviews([]);
        return;
      }
      const skip = reset ? 0 : (skipOverride ?? receivedSkipRef.current);
      try {
        const response = await p2pService.getUserReviews(userId, 'received', REVIEWS_PAGE_SIZE, skip);
        if (response.success && response.reviews) {
          setReceivedReviews((prev) => (reset ? response.reviews! : [...prev, ...response.reviews!]));
          setReceivedHasMore((response.reviews?.length ?? 0) >= REVIEWS_PAGE_SIZE);
          setReceivedSkip(skip + (response.reviews?.length ?? 0));
        } else setReceivedHasMore(false);
      } catch {
        setReceivedHasMore(false);
      }
    },
    [userId, filterReceived]
  );

  const loadSent = useCallback(
    async (reset: boolean, skipOverride?: number) => {
      if (!filterSent) {
        if (reset) setSentReviews([]);
        return;
      }
      const skip = reset ? 0 : (skipOverride ?? sentSkipRef.current);
      try {
        const response = await p2pService.getUserReviews(userId, 'sent', REVIEWS_PAGE_SIZE, skip);
        if (response.success && response.reviews) {
          setSentReviews((prev) => (reset ? response.reviews! : [...prev, ...response.reviews!]));
          setSentHasMore((response.reviews?.length ?? 0) >= REVIEWS_PAGE_SIZE);
          setSentSkip(skip + (response.reviews?.length ?? 0));
        } else setSentHasMore(false);
      } catch {
        setSentHasMore(false);
      }
    },
    [userId, filterSent]
  );

  const loadAll = useCallback(
    async (reset: boolean) => {
      if (reset) {
        setLoading(true);
        setReceivedSkip(0);
        setSentSkip(0);
      }
      await Promise.all([
        filterReceived ? loadReceived(reset, 0) : Promise.resolve(),
        filterSent ? loadSent(reset, 0) : Promise.resolve(),
      ]);
      if (reset) setLoading(false);
    },
    [loadReceived, loadSent, filterReceived, filterSent]
  );

  useEffect(() => {
    setReceivedReviews([]);
    setSentReviews([]);
    setReceivedSkip(0);
    setSentSkip(0);
    setReceivedHasMore(true);
    setSentHasMore(true);
    setLoading(true);
    Promise.all([
      filterReceived ? loadReceived(true) : Promise.resolve(),
      filterSent ? loadSent(true) : Promise.resolve(),
    ]).finally(() => setLoading(false));
  }, [userId, filterReceived, filterSent, loadReceived, loadSent]);

  type ReviewWithSource = Review & { _source: 'received' | 'sent' };
  const merged = useMemo(() => {
    const byId = new Map<string, ReviewWithSource>();
    receivedReviews.forEach((r) => byId.set(r.id, { ...r, _source: 'received' as const }));
    sentReviews.forEach((r) => byId.set(r.id, { ...r, _source: 'sent' as const }));
    return Array.from(byId.values());
  }, [receivedReviews, sentReviews]);

  const filtered = useMemo(() => {
    return merged.filter((r) => {
      const byRating = (filterPositive && r.rating === 'positive') || (filterNegative && r.rating === 'negative');
      if (!filterPositive && !filterNegative) return true;
      return byRating;
    });
  }, [merged, filterPositive, filterNegative]);

  const hasMore = (filterReceived && receivedHasMore) || (filterSent && sentHasMore);
  const loadMore = useCallback(() => {
    if (loadingMore) return;
    setLoadingMore(true);
    const loadRec = filterReceived && receivedHasMore ? loadReceived(false) : Promise.resolve();
    const loadSnt = filterSent && sentHasMore ? loadSent(false) : Promise.resolve();
    Promise.all([loadRec, loadSnt]).finally(() => setLoadingMore(false));
  }, [filterReceived, filterSent, receivedHasMore, sentHasMore, loadReceived, loadSent, loadingMore]);

  const handleSaveEdit = async (reviewId: string) => {
    if (!editRating) return;
    try {
      const response = await p2pService.updateReview(reviewId, editRating, editComment.trim() || undefined);
      if (response.success && response.review) {
        toast.success(t('profile.reviews.updated') || 'Review updated successfully');
        setEditingReview(null);
        setEditRating(null);
        setEditComment('');
        loadAll(true);
      } else {
        toast.error(response.error || t('profile.reviews.updateError') || 'Failed to update review');
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error || error?.message || t('profile.reviews.updateError'));
    }
  };

  const handleDelete = async (reviewId: string) => {
    if (!confirm(t('profile.reviews.deleteConfirm') || 'Are you sure you want to delete this review?')) return;
    try {
      const response = await p2pService.deleteReview(reviewId);
      if (response.success) {
        toast.success(t('profile.reviews.deleted') || 'Review deleted successfully');
        loadAll(true);
      } else {
        toast.error(response.error || t('profile.reviews.deleteError') || 'Failed to delete review');
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error || error?.message || t('profile.reviews.deleteError'));
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600" />
      </div>
    );
  }

  const glassCardStyle = {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    boxShadow: 'none',
  } as const;

  const filterToggleStyle = (active: boolean) => ({
    ...glassCardStyle,
    ...(active
      ? {
          border: '1px solid rgba(103, 0, 230, 0.6)',
          background: 'rgba(103, 0, 230, 0.12)',
          boxShadow: '0 0 14px rgba(103, 0, 230, 0.5), inset 0 0 10px rgba(103, 0, 230, 0.12)',
        }
      : {}),
  });

  const GLASS_BUTTON = {
    backgroundColor: 'transparent',
    border: '1px solid rgba(255, 255, 255, 0.15)',
    backdropFilter: 'blur(2px)',
    WebkitBackdropFilter: 'blur(2px)',
    boxShadow: 'none',
  } as const;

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

  const activeFiltersCount = [filterPositive, filterNegative, filterReceived, filterSent].filter(Boolean).length;
  const filterPopup = filterOpen && typeof document !== 'undefined' && createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm"
      style={{ touchAction: 'none' }}
      onClick={() => setFilterOpen(false)}
    >
      <div
        className="relative w-full max-w-sm mx-4 rounded-2xl overflow-hidden outline-none"
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.08)',
          border: '1px solid rgba(103, 0, 230, 0.2)',
          backdropFilter: 'blur(30px) saturate(180%)',
          WebkitBackdropFilter: 'blur(30px) saturate(180%)',
          boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 15px rgba(103, 0, 230, 0.08), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(circle at 50% 20%, rgba(103, 0, 230, 0.2) 0%, transparent 70%)' }} />
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'rgba(255, 255, 255, 0.08)', mixBlendMode: 'overlay' }} />
        <div className="relative z-10 p-6 space-y-5">
          <h3 className="text-lg font-semibold text-white">{t('profile.filter')}</h3>
          <div className="space-y-3">
            <span className="text-xs font-medium text-white/60 block">{t('profile.reviews.rating')}</span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFilterPositive((v) => !v)}
                className="flex items-center justify-center px-3 h-9 rounded-xl text-sm font-medium transition-all duration-200 shrink-0"
                style={filterToggleStyle(filterPositive)}
              >
                <span className={filterPositive ? 'text-white' : 'text-white/80'}>{t('profile.reviews.positive')}</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterNegative((v) => !v)}
                className="flex items-center justify-center px-3 h-9 rounded-xl text-sm font-medium transition-all duration-200 shrink-0"
                style={filterToggleStyle(filterNegative)}
              >
                <span className={filterNegative ? 'text-white' : 'text-white/80'}>{t('profile.reviews.negative')}</span>
              </button>
            </div>
          </div>
          <div className="space-y-3">
            <span className="text-xs font-medium text-white/60 block">{t('profile.reviews.received')} / {t('profile.reviews.sent')}</span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFilterReceived((v) => !v)}
                className="flex items-center justify-center px-3 h-9 rounded-xl text-sm font-medium transition-all duration-200 shrink-0"
                style={filterToggleStyle(filterReceived)}
              >
                <span className={filterReceived ? 'text-white' : 'text-white/80'}>{t('profile.reviews.received')}</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterSent((v) => !v)}
                className="flex items-center justify-center px-3 h-9 rounded-xl text-sm font-medium transition-all duration-200 shrink-0"
                style={filterToggleStyle(filterSent)}
              >
                <span className={filterSent ? 'text-white' : 'text-white/80'}>{t('profile.reviews.sent')}</span>
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFilterOpen(false)}
            className="w-full flex items-center justify-center px-4 h-10 rounded-xl text-sm font-medium text-white transition-all duration-200"
            style={{
              ...GLASS_BUTTON,
              border: '1px solid rgba(103, 0, 230, 0.5)',
              background: 'rgba(103, 0, 230, 0.2)',
              boxShadow: '0 0 12px rgba(103, 0, 230, 0.3)',
            }}
            {...glassHandlers}
          >
            {t('common.done') || 'Done'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );

  return (
    <div className="space-y-4">
      {/* Кнопка «Фильтр» — как ? на /points: стеклянная, выделенная */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          className="rounded-xl flex items-center justify-center gap-2 transition-all duration-200 hover:scale-105 active:scale-90 flex-shrink-0"
          style={{
            ...GLASS_BUTTON,
            width: '44px',
            height: '44px',
            border: activeFiltersCount < 4 ? '1px solid rgba(103, 0, 230, 0.4)' : GLASS_BUTTON.border,
            boxShadow: activeFiltersCount < 4 ? '0 0 12px rgba(103, 0, 230, 0.25)' : undefined,
          }}
          {...glassHandlers}
        >
          <FunnelIcon className="w-5 h-5 text-white" />
        </button>
        <span className="text-sm font-medium text-white/90">
          {t('profile.filter')}
          {activeFiltersCount < 4 && (
            <span className="text-white/60 ml-1">({activeFiltersCount}/4)</span>
          )}
        </span>
      </div>
      {filterPopup}

      {filtered.length === 0 ? (
        <div className="text-center py-12 text-white/70">
          {t('profile.reviews.noReviews') || 'No reviews yet'}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((review) => {
            const source = review._source ?? 'received';
            const isReceived = source === 'received';
            return (
              <div key={review.id} className="rounded-2xl p-4" style={glassCardStyle}>
                {editingReview === review.id ? (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-2 text-white">{t('profile.reviews.rating')}</label>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setEditRating('positive')}
                          className={`flex-1 px-4 py-2 rounded-2xl border transition-colors flex items-center justify-center gap-2 ${
                            editRating === 'positive' ? 'bg-green-600/80 text-white border-green-500' : 'border-white/20 text-white/80 hover:bg-white/10'
                          }`}
                        >
                          <HandThumbUpIcon className="w-5 h-5" />
                          {t('profile.reviews.positive')}
                        </button>
                        <button
                          onClick={() => setEditRating('negative')}
                          className={`flex-1 px-4 py-2 rounded-2xl border transition-colors flex items-center justify-center gap-2 ${
                            editRating === 'negative' ? 'bg-red-600/80 text-white border-red-500' : 'border-white/20 text-white/80 hover:bg-white/10'
                          }`}
                        >
                          <HandThumbDownIcon className="w-5 h-5" />
                          {t('profile.reviews.negative')}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2 text-white">{t('points.comment')} ({t('points.optional')})</label>
                      <textarea
                        value={editComment}
                        onChange={(e) => setEditComment(e.target.value)}
                        className="w-full px-4 py-2 border border-white/20 rounded-2xl bg-white/5 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white/30 resize-none"
                        rows={4}
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setEditingReview(null);
                          setEditRating(null);
                          setEditComment('');
                        }}
                        className="flex-1 px-4 py-2 border border-white/20 rounded-2xl text-white/80 hover:bg-white/10 transition-colors"
                      >
                        {t('common.cancel')}
                      </button>
                      <button
                        onClick={() => handleSaveEdit(review.id)}
                        disabled={!editRating}
                        className="flex-1 px-4 py-2 bg-white/15 text-white rounded-2xl border border-white/20 hover:bg-white/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        {t('common.save')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          {review.rating === 'positive' ? (
                            <HandThumbUpIcon className="w-5 h-5 text-green-500" />
                          ) : (
                            <HandThumbDownIcon className="w-5 h-5 text-red-500" />
                          )}
                          <span className="font-medium text-white">
                            {isReceived ? `From: @${review.reviewerUsername || 'Unknown'}` : `To: @${review.reviewedUsername || 'Unknown'}`}
                          </span>
                        </div>
                        <div className="text-sm text-white/70 space-y-1">
                          <div>
                            {review.dealId ? (
                              <Link
                                href={`/points/p2p/${typeof review.dealId === 'string' ? review.dealId : String(review.dealId)}`}
                                className="text-white hover:underline"
                              >
                                {t('profile.reviews.deal')} #{typeof review.dealId === 'string' ? review.dealId.slice(-8) : String(review.dealId).slice(-8)}
                              </Link>
                            ) : (
                              <span className="text-white/60">{t('profile.reviews.dealIdNotAvailable')}</span>
                            )}
                          </div>
                          <div>{new Date(review.createdAt).toLocaleString()}</div>
                        </div>
                      </div>
                      {isOwnProfile && !isReceived && (
                        <div className="flex gap-2">
                          <button onClick={() => { setEditingReview(review.id); setEditRating(review.rating); setEditComment(review.comment || ''); }} className="p-2 text-white/70 hover:text-white transition-colors rounded-xl">
                            <PencilIcon className="w-5 h-5" />
                          </button>
                          <button onClick={() => handleDelete(review.id)} className="p-2 text-red-400 hover:text-red-300 transition-colors rounded-xl">
                            <TrashIcon className="w-5 h-5" />
                          </button>
                        </div>
                      )}
                    </div>
                    {review.comment && (
                      <div className="mt-2 p-3 rounded-xl text-white/90" style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}>
                        <p className="text-sm text-white">{review.comment}</p>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
      {filtered.length > 0 && hasMore && (
        <InfiniteScrollTrigger hasMore={hasMore} isLoadingMore={loadingMore} onLoadMore={loadMore} />
      )}
    </div>
  );
}
