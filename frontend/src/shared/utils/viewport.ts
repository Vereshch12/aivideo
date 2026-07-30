/**
 * Утилиты для работы с viewport на мобильных устройствах
 * Решает проблему с динамической высотой viewport в мобильных браузерах
 * (особенно Safari на iOS, где адресная строка меняет высоту viewport)
 */

/**
 * Устанавливает CSS переменную --vh с реальной высотой viewport
 * Это решает проблему, когда 100vh не учитывает скрытую адресную строку браузера
 * 
 * ВАЖНО: Эта функция дополняет inline script в layout.tsx, который устанавливает --vh синхронно.
 * Эта функция добавляет динамические обновления для случаев когда UI браузера меняется.
 */
export function setViewportHeight(): (() => void) | undefined {
  if (typeof window === 'undefined') return undefined;

  // Проверяем, что переменная уже установлена (должна быть установлена через inline script)
  // Если нет - устанавливаем сразу
  const currentVH = getComputedStyle(document.documentElement).getPropertyValue('--vh');
  if (!currentVH || currentVH === '1vh') {
    const vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty('--vh', `${vh}px`);
    document.documentElement.style.setProperty('--vh-px', `${window.innerHeight}px`);
  }

  const setVH = () => {
    // Получаем реальную высоту viewport
    const vh = window.innerHeight * 0.01;
    // Устанавливаем CSS переменную
    document.documentElement.style.setProperty('--vh', `${vh}px`);
    // Также устанавливаем реальную высоту в пикселях для удобства
    document.documentElement.style.setProperty('--vh-px', `${window.innerHeight}px`);
  };

  // Используем visualViewport API если доступен (лучше для мобильных)
  const useVisualViewport = typeof window.visualViewport !== 'undefined';
  
  const setVHWithVisualViewport = () => {
    if (useVisualViewport && window.visualViewport) {
      const vh = window.visualViewport.height * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
      document.documentElement.style.setProperty('--vh-px', `${window.visualViewport.height}px`);
    } else {
      setVH();
    }
  };

  // Обновляем при изменении размера окна
  window.addEventListener('resize', setVHWithVisualViewport, { passive: true });
  window.addEventListener('orientationchange', setVHWithVisualViewport);
  
  // Используем visualViewport API для более точного отслеживания
  if (useVisualViewport && window.visualViewport) {
    window.visualViewport.addEventListener('resize', setVHWithVisualViewport);
    window.visualViewport.addEventListener('scroll', setVHWithVisualViewport);
  }
  
  // Для iOS Safari - обновляем при скролле (когда адресная строка скрывается/показывается)
  // Но делаем это реже, чтобы не перегружать систему
  let lastVisualHeight = useVisualViewport && window.visualViewport 
    ? window.visualViewport.height 
    : window.innerHeight;
  
  const checkHeight = () => {
    const currentHeight = useVisualViewport && window.visualViewport 
      ? window.visualViewport.height 
      : window.innerHeight;
    
    // Обновляем только при значительном изменении (более 1px) для производительности
    if (Math.abs(currentHeight - lastVisualHeight) > 1) {
      setVHWithVisualViewport();
      lastVisualHeight = currentHeight;
    }
  };

  // Проверяем высоту при событиях, которые могут изменить viewport (реже чем раньше)
  window.addEventListener('scroll', checkHeight, { passive: true });
  
  // Проверяем высоту периодически (каждые 100ms) для отслеживания изменений в PWA режиме
  const heightCheckInterval = setInterval(checkHeight, 100);
  
  // Очистка при размонтировании
  return () => {
    window.removeEventListener('resize', setVHWithVisualViewport);
    window.removeEventListener('orientationchange', setVHWithVisualViewport);
    window.removeEventListener('scroll', checkHeight);
    if (useVisualViewport && window.visualViewport) {
      window.visualViewport.removeEventListener('resize', setVHWithVisualViewport);
      window.visualViewport.removeEventListener('scroll', setVHWithVisualViewport);
    }
    clearInterval(heightCheckInterval);
  };
}

/**
 * Получает реальную высоту viewport в пикселях
 */
export function getViewportHeight(): number {
  if (typeof window === 'undefined') return 0;
  return window.innerHeight;
}

/**
 * Получает высоту viewport с учетом safe area insets
 */
export function getSafeViewportHeight(): number {
  if (typeof window === 'undefined') return 0;
  const vh = window.innerHeight;
  const safeAreaTop = parseInt(
    getComputedStyle(document.documentElement)
      .getPropertyValue('--safe-area-inset-top')
      .replace('px', '') || '0'
  );
  const safeAreaBottom = parseInt(
    getComputedStyle(document.documentElement)
      .getPropertyValue('--safe-area-inset-bottom')
      .replace('px', '') || '0'
  );
  return vh - safeAreaTop - safeAreaBottom;
}

