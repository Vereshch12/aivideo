'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { usePointsStore } from '@/features/points/model/usePointsStore';
import { useSearch } from '@/features/search/context/SearchContext';
import { MobileSearch } from '@/features/search/ui/MobileSearch';
import { P2PMarketplace } from '@/features/p2p/ui/P2PMarketplace';
import { formatBalance } from '@/shared/utils/formatBalance';
import Link from 'next/link';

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

export default function P2PPage() {
  const { isAuthenticated, loading: authLoading } = useAuthStore();
  const { balance, loadBalance } = usePointsStore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isSearchOpen } = useSearch();

  useEffect(() => {
    if (authLoading) return;
    const dealId = searchParams.get('deal');
    if (dealId) {
      router.push(`/points/p2p/${dealId}`);
      return;
    }
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    loadBalance();
  }, [isAuthenticated, authLoading, router, searchParams, loadBalance]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600" />
      </div>
    );
  }

  return (
    <div
      className="relative bg-[var(--background)] overflow-x-hidden md:overflow-x-visible pb-0 md:pb-0 p2p-page"
      style={{ touchAction: 'auto', WebkitOverflowScrolling: 'touch' }}
    >
      <MobileSearch />

      {/* Home — left, glass (layout as Points: left-4, same size) */}
      <button
        onClick={() => router.push('/feed')}
        className={`fixed top-4 left-4 xl:hidden z-50 group transition-all duration-300 ${
          isSearchOpen ? 'opacity-0 -translate-x-full pointer-events-none' : 'opacity-100 translate-x-0'
        }`}
      >
        <div
          className="relative flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
          style={GLASS}
          {...glassHandlers}
        >
          <div className="relative z-10" style={{ filter: 'none', WebkitFilter: 'none' }}>
            <svg 
              className="w-4 h-4 text-white" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth={2.5}
              viewBox="0 0 24 24"
              style={{ shapeRendering: 'geometricPrecision' }}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
            </svg>
          </div>
        </div>
      </button>

      {/* Balance — right, glass (layout as Points: right-4, same size) */}
      <Link
        href="/points"
        className={`fixed top-4 right-4 xl:hidden z-50 group transition-all duration-300 ${
          isSearchOpen ? 'opacity-0 translate-x-full pointer-events-none' : 'opacity-100 translate-x-0'
        }`}
      >
        <div
          className="relative flex items-center gap-2 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
          style={GLASS}
          {...glassHandlers}
        >
          <svg className="w-4 h-4 text-yellow-400 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.31-8.86c-1.77-.45-2.34-.94-2.34-1.67 0-.84.79-1.43 2.1-1.43 1.38 0 1.9.66 1.94 1.64h1.71c-.05-1.34-.87-2.57-2.49-2.97V5H10.9v1.69c-1.51.32-2.72 1.3-2.72 2.81 0 1.79 1.49 2.69 3.66 3.21 1.95.46 2.34 1.15 2.34 1.87 0 .53-.39 1.39-2.1 1.39-1.6 0-2.23-.72-2.32-1.64H8.04c.1 1.7 1.36 2.66 2.86 2.97V19h2.34v-1.67c1.52-.29 2.72-1.16 2.73-2.77-.01-2.2-1.9-2.96-3.66-3.42z" />
          </svg>
          <span className="text-sm font-semibold text-white tabular-nums">{formatBalance(balance, 2)}</span>
        </div>
      </Link>

      <div className="min-h-screen pb-24 md:pb-0">
        <div className="max-w-6xl mx-auto px-4 py-6">
          <P2PMarketplace />
        </div>
      </div>
    </div>
  );
}
