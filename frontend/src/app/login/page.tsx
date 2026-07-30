'use client';

import { Suspense } from 'react';
import { LoginForm } from '@/features/auth/ui/LoginForm';
import { useTranslation } from '@/shared/hooks/useTranslation';

function LoginFormWrapper() {
  return <LoginForm />;
}

export default function LoginPage() {
  const { t } = useTranslation();
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">{typeof window !== 'undefined' ? t('common.loading') : ''}</div>}>
      <LoginFormWrapper />
    </Suspense>
  );
}