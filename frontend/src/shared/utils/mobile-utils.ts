/**
 * Утилиты для работы с мобильными устройствами
 */

/**
 * Проверяет, является ли устройство мобильным
 */
export function isMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768;
}

/**
 * Проверяет, является ли устройство планшетом
 */
export function isTablet(): boolean {
  if (typeof window === 'undefined') return false;
  const width = window.innerWidth;
  return width >= 768 && width < 1024;
}

/**
 * Проверяет, является ли устройство десктопом
 */
export function isDesktop(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= 1024;
}

/**
 * Проверяет, является ли устройство iOS
 */
export function isIOS(): boolean {
  if (typeof window === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || 
         (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/**
 * Проверяет, является ли браузер Safari
 */
export function isSafari(): boolean {
  if (typeof window === 'undefined') return false;
  return /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
}

/**
 * Проверяет, является ли устройство Android
 */
export function isAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  return /Android/.test(navigator.userAgent);
}

/**
 * Получает ориентацию экрана
 */
export function getOrientation(): 'portrait' | 'landscape' {
  if (typeof window === 'undefined') return 'portrait';
  return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
}

/**
 * Предотвращает zoom при двойном тапе на мобильных
 */
export function preventDoubleTapZoom(element: HTMLElement): () => void {
  let lastTouchEnd = 0;
  
  const handleTouchEnd = (event: TouchEvent) => {
    const now = Date.now();
    if (now - lastTouchEnd <= 300) {
      event.preventDefault();
    }
    lastTouchEnd = now;
  };

  element.addEventListener('touchend', handleTouchEnd, { passive: false });

  return () => {
    element.removeEventListener('touchend', handleTouchEnd);
  };
}

/**
 * Блокирует прокрутку страницы
 */
export function lockBodyScroll(): () => void {
  const originalStyle = window.getComputedStyle(document.body).overflow;
  document.body.style.overflow = 'hidden';
  
  return () => {
    document.body.style.overflow = originalStyle;
  };
}

/**
 * Разблокирует прокрутку страницы
 */
export function unlockBodyScroll(): void {
  document.body.style.overflow = '';
}

/**
 * Получает реальную высоту viewport (учитывая адресную строку браузера)
 */
export function getRealViewportHeight(): number {
  if (typeof window === 'undefined') return 0;
  return window.innerHeight;
}

/**
 * Получает реальную ширину viewport
 */
export function getRealViewportWidth(): number {
  if (typeof window === 'undefined') return 0;
  return window.innerWidth;
}

