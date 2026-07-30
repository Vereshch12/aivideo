'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { Button } from '@/shared/ui/button/button';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { 
  UserIcon, 
  BellIcon, 
  LockClosedIcon, 
  Cog6ToothIcon, 
  UserCircleIcon,
  ChevronRightIcon 
} from '@heroicons/react/24/outline';

export default function SettingsPage() {
  const router = useRouter();
  const { isAuthenticated, loading, logout } = useAuthStore();
  const { t } = useTranslation();

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.push('/login');
      return;
    }
  }, [isAuthenticated, loading, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  const settingsSections = [
    {
      id: 'profile',
      label: t('settings.profile'),
      description: t('settings.profileDescription'),
      icon: <UserIcon className="w-6 h-6" />,
      href: '/settings/profile',
    },
    {
      id: 'notifications',
      label: t('settings.notifications'),
      description: t('settings.notificationsDescription'),
      icon: <BellIcon className="w-6 h-6" />,
      href: '/settings/notifications',
    },
    {
      id: 'privacy',
      label: t('settings.privacy'),
      description: t('settings.privacyDescription'),
      icon: <LockClosedIcon className="w-6 h-6" />,
      href: '/settings/privacy',
    },
    {
      id: 'additional',
      label: t('settings.additional'),
      description: t('settings.additionalDescription'),
      icon: <Cog6ToothIcon className="w-6 h-6" />,
      href: '/settings/additional',
    },
    {
      id: 'account',
      label: t('settings.account'),
      description: t('settings.accountDescription'),
      icon: <UserCircleIcon className="w-6 h-6" />,
      href: '/settings/account',
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--background)] py-6 md:py-10 px-4 relative">
      {/* Demo Badge - Mobile Only */}
      <div className="md:hidden fixed top-2 left-1/2 transform -translate-x-1/2 z-50 pointer-events-none">
        <div className="bg-gradient-to-r from-purple-600/90 to-blue-600/90 backdrop-blur-sm border border-purple-400/30 rounded-full px-3 py-1 shadow-lg">
          <span className="text-white text-xs font-semibold tracking-wide">
            <span className="font-bold">robingood.ai</span> <span className="text-purple-200">demo</span>
          </span>
        </div>
      </div>

      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-6 mt-8 md:mt-0">
          <Button variant="ghost" onClick={() => router.push('/profile')} className="p-2">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
            </svg>
          </Button>
          <h1 className="text-3xl font-bold text-[var(--foreground)]">{t('settings.title')}</h1>
        </div>

        <div className="space-y-3">
          {settingsSections.map((section) => (
            <button
              key={section.id}
              onClick={() => router.push(section.href)}
              className="w-full bg-[var(--card-bg)] rounded-xl border border-[var(--border-color)] p-5 hover:bg-[var(--card-bg)]/80 transition-colors text-left flex items-center justify-between group"
            >
              <div className="flex items-center gap-4 flex-1">
                <div className="p-3 bg-[var(--background)] rounded-lg text-[var(--foreground)] group-hover:bg-primary-600/10 transition-colors">
                  {section.icon}
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-[var(--foreground)] mb-1">
                    {section.label}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {section.description}
                  </p>
                </div>
              </div>
              <ChevronRightIcon className="w-5 h-5 text-[var(--text-secondary)] group-hover:text-primary-600 transition-colors" />
            </button>
          ))}
        </div>

        {/* Кнопка выхода */}
        <div className="text-center py-6 mt-8 border-t border-[var(--border-color)]">
          <Button 
            variant="secondary" 
            onClick={logout}
            className="px-6 py-2 text-[var(--text-secondary)] hover:bg-[var(--card-bg)]"
          >
            {t('nav.signOut')}
          </Button>
        </div>
      </div>
    </div>
  );
}
