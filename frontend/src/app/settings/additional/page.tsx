'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { settingsService, UserSettings } from '@/features/settings/api/settingsService';
import { Button } from '@/shared/ui/button/button';
import { useTranslation } from '@/shared/hooks/useTranslation';
import toast from 'react-hot-toast';
import { AdditionalSettingsSection } from '@/features/settings/ui';

export default function AdditionalSettingsPage() {
  const router = useRouter();
  const { isAuthenticated, loading: authLoading } = useAuthStore();
  const { t } = useTranslation();
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push('/login');
      return;
    }

    if (isAuthenticated) {
      loadSettings();
    }
  }, [isAuthenticated, authLoading, router]);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const data = await settingsService.getSettings();
      setSettings(data);
    } catch (error: any) {
      toast.error(error.message || t('settings.failedToLoad'));
    } finally {
      setLoading(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-[var(--foreground)] mb-4">{t('settings.failedToLoad')}</p>
          <Button onClick={loadSettings}>{t('common.retry')}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)] py-6 md:py-10 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-6">
          <Button variant="ghost" onClick={() => router.push('/settings')} className="p-2">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
            </svg>
          </Button>
          <h1 className="text-3xl font-bold text-[var(--foreground)]">{t('settings.additionalSettings')}</h1>
        </div>

        <AdditionalSettingsSection
          settings={settings.settings}
          onUpdate={(updated) => {
            setSettings(prev => prev ? {
              ...prev,
              settings: { ...prev.settings, ...updated }
            } : null);
          }}
        />
      </div>
    </div>
  );
}