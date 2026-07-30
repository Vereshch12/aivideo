'use client';

/**
 * IMPORTANT: "points" is the currency name and must remain unchanged across all languages.
 * Do NOT translate "points" - always use the literal string "points" when displaying currency amounts.
 * See: frontend/src/i18n/POINTS_CURRENCY_NOTE.md for details.
 */

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { p2pService } from '../api/p2pService';
import { Review } from '../types';
import { HandThumbUpIcon, HandThumbDownIcon, PencilIcon, TrashIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import Link from 'next/link';
import { InfiniteScrollTrigger } from '@/shared/ui/InfiniteScrollTrigger';

const REVIEWS_PAGE_SIZE = 15;

interface ReviewsSectionProps {
  userId: string;
  isOwnProfile?: boolean;
}

export function ReviewsSection({ userId, isOwnProfile = false }: ReviewsSectionProps) {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'received' | 'sent'>('received');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [editingReview, setEditingReview] = useState<string | null>(null);
  const [editRating, setEditRating] = useState<'positive' | 'negative' | null>(null);
  const [editComment, setEditComment] = useState('');

  const loadReviews = useCallback(
    async (reset: boolean, skipForAppend = 0) => {
      if (reset) {
        setLoading(true);
        setReviews([]);
        setHasMore(true);
      } else {
        setLoadingMore(true);
      }
      const skip = reset ? 0 : skipForAppend;
      try {
        const response = await p2pService.getUserReviews(userId, activeTab, REVIEWS_PAGE_SIZE, skip);
        if (response.success && response.reviews) {
          setReviews((prev) => (reset ? response.reviews! : [...prev, ...response.reviews!]));
          setHasMore((response.reviews?.length ?? 0) >= REVIEWS_PAGE_SIZE);
        }
      } catch (error: any) {
        console.error('Error loading reviews:', error);
        toast.error('Failed to load reviews');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [userId, activeTab]
  );

  useEffect(() => {
    loadReviews(true);
  }, [userId, activeTab, loadReviews]);

  const handleEdit = (review: Review) => {
    setEditingReview(review.id);
    setEditRating(review.rating);
    setEditComment(review.comment || '');
  };

  const handleSaveEdit = async (reviewId: string) => {
    if (!editRating) return;

    try {
      const response = await p2pService.updateReview(reviewId, editRating, editComment.trim() || undefined);
      if (response.success && response.review) {
        toast.success(t('profile.reviews.updated') || 'Review updated successfully');
        setEditingReview(null);
        setEditRating(null);
        setEditComment('');
        loadReviews(true);
      } else {
        toast.error(response.error || t('profile.reviews.updateError') || 'Failed to update review');
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error || error?.message || 'Failed to update review');
    }
  };

  const handleDelete = async (reviewId: string) => {
    if (!confirm(t('profile.reviews.deleteConfirm') || 'Are you sure you want to delete this review?')) return;

    try {
      const response = await p2pService.deleteReview(reviewId);
      if (response.success) {
        toast.success(t('profile.reviews.deleted') || 'Review deleted successfully');
        loadReviews(true);
      } else {
        toast.error(response.error || t('profile.reviews.deleteError') || 'Failed to delete review');
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error || error?.message || t('profile.reviews.deleteError') || 'Failed to delete review');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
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

  return (
    <div className="space-y-4">
      {/* Tabs — стеклянные кнопки со свечением на выбранной */}
      <div className="flex gap-2 mb-4 overflow-x-auto pb-2 scrollbar-hide">
        <button
          onClick={() => setActiveTab('received')}
          className="flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 shrink-0"
          style={{
            ...glassCardStyle,
            ...(activeTab === 'received'
              ? {
                  border: '1px solid rgba(103, 0, 230, 0.6)',
                  background: 'rgba(103, 0, 230, 0.12)',
                  boxShadow: '0 0 14px rgba(103, 0, 230, 0.5), inset 0 0 10px rgba(103, 0, 230, 0.12)',
                }
              : {}),
          }}
        >
          <span className={`text-sm font-medium ${activeTab === 'received' ? 'text-white' : 'text-white/80'}`}>
            {t('profile.reviews.received') || 'Received'}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('sent')}
          className="flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 shrink-0"
          style={{
            ...glassCardStyle,
            ...(activeTab === 'sent'
              ? {
                  border: '1px solid rgba(103, 0, 230, 0.6)',
                  background: 'rgba(103, 0, 230, 0.12)',
                  boxShadow: '0 0 14px rgba(103, 0, 230, 0.5), inset 0 0 10px rgba(103, 0, 230, 0.12)',
                }
              : {}),
          }}
        >
          <span className={`text-sm font-medium ${activeTab === 'sent' ? 'text-white' : 'text-white/80'}`}>
            {t('profile.reviews.sent') || 'Sent'}
          </span>
        </button>
      </div>

      {/* Reviews List */}
      {reviews.length === 0 ? (
        <div className="text-center py-12 text-white/70">
          {t('profile.reviews.noReviews') || 'No reviews yet'}
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((review) => (
            <div
              key={review.id}
              className="rounded-2xl p-4"
              style={glassCardStyle}
            >
              {editingReview === review.id ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2 text-white">
                      {t('profile.reviews.rating') || 'Rating'}
                    </label>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setEditRating('positive')}
                        className={`flex-1 px-4 py-2 rounded-2xl border transition-colors flex items-center justify-center gap-2 ${
                          editRating === 'positive'
                            ? 'bg-green-600/80 text-white border-green-500'
                            : 'border-white/20 text-white/80 hover:bg-white/10'
                        }`}
                      >
                        <HandThumbUpIcon className="w-5 h-5" />
                        {t('profile.reviews.positive') || 'Positive'}
                      </button>
                      <button
                        onClick={() => setEditRating('negative')}
                        className={`flex-1 px-4 py-2 rounded-2xl border transition-colors flex items-center justify-center gap-2 ${
                          editRating === 'negative'
                            ? 'bg-red-600/80 text-white border-red-500'
                            : 'border-white/20 text-white/80 hover:bg-white/10'
                        }`}
                      >
                        <HandThumbDownIcon className="w-5 h-5" />
                        {t('profile.reviews.negative') || 'Negative'}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2 text-white">
                      {t('points.comment')} ({t('points.optional')})
                    </label>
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
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        {review.rating === 'positive' ? (
                          <HandThumbUpIcon className="w-5 h-5 text-green-500" />
                        ) : (
                          <HandThumbDownIcon className="w-5 h-5 text-red-500" />
                        )}
                        <span className="font-medium text-white">
                          {activeTab === 'received' 
                            ? `From: @${review.reviewerUsername || 'Unknown'}`
                            : `To: @${review.reviewedUsername || 'Unknown'}`}
                        </span>
                      </div>
                      <div className="text-sm text-white/70 space-y-1">
                        <div>
                          {review.dealId ? (
                            <Link 
                              href={`/points/p2p/${typeof review.dealId === 'string' ? review.dealId : String(review.dealId)}`}
                              className="text-white hover:underline"
                            >
                              {t('profile.reviews.deal') || 'Deal'} #{typeof review.dealId === 'string' ? review.dealId.slice(-8) : String(review.dealId).slice(-8)}
                            </Link>
                          ) : (
                            <span className="text-white/60">Deal ID not available</span>
                          )}
                        </div>
                        <div>
                          {new Date(review.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </div>
                    {isOwnProfile && activeTab === 'sent' && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleEdit(review)}
                          className="p-2 text-white/70 hover:text-white transition-colors rounded-xl"
                        >
                          <PencilIcon className="w-5 h-5" />
                        </button>
                        <button
                          onClick={() => handleDelete(review.id)}
                          className="p-2 text-red-400 hover:text-red-300 transition-colors rounded-xl"
                        >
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
          ))}
        </div>
      )}
      {reviews.length > 0 && hasMore && (
        <InfiniteScrollTrigger
          hasMore={hasMore}
          isLoadingMore={loadingMore}
          onLoadMore={() => loadReviews(false, reviews.length)}
        />
      )}
    </div>
  );
}
