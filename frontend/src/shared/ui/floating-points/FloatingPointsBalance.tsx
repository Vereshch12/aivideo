'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { usePointsStore } from '@/features/points/model/usePointsStore';
import { formatBalance } from '@/shared/utils/formatBalance';
import { usePostStore } from '@/features/posts';
import { useSearch } from '@/features/search/context/SearchContext';

// CSS для анимации начисления поинтов
const pointsAnimationStyle = `
  @keyframes pointsFlyIn {
    0% {
      opacity: 0;
      transform: translateY(8px) scale(0.9);
    }
    40% {
      opacity: 1;
      transform: translateY(-3px) scale(1.05);
    }
    100% {
      opacity: 0;
      transform: translateY(-12px) scale(0.95);
    }
  }
`;

export function FloatingPointsBalance() {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();
  const { balance } = usePointsStore(); // Баланс загружается централизованно через Providers
  const { currentPostIndex, posts } = usePostStore();
  const { isSearchOpen } = useSearch();
  
  // Демо версия: для неавторизованных показываем 50 поинтсов
  const [demoBalance, setDemoBalance] = useState<number>(() => {
    // Инициализируем баланс из sessionStorage если есть
    if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem('demo_balance');
        if (stored !== null && stored !== '') {
          const parsed = parseFloat(stored);
          if (!isNaN(parsed) && isFinite(parsed)) {
            return parsed;
          }
        }
      } catch {
        // Игнорируем ошибки
      }
    }
    return 50;
  });
  const [isAnimating, setIsAnimating] = useState(false);
  const [earnedPoints, setEarnedPoints] = useState<number>(0);
  const viewedPostsRef = useRef<Set<string>>(new Set());

  // Загружаем просмотренные посты из sessionStorage при монтировании
  useEffect(() => {
    if (typeof window === 'undefined' || isAuthenticated) return;
    
    try {
      const stored = sessionStorage.getItem('demo_viewed_posts');
      if (stored) {
        viewedPostsRef.current = new Set(JSON.parse(stored));
      }
    } catch {
      // Игнорируем ошибки
    }
  }, [isAuthenticated]);

  // Слушаем события реального просмотра видео для неавторизованных пользователей
  useEffect(() => {
    if (isAuthenticated || typeof window === 'undefined') return;

    const handleDemoPostViewed = (event: Event) => {
      const customEvent = event as CustomEvent<{ postId: string; points: number }>;
      const { postId, points } = customEvent.detail;

      // Проверяем, не был ли этот пост уже учтен (на случай повторных событий)
      if (viewedPostsRef.current.has(postId)) {
        return;
      }

      // Добавляем пост в просмотренные
      viewedPostsRef.current.add(postId);

      // Начисляем поинтсы визуально
      setDemoBalance(prev => {
        const newBalance = prev + points;
        
        // Сохраняем в sessionStorage
        try {
          sessionStorage.setItem('demo_balance', newBalance.toString());
          sessionStorage.setItem('demo_viewed_posts', JSON.stringify(Array.from(viewedPostsRef.current)));
        } catch {
          // Игнорируем ошибки sessionStorage
        }
        
        // Анимация начисления
        setEarnedPoints(points);
        setIsAnimating(true);
        setTimeout(() => {
          setIsAnimating(false);
          setEarnedPoints(0);
        }, 1000);
        
        return newBalance;
      });
    };

    window.addEventListener('demoPostViewed', handleDemoPostViewed);

    return () => {
      window.removeEventListener('demoPostViewed', handleDemoPostViewed);
    };
  }, [isAuthenticated]);

  // Слушаем события просмотра для авторизованных пользователей
  useEffect(() => {
    if (!isAuthenticated || typeof window === 'undefined') return;

    const handleAuthenticatedPostViewed = (event: Event) => {
      const customEvent = event as CustomEvent<{ postId: string; points: number }>;
      const { points } = customEvent.detail;

      // Оптимистично обновляем баланс сразу
      const { balance: currentBalance } = usePointsStore.getState();
      usePointsStore.setState({ balance: currentBalance + points });

      // Показываем анимацию начисления поинтов
      setEarnedPoints(points);
      setIsAnimating(true);
      setTimeout(() => {
        setIsAnimating(false);
        setEarnedPoints(0);
      }, 1000);

      // Обновляем баланс с сервера (для синхронизации)
      // Задержка нужна чтобы сервер успел обработать начисление
      setTimeout(() => {
        const { loadBalance } = usePointsStore.getState();
        loadBalance().catch(() => {
          // Игнорируем ошибки загрузки баланса
        });
      }, 1000);
    };

    window.addEventListener('authenticatedPostViewed', handleAuthenticatedPostViewed);

    return () => {
      window.removeEventListener('authenticatedPostViewed', handleAuthenticatedPostViewed);
    };
  }, [isAuthenticated]);

  // Слушаем события начисления бонуса при регистрации/авторизации
  useEffect(() => {
    if (!isAuthenticated || typeof window === 'undefined') return;

    const handleWelcomeBonus = (event: Event) => {
      const customEvent = event as CustomEvent<{ points: number }>;
      const rawPoints = customEvent.detail.points;
      const points = typeof rawPoints === 'number' && Number.isFinite(rawPoints) 
        ? rawPoints 
        : parseFloat(String(rawPoints)) || 0;

      // НЕ обновляем баланс здесь - он уже установлен правильно в useAuthStore.register()
      // Просто показываем анимацию
      setEarnedPoints(points);
      setIsAnimating(true);
      setTimeout(() => {
        setIsAnimating(false);
        setEarnedPoints(0);
      }, 1000);
    };

    window.addEventListener('welcomeBonusAwarded', handleWelcomeBonus);

    return () => {
      window.removeEventListener('welcomeBonusAwarded', handleWelcomeBonus);
    };
  }, [isAuthenticated]);

  // Показываем на feed и на страницах отдельных постов
  // Компонент должен всегда отображаться на странице фида
  const isFeedPage = pathname && (pathname === '/feed' || pathname.match(/^\/feed\/(\d+)$/));
  
  // ДЕМО: Показываем компонент всегда на /feed, даже без авторизации
  // ВАЖНО: Проверка после всех хуков, чтобы не нарушать правила хуков React
  if (!isFeedPage) {
    return null;
  }

  // Используем реальный баланс для авторизованных, демо баланс для неавторизованных
  // УБЕЖДАЕМСЯ что это числа, не строки!
  const rawBalance = isAuthenticated ? balance : demoBalance;
  const displayBalance = typeof rawBalance === 'number' && Number.isFinite(rawBalance) 
    ? rawBalance 
    : (parseFloat(String(rawBalance)) || (isAuthenticated ? 0 : 50));

  const handlePointsClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (isAuthenticated) {
      router.push('/points');
    } else {
      router.push('/login?reason=points');
    }
  };

  // Liquid Glass стиль для кнопки points (горизонтальная, с балансом)
  return (
    <>
      <style>{pointsAnimationStyle}</style>
      <button
        onClick={handlePointsClick}
        className={`fixed top-4 right-4 xl:hidden z-50 group transition-all duration-300 ${
          isSearchOpen ? 'opacity-0 translate-x-full pointer-events-none' : 'opacity-100 translate-x-0'
        }`}
      >
      <div 
        className={`relative flex items-center gap-2 px-3 h-8 rounded-2xl transition-transform duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px] ${isAnimating ? 'animate-pulse scale-110' : ''}`}
        style={{
          backgroundColor: 'transparent',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          backdropFilter: 'blur(2px)',
          WebkitBackdropFilter: 'blur(2px)',
          boxShadow: 'none',
          height: '32px', // Фиксированная высота для предотвращения layout shift
          minHeight: '32px',
          maxHeight: '32px',
        }}
        onMouseDown={(e) => {
          e.currentTarget.style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)';
        }}
        onMouseUp={(e) => {
          const target = e.currentTarget;
          setTimeout(() => {
            if (target) {
              target.style.boxShadow = 'none';
            }
          }, 1000);
        }}
        onTouchStart={(e) => {
          e.currentTarget.style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)';
        }}
        onTouchEnd={(e) => {
          const target = e.currentTarget;
          setTimeout(() => {
            if (target) {
              target.style.boxShadow = 'none';
            }
          }, 1000);
        }}
      >
        
        {/* Иконка монеты */}
        <div className="relative z-10">
          <svg 
            className="w-4 h-4 text-yellow-400" 
            fill="currentColor" 
            viewBox="0 0 24 24"
          >
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.31-8.86c-1.77-.45-2.34-.94-2.34-1.67 0-.84.79-1.43 2.1-1.43 1.38 0 1.9.66 1.94 1.64h1.71c-.05-1.34-.87-2.57-2.49-2.97V5H10.9v1.69c-1.51.32-2.72 1.3-2.72 2.81 0 1.79 1.49 2.69 3.66 3.21 1.95.46 2.34 1.15 2.34 1.87 0 .53-.39 1.39-2.1 1.39-1.6 0-2.23-.72-2.32-1.64H8.04c.1 1.7 1.36 2.66 2.86 2.97V19h2.34v-1.67c1.52-.29 2.72-1.16 2.73-2.77-.01-2.2-1.9-2.96-3.66-3.42z"/>
          </svg>
          {/* Летающие точки вокруг монетки при анимации (только при начислении поинтов) */}
          {isAnimating && (
            <>
              <div className="absolute -top-1 -right-1 w-2 h-2 bg-yellow-300 rounded-full opacity-80 animate-ping" style={{ animationDelay: '0s', animationDuration: '2s' }} />
              <div className="absolute -bottom-1 -left-1 w-1.5 h-1.5 bg-yellow-400 rounded-full opacity-70 animate-ping" style={{ animationDelay: '0.7s', animationDuration: '2s' }} />
              <div className="absolute top-1/2 -left-2 w-1 h-1 bg-yellow-500 rounded-full opacity-60 animate-ping" style={{ animationDelay: '1.4s', animationDuration: '2s' }} />
              <div className="absolute top-1/2 -right-2 w-1.5 h-1.5 bg-yellow-300 rounded-full opacity-75 animate-ping" style={{ animationDelay: '0.3s', animationDuration: '2s' }} />
            </>
          )}
        </div>
        
        {/* Баланс - всегда видимый */}
        <span className={`text-sm font-medium text-white tabular-nums z-10 transition-all duration-300 ${isAnimating ? 'text-yellow-300 scale-110' : ''}`}>
          {formatBalance(displayBalance, 2)}
        </span>
        
        {/* Индикатор начисления (появляется при анимации) */}
        {isAnimating && (
          <span 
            className="absolute -top-7 right-0 text-xs text-yellow-300 font-bold whitespace-nowrap z-20"
            style={{
              animation: 'pointsFlyIn 0.5s ease-out forwards',
            }}
          >
            +{earnedPoints > 0 ? earnedPoints.toFixed(2) : '0.01'}
          </span>
        )}
      </div>
    </button>
    </>
  );
}
