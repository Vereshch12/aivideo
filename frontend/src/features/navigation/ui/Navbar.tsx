'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { usePointsStore } from '@/features/points/model/usePointsStore';
import { Avatar } from '@/shared/ui/avatar';
import { 
  HomeIcon, 
  VideoCameraIcon, 
  UserIcon,
  Cog6ToothIcon,
  EllipsisHorizontalIcon,
  ArrowLeftOnRectangleIcon,
  CurrencyDollarIcon,
  SunIcon,
  MoonIcon,
  MagnifyingGlassIcon
} from '@heroicons/react/24/outline';
import { formatBalance } from '@/shared/utils/formatBalance';
import { useTheme } from '@/shared/hooks/useTheme';
import { useGenerationStore } from '@/features/generation/model/useGenerationStore';
import { useAnalytics } from '@/shared/analytics';
import { useLanguageStore } from '@/features/settings/model/useLanguageStore';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { localeNames, Locale, locales } from '@/i18n';
import { GlobeAltIcon } from '@heroicons/react/24/outline';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, logout, user } = useAuthStore();
  const { balance } = usePointsStore(); // Убираем loadBalance - будет вызываться из Providers
  const { isGenerating: isGeneratingStepByStep } = useGenerationStore();
  const [isGeneratingOtherModes, setIsGeneratingOtherModes] = useState(false);
  const { trackClick } = useAnalytics();
  const { t } = useTranslation();

  // Проверяем состояние генерации из других режимов
  useEffect(() => {
    const checkOtherModes = () => {
      if (typeof window === 'undefined') return;
      const scenarioOnly = sessionStorage.getItem('scenarioOnlyIsGenerating') === 'true';
      const videoFromScenario = sessionStorage.getItem('videoFromScenarioIsGenerating') === 'true';
      setIsGeneratingOtherModes(scenarioOnly || videoFromScenario);
    };

    checkOtherModes();
    
    // Проверяем при фокусе окна (когда пользователь возвращается на вкладку)
    const handleFocus = () => checkOtherModes();
    window.addEventListener('focus', handleFocus);
    
    // Проверяем каждые 3 секунды, чтобы обновлять индикатор
    const interval = setInterval(checkOtherModes, 3000);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const isGenerating = isGeneratingStepByStep || isGeneratingOtherModes;

  const isActive = (path: string) => pathname === path;
  
  // ДЕМО: Скрываем навбар полностью на всех страницах в мобильной версии
  // TODO: Вернуть навбар при необходимости - убрать всю эту проверку

  return (
    <>
      {/* Navbar - СКРЫТО В МОБИЛКЕ НА ВСЕХ СТРАНИЦАХ (демо) */}
      {/* TODO: Вернуть при необходимости - раскомментировать nav ниже */}
      {false && (
      <nav 
        className="fixed bottom-0 left-0 right-0 bg-[var(--background)] border-t border-[var(--border-color)] md:hidden z-50"
        style={{
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
      <div className="flex justify-around items-center h-16">
        <Link 
          href="/feed" 
          onClick={() => trackClick('nav_feed', 'Feed', 'navigation', { page: '/feed' })}
          className={`flex flex-col items-center transition-colors ${isActive('/feed') ? 'text-primary-600' : 'text-[var(--foreground)]'}`}
        >
          <HomeIcon className="w-6 h-6" />
          <span className="text-xs mt-1">{t('nav.feed')}</span>
        </Link>
        
        <Link 
          href="/generate" 
          onClick={() => trackClick('nav_generate', 'Create', 'navigation', { page: '/generate' })}
          className={`flex flex-col items-center transition-colors relative ${isActive('/generate') ? 'text-primary-600' : 'text-[var(--foreground)]'}`}
        >
          <div className="relative">
            <VideoCameraIcon className="w-6 h-6" />
            {isGenerating && (
              <div className="absolute -top-1 -right-1 w-3 h-3 bg-primary-500 rounded-full animate-pulse border-2 border-[var(--background)]"></div>
            )}
          </div>
          <span className="text-xs mt-1">{t('nav.create')}</span>
        </Link>
        
        {isAuthenticated ? (
          <>
            <Link 
              href="/points" 
              onClick={() => trackClick('nav_points', 'Points', 'navigation', { page: '/points' })}
              className="flex flex-col items-center -mt-2"
            >
              <div className={`p-2 rounded-full shadow-md transition-all duration-200 ${
                isActive('/points') 
                  ? 'bg-gradient-to-br from-violet-500 via-purple-500 to-primary-600 shadow-purple-500/30' 
                  : 'bg-gradient-to-br from-violet-400 via-purple-500 to-primary-600 shadow-purple-500/20 hover:shadow-purple-500/40'
              }`}>
                <CurrencyDollarIcon className="w-6 h-6 text-white" />
              </div>
              <span className={`text-xs mt-1 font-medium ${isActive('/points') ? 'text-primary-600' : 'text-[var(--foreground)]'}`}>{t('nav.points')}</span>
            </Link>
            
            <Link 
              href="/search" 
              onClick={() => trackClick('nav_search', 'Search', 'navigation', { page: '/search' })}
              className={`flex flex-col items-center transition-colors ${isActive('/search') ? 'text-primary-600' : 'text-[var(--foreground)]'}`}
            >
              <MagnifyingGlassIcon className="w-6 h-6" />
              <span className="text-xs mt-1">{t('nav.search')}</span>
            </Link>
            
            <Link href="/profile" className={`flex flex-col items-center transition-colors ${isActive('/profile') ? 'text-primary-600' : 'text-[var(--foreground)]'}`}>
              <UserIcon className="w-6 h-6" />
              <span className="text-xs mt-1">{t('nav.profile')}</span>
            </Link>
          </>
        ) : (
          <>
            <Link 
              href="/search" 
              onClick={() => trackClick('nav_search', 'Search', 'navigation', { page: '/search' })}
              className={`flex flex-col items-center transition-colors ${isActive('/search') ? 'text-primary-600' : 'text-[var(--foreground)]'}`}
            >
              <MagnifyingGlassIcon className="w-6 h-6" />
              <span className="text-xs mt-1">{t('nav.search')}</span>
            </Link>
            
            <Link 
              href="/login" 
              className="flex flex-col items-center transition-colors text-primary-500 hover:text-primary-600"
            >
              <UserIcon className="w-6 h-6" />
              <span className="text-xs mt-1">{t('auth.login')}</span>
            </Link>
          </>
        )}
      </div>
    </nav>
      )}
    </>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, logout, user } = useAuthStore();
  const { balance, loadBalance } = usePointsStore();
  const { theme, setTheme } = useTheme();
  const { isGenerating: isGeneratingStepByStep } = useGenerationStore();
  const { locale, setLocale } = useLanguageStore();
  const { t } = useTranslation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isGeneratingOtherModes, setIsGeneratingOtherModes] = useState(false);
  const [showLanguageMenu, setShowLanguageMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const languageMenuRef = useRef<HTMLDivElement>(null);

  // Проверяем состояние генерации из других режимов
  useEffect(() => {
    const checkOtherModes = () => {
      if (typeof window === 'undefined') return;
      const scenarioOnly = sessionStorage.getItem('scenarioOnlyIsGenerating') === 'true';
      const videoFromScenario = sessionStorage.getItem('videoFromScenarioIsGenerating') === 'true';
      setIsGeneratingOtherModes(scenarioOnly || videoFromScenario);
    };

    checkOtherModes();
    
    // Проверяем при фокусе окна (когда пользователь возвращается на вкладку)
    const handleFocus = () => checkOtherModes();
    window.addEventListener('focus', handleFocus);
    
    // Проверяем каждые 3 секунды, чтобы обновлять индикатор
    const interval = setInterval(checkOtherModes, 3000);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const isGenerating = isGeneratingStepByStep || isGeneratingOtherModes;

  const isActive = (path: string) => pathname === path;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      
      // Проверяем клик вне основного меню
      if (menuRef.current && !menuRef.current.contains(target)) {
        setIsMenuOpen(false);
        setShowLanguageMenu(false);
      }
      
      // Проверяем клик вне меню языка (но внутри основного меню)
      if (showLanguageMenu && languageMenuRef.current && !languageMenuRef.current.contains(target)) {
        // Если клик был внутри основного меню, но не в меню языка, закрываем только меню языка
        if (menuRef.current && menuRef.current.contains(target)) {
          setShowLanguageMenu(false);
        }
      }
    };

    if (isMenuOpen || showLanguageMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMenuOpen, showLanguageMenu]);

  // Баланс загружается централизованно через Providers

  return (
    <div className="hidden md:flex flex-col fixed left-0 top-0 h-full w-64 border-r border-[var(--border-color)] bg-[var(--background)] z-[60]">
      <div className="p-4">
        <Link href="/feed" className="flex items-center gap-2">
          <div className="bg-primary-600 text-[var(--text-on-primary)] rounded-lg p-2">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
            </svg>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-bold text-xl text-[var(--foreground)]">robingood.ai</span>
            <span className="text-xs text-[var(--text-secondary)] font-medium">demo</span>
          </div>
        </Link>
      </div>
      
      <nav className="flex-1 px-4 py-2 space-y-2">
        <Link 
          href="/feed" 
          className={`flex items-center gap-3 px-3 py-2 rounded-lg ${
            isActive('/feed') 
              ? 'bg-primary-900/30 text-primary-400' 
              : 'text-[var(--foreground)] hover:bg-[var(--card-bg)]'
          }`}
        >
          <HomeIcon className="w-5 h-5" />
          <span>{t('nav.feed')}</span>
        </Link>
        
        <Link 
          href="/generate" 
          className={`flex items-center gap-3 px-3 py-2 rounded-lg relative ${
            isActive('/generate') 
              ? 'bg-primary-900/30 text-primary-400' 
              : 'text-[var(--foreground)] hover:bg-[var(--card-bg)]'
          }`}
        >
          <div className="relative">
            <VideoCameraIcon className="w-5 h-5" />
            {isGenerating && (
              <div className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-primary-500 rounded-full animate-pulse border-2 border-[var(--background)]"></div>
            )}
          </div>
          <span>{t('nav.generate')}</span>
        </Link>
        
        <Link 
          href="/search" 
          className={`flex items-center gap-3 px-3 py-2 rounded-lg ${
            isActive('/search') 
              ? 'bg-primary-900/30 text-primary-400' 
              : 'text-[var(--foreground)] hover:bg-[var(--card-bg)]'
          }`}
        >
          <MagnifyingGlassIcon className="w-5 h-5" />
          <span>{t('nav.search')}</span>
        </Link>
        
        {isAuthenticated && (
          <>
            <Link 
              href="/points" 
              className={`flex items-center gap-3 px-3 py-2 rounded-lg ${
                isActive('/points') 
                  ? 'bg-primary-900/30 text-primary-400' 
                  : 'text-[var(--foreground)] hover:bg-[var(--card-bg)]'
              }`}
            >
              <CurrencyDollarIcon className="w-5 h-5" />
              <span>{t('nav.points')}</span>
            </Link>
            
            <Link 
              href="/profile" 
              className={`flex items-center gap-3 px-3 py-2 rounded-lg ${
                isActive('/profile') 
                  ? 'bg-primary-900/30 text-primary-400' 
                  : 'text-[var(--foreground)] hover:bg-[var(--card-bg)]'
              }`}
            >
              <UserIcon className="w-5 h-5" />
              <span>{t('nav.profile')}</span>
            </Link>
            
            <Link 
              href="/servers" 
              className={`flex items-center gap-3 px-3 py-2 rounded-lg ${
                isActive('/servers') || isActive('/servers/') || pathname?.startsWith('/servers/')
                  ? 'bg-primary-900/30 text-primary-400' 
                  : 'text-[var(--foreground)] hover:bg-[var(--card-bg)]'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01"></path>
              </svg>
              <span>{t('nav.servers')}</span>
            </Link>
          </>
        )}
      </nav>
      
      <div className="p-4 border-t border-[var(--border-color)]">
        {isAuthenticated ? (
          <div className="flex items-center justify-between">
            <Link 
              href="/profile" 
              className="flex items-center gap-3 p-2 -m-2 rounded-xl hover:bg-[var(--card-bg)] transition-all duration-200 group cursor-pointer"
            >
              <div className="relative">
                <Avatar
                  avatarUrl={user?.avatarUrl}
                  username={user?.username || 'User'}
                  size="md"
                />
                <div className="absolute inset-0 rounded-full ring-2 ring-transparent group-hover:ring-primary-500/50 transition-all duration-200" />
              </div>
              <div>
                <p className="font-medium text-[var(--foreground)] group-hover:text-primary-500 transition-colors">
                  {user?.username || 'User'}
                </p>
                <span className="text-sm font-semibold bg-gradient-to-r from-violet-400 via-purple-500 to-primary-600 bg-clip-text text-transparent tabular-nums">
                  {formatBalance(balance, 2)} points
                </span>
              </div>
            </Link>
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className={`p-2 rounded-lg transition-all duration-200 ${isMenuOpen ? 'bg-primary-500/20 text-primary-500' : 'hover:bg-[var(--card-bg)] text-[var(--foreground)]'}`}
              >
                <EllipsisHorizontalIcon className="w-5 h-5" />
              </button>
              
              {isMenuOpen && (
                <div className="absolute bottom-full mb-2 right-0 bg-[var(--card-bg)] border border-[var(--border-color)] rounded-xl shadow-xl min-w-[180px] overflow-visible animate-in fade-in slide-in-from-bottom-2 duration-200 z-[150]">
                  <div className="p-1">
                    <button
                      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                      className="w-full flex items-center justify-between px-3 py-2.5 text-left text-[var(--foreground)] hover:bg-primary-500/10 hover:text-primary-500 rounded-lg transition-all duration-200 group"
                    >
                      <div className="flex items-center gap-3">
                        {theme === 'dark' ? (
                          <MoonIcon className="w-5 h-5" />
                        ) : (
                          <SunIcon className="w-5 h-5" />
                        )}
                        <span className="font-medium">{t('nav.theme')}</span>
                      </div>
                      <span className="text-xs text-[var(--text-secondary)] capitalize">{theme}</span>
                    </button>
                    <div className="relative" ref={languageMenuRef}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowLanguageMenu(!showLanguageMenu);
                        }}
                        className="w-full flex items-center justify-between px-3 py-2.5 text-left text-[var(--foreground)] hover:bg-primary-500/10 hover:text-primary-500 rounded-lg transition-all duration-200 group"
                      >
                        <div className="flex items-center gap-3">
                          <GlobeAltIcon className="w-5 h-5" />
                          <span className="font-medium">{t('nav.language')}</span>
                        </div>
                        <span className="text-xs text-[var(--text-secondary)]">{localeNames?.[locale] || locale}</span>
                      </button>
                      {showLanguageMenu && (
                        <div 
                          className="absolute bottom-full mb-1 right-0 bg-[var(--background)] border border-[var(--border-color)] rounded-lg shadow-xl min-w-[180px] z-[200]"
                          onClick={(e) => e.stopPropagation()}
                          style={{ position: 'absolute' }}
                        >
                          {locales.map((lang) => {
                            const langName = localeNames && localeNames[lang] ? localeNames[lang] : lang;
                            return (
                              <button
                                key={lang}
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setLocale(lang);
                                  setShowLanguageMenu(false);
                                  setIsMenuOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2.5 text-sm hover:bg-primary-500/10 transition-colors first:rounded-t-lg last:rounded-b-lg ${
                                  locale === lang
                                    ? 'bg-primary-500/20 text-primary-500 font-medium'
                                    : 'text-[var(--foreground)]'
                                }`}
                              >
                                {langName}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => {
                        setIsMenuOpen(false);
                        router.push('/settings');
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 text-left text-[var(--foreground)] hover:bg-primary-500/10 hover:text-primary-500 rounded-lg transition-all duration-200 group"
                    >
                      <Cog6ToothIcon className="w-5 h-5 group-hover:rotate-90 transition-transform duration-300" />
                      <span className="font-medium">{t('nav.settings')}</span>
                    </button>
                    <button
                      onClick={() => {
                        setIsMenuOpen(false);
                        setShowLogoutConfirm(true);
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 text-left text-[var(--foreground)] hover:bg-red-500/10 hover:text-red-500 rounded-lg transition-all duration-200 group"
                    >
                      <ArrowLeftOnRectangleIcon className="w-5 h-5 group-hover:translate-x-0.5 transition-transform duration-200" />
                      <span className="font-medium">{t('nav.signOut')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <Link 
            href="/login" 
            className="flex flex-col items-center gap-2 p-3 rounded-xl hover:bg-[var(--card-bg)] transition-all duration-200 text-center"
          >
            <UserIcon className="w-6 h-6 text-[var(--text-secondary)]" />
            <p className="text-sm text-[var(--text-secondary)]">
              {t('nav.notSignedIn')}
            </p>
            <span className="text-sm font-medium text-primary-500 hover:text-primary-600 transition-colors">
              {t('nav.signIn')}
            </span>
          </Link>
        )}
      </div>

      {/* Logout Confirmation Dialog */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div 
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowLogoutConfirm(false)}
          />
          <div className="relative bg-[var(--card-bg)] border border-[var(--border-color)] rounded-2xl shadow-2xl p-6 max-w-sm mx-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
                <ArrowLeftOnRectangleIcon className="w-6 h-6 text-red-500" />
              </div>
              <h3 className="text-lg font-semibold text-[var(--foreground)] mb-2">
                {t('nav.signOutConfirm')}
              </h3>
              <p className="text-sm text-[var(--text-secondary)] mb-6">
                {t('nav.signOutMessage')}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowLogoutConfirm(false)}
                  className="flex-1 px-4 py-2.5 rounded-lg border border-[var(--border-color)] text-[var(--foreground)] font-medium hover:bg-[var(--card-bg)] transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={() => {
                    setShowLogoutConfirm(false);
                    logout();
                  }}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-red-500 text-white font-medium hover:bg-red-600 transition-colors"
                >
                  {t('nav.signOut')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
