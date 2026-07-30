import { useEffect, useRef, useState } from 'react';

interface UsePullToRefreshOptions {
  onRefresh: () => Promise<void> | void;
  enabled?: boolean;
  threshold?: number; // Минимальное расстояние для активации (px)
  resistance?: number; // Сопротивление при перетаскивании (0-1)
}

export function usePullToRefresh({
  onRefresh,
  enabled = true,
  threshold = 80,
  resistance = 0.5,
}: UsePullToRefreshOptions) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const touchStartY = useRef(0);
  const touchStartScreenY = useRef(0); // Начальная позиция touch по Y на экране
  const scrollTop = useRef(0);
  const containerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const handleTouchStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement;
      
      // Игнорируем если это внутри модального окна или элементов, которые имеют свою логику свайпа
      if (
        target.closest('[data-no-pull-refresh]') || 
        target.closest('[role="dialog"]') ||
        target.closest('input') ||
        target.closest('textarea') ||
        target.closest('button') ||
        target.closest('a')
      ) {
        touchStartY.current = 0;
        return;
      }

      // Для feed страницы проверяем специальные условия
      const feedPageContainer = target.closest('.feed-page-container');
      if (feedPageContainer) {
        // Проверяем, где именно начинается touch - должен быть близко к верху страницы
        const touchY = e.touches[0].clientY;
        // Разрешаем pull-to-refresh только если touch начинается в верхней части (первые 200px)
        if (touchY > 200) {
          touchStartY.current = 0;
          return;
        }
        
        // Проверяем, находимся ли мы на первом посте для медиа-фида
        const videoContainer = feedPageContainer.querySelector('[data-video-container]');
        const scrollContainer = feedPageContainer.querySelector('.feed-scroll-container');
        
        // Для медиа-фида - проверяем что мы на первом посте
        if (videoContainer) {
          // Проверяем transform контейнера - если он в начале (translateY(0%)), то можем делать pull-to-refresh
          const transform = window.getComputedStyle(videoContainer).transform;
          // Проверяем различные варианты трансформации
          const isAtStart = !transform || transform === 'none' || 
            transform.includes('translateY(0%)') || transform.includes('translateY(0px)') ||
            transform.includes('matrix(1, 0, 0, 1, 0, 0)');
          
          if (!isAtStart) {
            touchStartY.current = 0;
            return;
          }
          containerRef.current = feedPageContainer as HTMLElement;
        }
        // Для промптов/сценариев - проверяем scrollTop контейнера
        else if (scrollContainer) {
          const currentScrollTop = scrollContainer.scrollTop || 0;
          if (currentScrollTop !== 0) {
            touchStartY.current = 0;
            return;
          }
          containerRef.current = scrollContainer as HTMLElement;
        } else {
          // Fallback - используем feed-page-container
          containerRef.current = feedPageContainer as HTMLElement;
        }
      } else {
        // Для других страниц проверяем обычный scroll
        const scrollableParent = target.closest('[data-scrollable]') || window;
        const currentScrollTop =
          scrollableParent === window || !scrollableParent
            ? window.scrollY || document.documentElement.scrollTop
            : (scrollableParent as HTMLElement).scrollTop || 0;

        if (currentScrollTop !== 0) {
          touchStartY.current = 0;
          return;
        }
        containerRef.current = scrollableParent === window ? null : (scrollableParent as HTMLElement);
      }

      touchStartY.current = e.touches[0].clientY;
      touchStartScreenY.current = e.touches[0].clientY;
      scrollTop.current = containerRef.current 
        ? containerRef.current.scrollTop || 0 
        : window.scrollY || document.documentElement.scrollTop || 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (touchStartY.current === 0 || isRefreshing) return;

      const currentY = e.touches[0].clientY;
      const diff = currentY - touchStartY.current;

      // Проверяем, что мы все еще в начале страницы
      let currentScrollTop = 0;
      
      if (containerRef.current) {
        // Проверяем, это feed-page-container для медиа-фида
        if (containerRef.current.classList.contains('feed-page-container')) {
          const videoContainer = containerRef.current.querySelector('[data-video-container]');
          if (videoContainer) {
            // Для медиа-фида проверяем transform
            const transform = window.getComputedStyle(videoContainer).transform;
            const isAtStart = !transform || transform === 'none' || transform.includes('translateY(0%)') || transform.includes('translateY(0px)');
            if (!isAtStart) {
              touchStartY.current = 0;
              setPullDistance(0);
              return;
            }
          }
        } else {
          // Для других контейнеров проверяем scrollTop
          currentScrollTop = containerRef.current.scrollTop || 0;
        }
      } else {
        currentScrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      }

      if (currentScrollTop !== 0) {
        touchStartY.current = 0;
        setPullDistance(0);
        return;
      }

      // Разрешаем только свайп вниз (pull down)
      if (diff > 0) {
        const touchY = e.touches[0].clientY;
        
        // Проверяем, что touch начался в верхней части экрана (первые 250px)
        // Если текущая позиция слишком далеко от начала, это может быть свайп между постами
        // Разрешаем pull-to-refresh только если touch начался в верхней части
        if (touchStartScreenY.current > 250) {
          touchStartY.current = 0;
          setPullDistance(0);
          return;
        }
        
        // Если движение слишком большое (больше 150px) и мы еще не начали pull-to-refresh,
        // возможно это свайп между постами - отменяем
        if (diff > 150 && pullDistance === 0) {
          touchStartY.current = 0;
          setPullDistance(0);
          return;
        }
        
        e.preventDefault();
        e.stopPropagation();
        const distance = diff * resistance;
        setPullDistance(Math.min(distance, threshold * 2)); // Ограничиваем максимальное расстояние
      }
    };

    const handleTouchEnd = async () => {
      if (touchStartY.current === 0 || isRefreshing) {
        touchStartY.current = 0;
        touchStartScreenY.current = 0;
        setPullDistance(0);
        return;
      }

      if (pullDistance >= threshold) {
        setIsRefreshing(true);
        try {
          await onRefresh();
        } catch (error) {
          console.error('Error refreshing:', error);
        } finally {
          setIsRefreshing(false);
          setPullDistance(0);
          touchStartY.current = 0;
          touchStartScreenY.current = 0;
        }
      } else {
        setPullDistance(0);
        touchStartY.current = 0;
        touchStartScreenY.current = 0;
      }
    };

    document.addEventListener('touchstart', handleTouchStart, { passive: false });
    document.addEventListener('touchmove', handleTouchMove, { passive: false });
    document.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
    };
  }, [enabled, isRefreshing, pullDistance, threshold, resistance, onRefresh]);

  return {
    isRefreshing,
    pullDistance,
    pullProgress: Math.min(pullDistance / threshold, 1), // 0-1
  };
}

