import { useEffect, useRef, useState } from 'react';

interface UseLazyMediaOptions {
  enabled?: boolean;
  rootMargin?: string; // Расстояние от viewport для предзагрузки (например, '200px')
  threshold?: number; // Процент видимости для загрузки (0-1)
}

/**
 * Хук для ленивой загрузки медиа
 * Загружает медиа только когда элемент становится видимым или близко к видимости
 */
export function useLazyMedia(options: UseLazyMediaOptions = {}) {
  const { enabled = true, rootMargin = '200px', threshold = 0.1 } = options;
  const [isVisible, setIsVisible] = useState(false);
  const [shouldLoad, setShouldLoad] = useState(false);
  const elementRef = useRef<HTMLElement | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    if (!enabled || !elementRef.current) {
      setShouldLoad(true); // Если отключено, загружаем сразу
      return;
    }

    // Создаем Intersection Observer для отслеживания видимости
    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            setShouldLoad(true);
            // Отключаем observer после первой загрузки
            if (observerRef.current && elementRef.current) {
              observerRef.current.unobserve(elementRef.current);
            }
          }
        });
      },
      {
        rootMargin,
        threshold,
      }
    );

    observerRef.current.observe(elementRef.current);

    return () => {
      if (observerRef.current && elementRef.current) {
        observerRef.current.unobserve(elementRef.current);
      }
    };
  }, [enabled, rootMargin, threshold]);

  return {
    elementRef,
    isVisible,
    shouldLoad,
  };
}

