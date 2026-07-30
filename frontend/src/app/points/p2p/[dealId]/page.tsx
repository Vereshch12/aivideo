'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { P2PDeal, Review } from '@/features/p2p/types';
import { p2pService } from '@/features/p2p/api/p2pService';
import { formatBalance } from '@/shared/utils/formatBalance';
import { HandThumbUpIcon, HandThumbDownIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import Link from 'next/link';
import { DealDetails } from '@/features/p2p/ui/DealDetails';

export default function P2PDealPage() {
  const params = useParams();
  const router = useRouter();
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAuthStore();
  const dealId = params.dealId as string;
  
  const [deal, setDeal] = useState<P2PDeal | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDeal();
  }, [dealId]);

  const loadDeal = async () => {
    setLoading(true);
    try {
      const response = await p2pService.getDealPublic(dealId);
      if (response.success && response.deal) {
        setDeal(response.deal);
        setReviews(response.reviews || []);
      } else {
        toast.error(response.error || 'Deal not found');
        router.push('/points/p2p');
      }
    } catch (error: any) {
      toast.error(error?.message || 'Failed to load deal');
      router.push('/points/p2p');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!deal) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Deal not found</h1>
          <Link href="/points/p2p" className="text-primary-600 hover:underline">
            Back to marketplace
          </Link>
        </div>
      </div>
    );
  }

  const finalPrice = deal.price * deal.quantity;

  // Если пользователь авторизован, показываем полный интерфейс с чатом
  if (isAuthenticated && user) {
    return (
      <div className="min-h-screen bg-[var(--background)] pb-20 md:pb-0 p2p-page">
        <div className="max-w-6xl mx-auto px-4 py-6">
          <DealDetails 
            deal={deal} 
            onBack={() => router.push('/points/p2p')}
            userId={user.id || ''}
          />
        </div>
      </div>
    );
  }

  // Публичный просмотр для неавторизованных пользователей
  return (
    <div className="min-h-screen bg-[var(--background)] pb-20 md:pb-0 p2p-page">
      <div className="max-w-4xl mx-auto px-4 py-6">
        <Link 
          href="/points/p2p"
          className="inline-flex items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--foreground)] transition-colors mb-6"
        >
          ← Back to marketplace
        </Link>

        <div className="bg-[var(--card-bg)] rounded-lg p-6 border border-[var(--border-color)] space-y-6">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h1 className="text-2xl font-bold text-[var(--foreground)]">
                P2P Deal #{deal.id}
              </h1>
              <span className={`px-3 py-1 rounded text-sm font-medium ${
                deal.status === 'completed' 
                  ? 'bg-green-100 text-green-800'
                  : deal.status === 'in_progress'
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-gray-100 text-gray-800'
              }`}>
                {deal.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm mb-4">
              <div>
                <span className="text-[var(--text-secondary)]">Published by: </span>
                <span className="font-medium text-[var(--foreground)]">
                  {deal.type === 'buy' ? 'Buyer' : 'Seller'} @{deal.type === 'buy' ? (deal.buyerUsername || 'Unknown') : (deal.sellerUsername || 'Unknown')}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-secondary)]">Deal ID: </span>
                <span className="font-mono text-[var(--foreground)]">{deal.id}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-[var(--text-secondary)]">Type: </span>
              <span className="font-medium text-[var(--foreground)]">
                {deal.type === 'buy' ? 'Buy' : 'Sell'}
              </span>
            </div>
            <div>
              <span className="text-[var(--text-secondary)]">Price per unit: </span>
              <span className="font-medium text-[var(--foreground)]">
                ${formatBalance(deal.price, 2)}
              </span>
            </div>
            <div>
              <span className="text-[var(--text-secondary)]">Quantity: </span>
              <span className="font-medium text-[var(--foreground)]">{deal.quantity}</span>
            </div>
            <div>
              <span className="text-[var(--text-secondary)]">Final price: </span>
              <span className="font-medium text-[var(--foreground)]">
                ${formatBalance(finalPrice, 2)}
              </span>
            </div>
            <div>
              <span className="text-[var(--text-secondary)]">Payment method: </span>
              <span className="font-medium text-[var(--foreground)]">{deal.paymentMethod}</span>
            </div>
            {deal.additionalInfo && (
              <div className="col-span-2">
                <span className="text-[var(--text-secondary)]">Additional info: </span>
                <span className="font-medium text-[var(--foreground)]">{deal.additionalInfo}</span>
              </div>
            )}
          </div>

          {deal.status === 'completed' && deal.buyerId && (
            <div className="border-t border-[var(--border-color)] pt-4">
              <h3 className="font-semibold text-[var(--foreground)] mb-2">Final Buyer:</h3>
              <p className="text-sm text-[var(--foreground)]">
                @{deal.buyerUsername || 'Unknown'}
              </p>
            </div>
          )}

          {reviews.length > 0 && (
            <div className="border-t border-[var(--border-color)] pt-4">
              <h3 className="font-semibold text-[var(--foreground)] mb-4">Reviews:</h3>
              <div className="space-y-4">
                {reviews.map((review) => (
                  <div key={review.id} className="p-4 bg-[var(--background)] rounded-lg border border-[var(--border-color)]">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="font-medium text-[var(--foreground)]">
                        @{review.reviewerUsername || 'Unknown'}
                      </span>
                      {review.rating === 'positive' ? (
                        <HandThumbUpIcon className="w-5 h-5 text-green-500" />
                      ) : (
                        <HandThumbDownIcon className="w-5 h-5 text-red-500" />
                      )}
                      <span className="text-xs text-[var(--text-secondary)]">
                        → @{review.reviewedUsername || 'Unknown'}
                      </span>
                    </div>
                    {review.comment && (
                      <p className="text-sm text-[var(--text-secondary)]">{review.comment}</p>
                    )}
                    <div className="text-xs text-[var(--text-secondary)] mt-2">
                      {new Date(review.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-[var(--border-color)] pt-4">
            <Link
              href="/login"
              className="inline-block px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
            >
              Login to participate
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
