"use client";

import { useState, useEffect } from 'react';
import { Navbar, Sidebar } from '@/features/navigation/ui/Navbar';
import { Toaster } from 'react-hot-toast';
import { Providers } from './providers';
import { usePathname } from 'next/navigation';
import { setViewportHeight } from '@/shared/utils/viewport';
import { FloatingPointsBalance } from '@/shared/ui/floating-points';
import { useAnalytics } from '@/shared/analytics';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { BannedPage } from '@/features/auth/ui/BannedPage';
import { SearchProvider } from '@/features/search/context/SearchContext';

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const { banned, bannedUntil, isPermanent, banReason } = useAuthStore();
  // Инициализируем аналитику для автоматического трекинга
  useAnalytics();

  // Скрываем Sidebar и Header на страницах аутентификации
  const isAuthPage = pathname === '/login' || pathname === '/register';

  // Страницы, которые не должны иметь скролл (feed использует свайп)
  const noScrollPages = ['/feed', '/generate'];
  const shouldEnableScroll = pathname && !noScrollPages.includes(pathname) && !isAuthPage;

  // Для предотвращения гидратации ошибок
  useEffect(() => {
    setMounted(true);
  }, []);

  // Устанавливаем динамическую высоту viewport для мобильных устройств
  // Эта функция добавляет динамические обновления (--vh уже установлен через inline script в layout.tsx)
  useEffect(() => {
    const cleanup = setViewportHeight();
    // Дополнительно обновляем после небольшой задержки для надежности
    const immediateUpdate = setTimeout(() => {
      if (typeof window !== 'undefined') {
        const vh = window.innerHeight * 0.01;
        document.documentElement.style.setProperty('--vh', `${vh}px`);
        document.documentElement.style.setProperty('--vh-px', `${window.innerHeight}px`);
      }
    }, 100);
    return () => {
      if (cleanup) {
        cleanup();
      }
      clearTimeout(immediateUpdate);
    };
  }, []);

  // Автоматическое скрытие адресной строки браузера на мобильных устройствах
  // Работает для Android Chrome через свайпы и скролл
  useEffect(() => {
    // Проверяем, что это мобильное устройство
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    if (!isMobile) return;

    // Проверяем, не запущено ли приложение как PWA (в standalone режиме UI уже скрыт)
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || 
                         window.matchMedia('(display-mode: fullscreen)').matches ||
                         (window.navigator as any).standalone === true;
    if (isStandalone) return; // В standalone режиме UI уже скрыт

    // Функция для скрытия адресной строки и обновления высоты viewport
    const hideAddressBar = () => {
      // Для Chrome на Android - прокручиваем немного вниз и обратно
      // Это заставляет браузер скрыть адресную строку
      if (window.scrollY === 0) {
        window.scrollTo(0, 1);
        setTimeout(() => {
          window.scrollTo(0, 0);
          // Обновляем высоту viewport после скрытия адресной строки
          const height = window.visualViewport?.height || window.innerHeight;
          const vh = height * 0.01;
          document.documentElement.style.setProperty('--vh', `${vh}px`);
          document.documentElement.style.setProperty('--vh-px', `${height}px`);
        }, 50);
      }
    };

    // Улучшенная функция для скрытия адресной строки при свайпе
    let touchStartY = 0;
    let touchStartTime = 0;
    let hasScrolled = false;

    const handleTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0].clientY;
      touchStartTime = Date.now();
      hasScrolled = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      const touchY = e.touches[0].clientY;
      const deltaY = touchY - touchStartY;
      const timeDelta = Date.now() - touchStartTime;
      
      // Если свайп вниз (deltaY > 0) и достаточно быстрый - скрываем адресную строку
      if (deltaY > 10 && timeDelta < 300) {
        hasScrolled = true;
        // Принудительно скрываем адресную строку при свайпе вниз
        if (window.scrollY === 0) {
          window.scrollTo(0, 1);
        }
      }
    };

    const handleTouchEnd = () => {
      if (hasScrolled) {
        // После свайпа обновляем viewport height
        setTimeout(() => {
          const height = window.visualViewport?.height || window.innerHeight;
          const vh = height * 0.01;
          document.documentElement.style.setProperty('--vh', `${vh}px`);
          document.documentElement.style.setProperty('--vh-px', `${height}px`);
        }, 100);
      }
    };

    // Обработка скролла для скрытия адресной строки
    let lastScrollTop = 0;
    const handleScroll = () => {
      const currentScrollTop = window.pageYOffset || document.documentElement.scrollTop;
      
      // При скролле вниз адресная строка скрывается автоматически в Chrome на Android
      if (currentScrollTop > lastScrollTop && currentScrollTop > 5) {
        // Обновляем viewport height при скролле
        const height = window.visualViewport?.height || window.innerHeight;
        const vh = height * 0.01;
        document.documentElement.style.setProperty('--vh', `${vh}px`);
        document.documentElement.style.setProperty('--vh-px', `${height}px`);
      }
      
      lastScrollTop = currentScrollTop <= 0 ? 0 : currentScrollTop;
    };

    // Скрываем адресную строку при загрузке
    const initialHide = setTimeout(() => {
      hideAddressBar();
    }, 200);

    // Добавляем обработчики для свайпов (работает на всех страницах, включая feed)
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    
    // Обработчик скролла (для страниц со скроллом)
    window.addEventListener('scroll', handleScroll, { passive: true });
    
    // Дополнительно скрываем при любом touch событии
    window.addEventListener('touchstart', hideAddressBar, { passive: true });

    // Обновляем viewport height при изменении размера (когда адресная строка появляется/скрывается)
    const handleResize = () => {
      const height = window.visualViewport?.height || window.innerHeight;
      const vh = height * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
      document.documentElement.style.setProperty('--vh-px', `${height}px`);
    };
    
    window.addEventListener('resize', handleResize, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleResize, { passive: true });
    }

    return () => {
      clearTimeout(initialHide);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('touchstart', hideAddressBar);
      window.removeEventListener('resize', handleResize);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleResize);
      }
    };
  }, []);

  // Устанавливаем атрибут для скролла на страницах, которые его требуют
  useEffect(() => {
    if (pathname === '/generate') {
      document.body.setAttribute('data-page', 'generate');
    } else if (shouldEnableScroll) {
      document.body.setAttribute('data-page', 'scrollable');
    } else {
      document.body.removeAttribute('data-page');
    }
    
    return () => {
      // Не удаляем атрибут при размонтировании, так как другие страницы могут его использовать
    };
  }, [pathname, shouldEnableScroll]);

  if (!mounted) {
    return null;
  }

  // Показываем страницу бана если пользователь забанен
  if (banned) {
    return (
      <>
        <BannedPage 
          bannedUntil={bannedUntil || undefined}
          isPermanent={isPermanent}
          banReason={banReason}
        />
        <Toaster position="top-right" />
      </>
    );
  }

  if (isAuthPage) {
    return (
      <>
        {children}
        <Toaster position="top-right" />
      </>
    );
  }

  return (
    <Providers>
      <SearchProvider>
        <div className="min-h-screen flex flex-col">
          <div className="flex-1 flex">
            <Sidebar />
            <main className="flex-1 w-full md:ml-64">
              {children}
            </main>
          </div>
          <Navbar />
          <FloatingPointsBalance />
        </div>
        <Toaster position="top-right" />
      </SearchProvider>
    </Providers>
  );
}