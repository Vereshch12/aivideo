/**
 * React хук для работы с viewport на мобильных устройствах
 * Автоматически отслеживает изменения высоты viewport и предоставляет удобные значения
 */

import { useState, useEffect } from 'react';
import { getViewportHeight, getSafeViewportHeight } from '../utils/viewport';

export interface ViewportInfo {
  /** Текущая высота viewport в пикселях */
  height: number;
  /** Ширина viewport в пикселях */
  width: number;
  /** Высота viewport с учетом safe areas */
  safeHeight: number;
  /** Является ли устройство мобильным */
  isMobile: boolean;
  /** Является ли устройство планшетом */
  isTablet: boolean;
  /** Является ли устройство десктопом */
  isDesktop: boolean;
  /** Текущая ориентация экрана */
  orientation: 'portrait' | 'landscape';
  /** Значение CSS переменной --vh (для использования в стилях) */
  vhValue: number;
}

/**
 * Хук для получения информации о viewport
 * Автоматически обновляется при изменении размера окна или ориентации
 * 
 * @example
 * ```tsx
 * const { height, isMobile, vhValue } = useViewport();
 * 
 * return (
 *   <div style={{ height: `${vhValue * 100}px` }}>
 *     Content
 *   </div>
 * );
 * ```
 */
export function useViewport(): ViewportInfo {
  const [viewport, setViewport] = useState<ViewportInfo>(() => {
    if (typeof window === 'undefined') {
      return {
        height: 0,
        width: 0,
        safeHeight: 0,
        isMobile: false,
        isTablet: false,
        isDesktop: true,
        orientation: 'portrait',
        vhValue: 1,
      };
    }

    const width = window.innerWidth;
    const height = getViewportHeight();
    const safeHeight = getSafeViewportHeight();
    const vhValue = height * 0.01;

    return {
      height,
      width,
      safeHeight,
      isMobile: width < 768,
      isTablet: width >= 768 && width < 1024,
      isDesktop: width >= 1024,
      orientation: width > height ? 'landscape' : 'portrait',
      vhValue,
    };
  });

  useEffect(() => {
    const updateViewport = () => {
      const width = window.innerWidth;
      const height = getViewportHeight();
      const safeHeight = getSafeViewportHeight();
      const vhValue = height * 0.01;

      setViewport({
        height,
        width,
        safeHeight,
        isMobile: width < 768,
        isTablet: width >= 768 && width < 1024,
        isDesktop: width >= 1024,
        orientation: width > height ? 'landscape' : 'portrait',
        vhValue,
      });
    };

    // Обновляем сразу
    updateViewport();

    // Слушаем изменения
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);

    // Для iOS Safari - отслеживаем изменения высоты при скролле
    let lastHeight = window.innerHeight;
    const checkHeight = () => {
      const currentHeight = window.innerHeight;
      if (Math.abs(currentHeight - lastHeight) > 50) {
        updateViewport();
        lastHeight = currentHeight;
      }
    };

    const heightCheckInterval = setInterval(checkHeight, 100);

    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      clearInterval(heightCheckInterval);
    };
  }, []);

  return viewport;
}

/**
 * Хук для получения только высоты viewport
 * Более легковесная версия useViewport
 */
export function useViewportHeight(): number {
  const { height } = useViewport();
  return height;
}

/**
 * Хук для проверки типа устройства
 */
export function useDeviceType(): {
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
} {
  const { isMobile, isTablet, isDesktop } = useViewport();
  return { isMobile, isTablet, isDesktop };
}

