'use client';

import { useTranslation } from '@/shared/hooks/useTranslation';
import { HandThumbUpIcon, HandThumbDownIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';

interface Review {
  id: string;
  reviewerId: string;
  reviewerUsername?: string;
  reviewedUserId?: string;
  reviewedUsername?: string;
  rating: 'positive' | 'negative';
  comment?: string;
}

interface DealReviewsSectionProps {
  reviews: Review[];
  userId: string;
  isDealParticipant: boolean;
  onReviewButtonClick: (rating: 'positive' | 'negative') => void;
  onEditReview: (review: Review) => void;
  onDeleteReview: (reviewId: string) => void;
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

export function DealReviewsSection({
  reviews,
  userId,
  isDealParticipant,
  onReviewButtonClick,
  onEditReview,
  onDeleteReview,
}: DealReviewsSectionProps) {
  const { t } = useTranslation();

  return (
    <div 
      className="relative rounded-2xl overflow-hidden p-6"
      style={MATTE_PANEL_STYLE}
    >
      <div 
        className="absolute inset-0 pointer-events-none"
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

      <div className="relative z-10">
        <h3 className="text-lg font-semibold text-white mb-4">
          {t('points.reviews') || 'Reviews'}
        </h3>
        {reviews.length > 0 ? (
          <div className="space-y-3">
            {reviews.map((review) => {
              const isOwnReview = review.reviewerId === userId;
              return (
                <div 
                  key={review.id} 
                  className="p-3 rounded-xl border border-white/15"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.08)',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {review.reviewerUsername ? (
                        <Link
                          href={`/profile/${review.reviewerUsername}`}
                          className="font-medium text-sm text-white hover:text-primary-400 transition-colors"
                        >
                          @{review.reviewerUsername}
                        </Link>
                      ) : (
                        <span className="font-medium text-sm text-white/80">@{t('common.unknown') || 'Unknown'}</span>
                      )}
                      <span className="text-white/60 text-sm">→</span>
                      {review.reviewedUsername ? (
                        <Link
                          href={`/profile/${review.reviewedUsername}`}
                          className="font-medium text-sm text-white hover:text-primary-400 transition-colors"
                        >
                          @{review.reviewedUsername}
                        </Link>
                      ) : (
                        <span className="font-medium text-sm text-white/80">
                          @{t('common.unknown') || 'Unknown'}
                        </span>
                      )}
                      {review.rating === 'positive' ? (
                        <HandThumbUpIcon className="w-4 h-4 text-green-400" />
                      ) : (
                        <HandThumbDownIcon className="w-4 h-4 text-red-400" />
                      )}
                    </div>
                    {isOwnReview && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => onEditReview(review)}
                          className="px-2.5 py-1 text-xs font-medium text-[var(--foreground)] rounded-lg hover:scale-105 active:scale-90 transition-all"
                          style={{
                            backgroundColor: 'rgba(103, 0, 230, 0.2)',
                            border: '1px solid rgba(103, 0, 230, 0.4)',
                            backdropFilter: 'blur(10px)',
                          }}
                        >
                          {t('common.edit')}
                        </button>
                        <button
                          onClick={() => onDeleteReview(review.id)}
                          className="px-2.5 py-1 text-xs font-medium text-[var(--foreground)] rounded-lg hover:scale-105 active:scale-90 transition-all"
                          style={{
                            backgroundColor: 'rgba(239, 68, 68, 0.2)',
                            border: '1px solid rgba(239, 68, 68, 0.4)',
                            backdropFilter: 'blur(10px)',
                          }}
                        >
                          {t('common.delete')}
                        </button>
                      </div>
                    )}
                  </div>
                  {review.comment && (
                    <p className="text-sm text-white/90">{review.comment}</p>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-white/80 text-sm">
            {t('profile.reviews.noReviews') || 'No reviews yet'}
          </p>
        )}
        
        {/* Кнопки для оставления отзыва */}
        {isDealParticipant && (() => {
          const ownReview = reviews.find((r) => r.reviewerId === userId);
          if (!ownReview) {
            return (
              <div className="flex gap-2 mt-4">
                <button
                  onClick={() => onReviewButtonClick('positive')}
                  className="flex-1 px-4 py-2.5 rounded-xl text-white font-medium transition-all hover:scale-105 active:scale-90 flex items-center justify-center gap-2 border border-green-400/40"
                  style={{
                    backgroundColor: 'rgba(34, 197, 94, 0.25)',
                  }}
                  {...glassButtonHandlers}
                >
                  <HandThumbUpIcon className="w-5 h-5" />
                  {t('points.leaveReview')}
                </button>
                <button
                  onClick={() => onReviewButtonClick('negative')}
                  className="flex-1 px-4 py-2.5 rounded-xl text-white font-medium transition-all hover:scale-105 active:scale-90 flex items-center justify-center gap-2 border border-red-400/40"
                  style={{
                    backgroundColor: 'rgba(239, 68, 68, 0.25)',
                  }}
                  {...glassButtonHandlers}
                >
                  <HandThumbDownIcon className="w-5 h-5" />
                  {t('points.leaveReview')}
                </button>
              </div>
            );
          }
          return null;
        })()}
      </div>
    </div>
  );
}
