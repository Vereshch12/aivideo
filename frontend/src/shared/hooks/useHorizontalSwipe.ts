import { useRef, useState } from 'react';

interface UseHorizontalSwipeOptions<T> {
  items: T[];
  currentIndex: number;
  onIndexChange: (index: number) => void;
  threshold?: number;
  velocityThreshold?: number;
  enabled?: boolean;
}

/**
 * Хук для обработки горизонтального свайпа между элементами
 * Определяет направление свайпа и переключает между элементами
 */
export function useHorizontalSwipe<T>({
  items,
  currentIndex,
  onIndexChange,
  threshold = 50,
  velocityThreshold = 0.3,
  enabled = true,
}: UseHorizontalSwipeOptions<T>) {
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const touchStartTime = useRef<number>(0);
  const swipeDirection = useRef<'vertical' | 'horizontal' | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!enabled || items.length <= 1) return;

    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    touchStartTime.current = Date.now();
    swipeDirection.current = null;
    setIsDragging(false);
    setDragOffset(0);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!enabled || items.length <= 1 || touchStartX.current === null) return;

    const currentX = e.touches[0].clientX;
    const currentY = e.touches[0].clientY;
    const deltaX = touchStartX.current - currentX;
    const deltaY = Math.abs((touchStartY.current ?? 0) - currentY);
    const absDeltaX = Math.abs(deltaX);

    // Определяем направление свайпа только если еще не определено
    if (swipeDirection.current === null) {
      const MIN_DELTA = 10;
      if (absDeltaX > MIN_DELTA || deltaY > MIN_DELTA) {
        if (absDeltaX > deltaY * 1.5) {
          // Горизонтальное движение преобладает
          swipeDirection.current = 'horizontal';
          setIsDragging(true);
        } else if (deltaY > absDeltaX * 1.5) {
          // Вертикальное движение преобладает - не обрабатываем
          swipeDirection.current = 'vertical';
          touchStartX.current = null;
          touchStartY.current = null;
          setDragOffset(0);
          return;
        }
      }
    }

    // Обрабатываем только горизонтальный свайп
    if (swipeDirection.current !== 'horizontal') return;

    // Обновляем dragOffset для анимации
    setDragOffset(deltaX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!enabled || items.length <= 1 || touchStartX.current === null) {
      touchStartX.current = null;
      touchStartY.current = null;
      setIsDragging(false);
      setDragOffset(0);
      return;
    }

    // Если свайп был вертикальным, не обрабатываем
    if (swipeDirection.current === 'vertical') {
      touchStartX.current = null;
      touchStartY.current = null;
      setIsDragging(false);
      setDragOffset(0);
      return;
    }

    // Обрабатываем только горизонтальный свайп
    if (swipeDirection.current !== 'horizontal') {
      touchStartX.current = null;
      touchStartY.current = null;
      setIsDragging(false);
      setDragOffset(0);
      return;
    }

    const currentX = e.changedTouches[0].clientX;
    const dx = touchStartX.current - currentX;
    const timeDiff = Date.now() - touchStartTime.current;
    const velocity = Math.abs(dx) / Math.max(timeDiff, 1);

    // Определяем, нужно ли переключать вкладку
    const shouldSwipe =
      Math.abs(dx) > threshold ||
      (Math.abs(dx) > 30 && velocity > velocityThreshold);

    if (shouldSwipe) {
      const goingRight = dx > 0;

      if (goingRight && currentIndex < items.length - 1) {
        // Свайп вправо - следующая вкладка
        onIndexChange(currentIndex + 1);
      } else if (!goingRight && currentIndex > 0) {
        // Свайп влево - предыдущая вкладка
        onIndexChange(currentIndex - 1);
      }
    }

    touchStartX.current = null;
    touchStartY.current = null;
    setIsDragging(false);
    setDragOffset(0);
    swipeDirection.current = null;
  };

  const handlePointerStart = (e: React.PointerEvent) => {
    if (!enabled || items.length <= 1 || e.pointerType === 'mouse') return;

    touchStartX.current = e.clientX;
    touchStartY.current = e.clientY;
    touchStartTime.current = Date.now();
    swipeDirection.current = null;
    setIsDragging(false);
    setDragOffset(0);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!enabled || items.length <= 1 || touchStartX.current === null) return;

    const currentX = e.clientX;
    const currentY = e.clientY;
    const deltaX = touchStartX.current - currentX;
    const deltaY = Math.abs((touchStartY.current ?? 0) - currentY);
    const absDeltaX = Math.abs(deltaX);

    // Определяем направление свайпа только если еще не определено
    if (swipeDirection.current === null) {
      const MIN_DELTA = 10;
      if (absDeltaX > MIN_DELTA || deltaY > MIN_DELTA) {
        if (absDeltaX > deltaY * 1.5) {
          // Горизонтальное движение преобладает
          swipeDirection.current = 'horizontal';
          setIsDragging(true);
        } else if (deltaY > absDeltaX * 1.5) {
          // Вертикальное движение преобладает - не обрабатываем
          swipeDirection.current = 'vertical';
          touchStartX.current = null;
          touchStartY.current = null;
          setDragOffset(0);
          return;
        }
      }
    }

    // Обрабатываем только горизонтальный свайп
    if (swipeDirection.current !== 'horizontal') return;

    // Обновляем dragOffset для анимации
    setDragOffset(deltaX);
  };

  const handlePointerEnd = (e: React.PointerEvent) => {
    if (!enabled || items.length <= 1 || touchStartX.current === null) {
      touchStartX.current = null;
      touchStartY.current = null;
      setIsDragging(false);
      setDragOffset(0);
      return;
    }

    // Если свайп был вертикальным, не обрабатываем
    if (swipeDirection.current === 'vertical') {
      touchStartX.current = null;
      touchStartY.current = null;
      setIsDragging(false);
      setDragOffset(0);
      return;
    }

    // Обрабатываем только горизонтальный свайп
    if (swipeDirection.current !== 'horizontal') {
      touchStartX.current = null;
      touchStartY.current = null;
      setIsDragging(false);
      setDragOffset(0);
      return;
    }

    const currentX = e.clientX;
    const dx = touchStartX.current - currentX;
    const timeDiff = Date.now() - touchStartTime.current;
    const velocity = Math.abs(dx) / Math.max(timeDiff, 1);

    // Определяем, нужно ли переключать вкладку
    const shouldSwipe =
      Math.abs(dx) > threshold ||
      (Math.abs(dx) > 30 && velocity > velocityThreshold);

    if (shouldSwipe) {
      const goingRight = dx > 0;

      if (goingRight && currentIndex < items.length - 1) {
        // Свайп вправо - следующая вкладка
        onIndexChange(currentIndex + 1);
      } else if (!goingRight && currentIndex > 0) {
        // Свайп влево - предыдущая вкладка
        onIndexChange(currentIndex - 1);
      }
    }

    touchStartX.current = null;
    touchStartY.current = null;
    setIsDragging(false);
    setDragOffset(0);
    swipeDirection.current = null;
  };

  return {
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handlePointerStart,
    handlePointerMove,
    handlePointerEnd,
    isDragging,
    dragOffset,
  };
}

