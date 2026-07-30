'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { useTranslation } from '@/shared/hooks/useTranslation';
import toast from 'react-hot-toast';
import { formatBalance } from '@/shared/utils/formatBalance';

// Базовый URL для API запросов
const getApiBaseUrl = () => {
  if (typeof window === 'undefined') return '';
  if (window.location.hostname !== 'localhost') return ''; // Production - относительный путь
  return 'http://localhost:3000'; // Development
};

export function LoginForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [referralBonus, setReferralBonus] = useState<number | null>(null);
  const [isLoadingBonus, setIsLoadingBonus] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const { login, register, error: storeError, isAuthenticated, loading: authLoading, initialize } = useAuthStore();
  const hasCheckedAuth = useRef(false);
  const justRegistered = useRef(false); // Флаг что только что зарегистрировались

  // Инициализируем auth только при наличии реферального кода (для проверки авторизации)
  useEffect(() => {
    const refCode = searchParams?.get('ref');
    if (refCode) {
      initialize();
    }
  }, [searchParams, initialize]);

  // Проверяем параметр reason для показа специального сообщения
  const reason = searchParams?.get('reason');
  const showPointsMessage = reason === 'points';

  // Функция для получения информации о реферальном бонусе
  const fetchReferralBonus = React.useCallback(async (code: string) => {
    if (!code || code.trim().length < 6) {
      setReferralBonus(null);
      return;
    }

    setIsLoadingBonus(true);
    try {
      const response = await fetch(`${getApiBaseUrl()}/api/auth/referral-bonus/${encodeURIComponent(code.trim())}`);
      const data = await response.json();
      
      if (data.success && data.data?.bonus) {
        setReferralBonus(data.data.bonus);
      } else {
        setReferralBonus(null);
      }
    } catch (error) {
      console.error('Error fetching referral bonus:', error);
      setReferralBonus(null);
    } finally {
      setIsLoadingBonus(false);
    }
  }, []);

  // Автоматическое заполнение реферального кода из URL (сразу при загрузке)
  useEffect(() => {
    const refCode = searchParams?.get('ref');
    if (refCode) {
      setReferralCode(refCode);
      // Автоматически переключаем на регистрацию, если есть реферальный код
      setIsRegister(true);
      // Загружаем информацию о бонусе
      fetchReferralBonus(refCode);
    }
  }, [searchParams, fetchReferralBonus]);

  // Обработка реферальной ссылки для уже авторизованного пользователя
  useEffect(() => {
    const refCode = searchParams?.get('ref');
    
    console.log('🔄 Referral check:', { authLoading, isAuthenticated, refCode, hasChecked: hasCheckedAuth.current });
    
    // Если пользователь уже авторизован и есть реферальный код - перенаправляем
    // Но не если только что зарегистрировались через эту форму
    if (!authLoading && isAuthenticated && refCode && !hasCheckedAuth.current && !justRegistered.current) {
      hasCheckedAuth.current = true;
      console.log('✅ Redirecting authenticated user with referral code');
      
      // Получаем информацию о владельце реферального кода
      fetch(`${getApiBaseUrl()}/api/auth/referral-bonus/${encodeURIComponent(refCode)}`)
        .then(res => res.json())
        .then(data => {
          console.log('📦 Referral data:', data);
          const referrerUsername = data.data?.referrerUsername;
          
          toast(t('auth.youAlreadyHaveAccount'), {
            icon: 'ℹ️',
            duration: 4000,
            style: {
              background: 'var(--card-bg)',
              color: 'var(--foreground)',
              border: '1px solid var(--border-color)',
            },
          });
          
          // Перенаправляем на профиль приглашающего или на feed
          if (referrerUsername) {
            console.log('➡️ Redirecting to profile:', referrerUsername);
            router.replace(`/profile/${referrerUsername}`);
          } else {
            console.log('➡️ Redirecting to feed (no referrer username)');
            router.replace('/feed');
          }
        })
        .catch((err) => {
          console.error('❌ Referral fetch error:', err);
          router.replace('/feed');
        });
    }
  }, [searchParams, isAuthenticated, authLoading, router]);

  // Обновляем бонус при изменении реферального кода
  useEffect(() => {
    if (isRegister && referralCode.trim()) {
      const timeoutId = setTimeout(() => {
        fetchReferralBonus(referralCode);
      }, 500); // Debounce 500ms

      return () => clearTimeout(timeoutId);
    } else {
      setReferralBonus(null);
    }
  }, [referralCode, isRegister, fetchReferralBonus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      if (isRegister) {
        if (!username.trim()) {
          setError(t('auth.usernameRequired'));
          setIsLoading(false);
          return;
        }
        const result = await register(username.trim(), email.trim(), password, referralCode.trim() || undefined);
        
        if (result.success) {
          justRegistered.current = true;
          
          // Показываем поздравление с welcome bonus всегда
          // Используем welcomeBonus из результата или вычисляем
          // УБЕЖДАЕМСЯ что это число!
          const rawWelcomeBonus = (result as any).welcomeBonus ?? (result.referralBonus?.amount ?? 10);
          const welcomeBonus = typeof rawWelcomeBonus === 'number' && Number.isFinite(rawWelcomeBonus)
            ? rawWelcomeBonus 
            : parseFloat(String(rawWelcomeBonus)) || 10;
          const bonusAmount = formatBalance(welcomeBonus, 2);
          
          // Отправляем событие о welcome bonus для анимации (после установки баланса)
          if (typeof window !== 'undefined') {
            setTimeout(() => {
              const event = new CustomEvent('welcomeBonusAwarded', {
                detail: { points: welcomeBonus }
              });
              window.dispatchEvent(event);
            }, 200);
          }
          
          // Сохраняем данные для показа модального окна на странице feed
          if (typeof window !== 'undefined') {
            sessionStorage.setItem('showWelcomeBonus', JSON.stringify({
              amount: welcomeBonus,
              isReferral: !!result.referralBonus,
              referrerUsername: result.referralBonus?.referrerUsername || null,
            }));
          }
          
          // Очищаем реферальный код из URL перед редиректом, чтобы login/page.tsx не сработал
          const url = new URL(window.location.href);
          url.searchParams.delete('ref');
          window.history.replaceState({}, '', url.toString());
          
          // Перенаправляем на фид после успешной регистрации (используем replace, чтобы не было истории)
          router.replace('/feed');
        } else {
          setError(t('auth.registrationFailed'));
        }
      } else {
        const success = await login(email.trim(), password);
        if (!success) {
          setError(t('auth.invalidCredentials'));
        } else {
          router.push('/feed');
        }
      }
    } catch (err) {
      setError(t('auth.errorOccurred'));
      console.error('Auth error:', err);
    } finally {
      setIsLoading(false);
    }
  };


  return (
    <div 
      className="flex flex-col items-center justify-center bg-gradient-to-br from-primary-600 to-primary-800 p-4"
      style={{ minHeight: 'calc(var(--vh, 1vh) * 100)' }}
    >
      {/* Demo Badge - Mobile Only */}
      <div className="md:hidden absolute top-4 left-1/2 transform -translate-x-1/2 z-10">
        <div className="bg-gradient-to-r from-purple-600/90 to-blue-600/90 backdrop-blur-sm border border-purple-400/30 rounded-full px-4 py-1.5 shadow-lg">
          <span className="text-white text-xs font-semibold tracking-wide">
            <span className="font-bold">robingood.ai</span> <span className="text-purple-200">demo</span>
          </span>
        </div>
      </div>

      <div className="w-full max-w-md bg-[var(--card-bg)] rounded-2xl shadow-xl overflow-hidden relative">
        <div className="p-8 pt-12 md:pt-8">
          <div className="flex justify-center mb-8">
            <div className="w-20 h-20 rounded-2xl bg-[var(--card-bg)] flex items-center justify-center">
              <svg className="w-12 h-12 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
              </svg>
            </div>
          </div>
          
          <h1 className="text-2xl font-bold text-center text-[var(--foreground)] mb-2">
            {isRegister ? t('auth.createAccount') : t('auth.welcomeBack')}
          </h1>
          
          {showPointsMessage && (
            <div className="mb-4 p-3 bg-primary-500/20 border border-primary-500/30 rounded-lg">
              <p className="text-center text-sm text-primary-300">
                {t('auth.loginForPoints')}
              </p>
            </div>
          )}
          
          <p className="text-center text-[var(--text-secondary)] mb-8">
            {isRegister 
              ? t('auth.joinCommunity') 
              : t('auth.signInToDiscover')}
          </p>
          
          <form onSubmit={handleSubmit} className="space-y-6">
            {isRegister && (
              <Input
                id='username'
                label={t('auth.username')}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={t('auth.enterUsername')}
                error={error && !username ? t('auth.usernameRequired') : ''}
                autoComplete='username'
              />
            )}
            
            <Input
              id='email'
              label={t('auth.email')}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('auth.enterEmail')}
              required
              autoComplete='username'
            />
            
            <Input
              id='password'
              label={t('auth.password')}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('auth.enterPassword')}
              required
              autoComplete='current-password'
            />

            {isRegister && (
              <div>
                <Input
                  id='referralCode'
                  label={t('auth.referralCode')}
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value)}
                  placeholder={t('auth.enterReferralCode')}
                  autoComplete='off'
                />
                {isLoadingBonus && (
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    {t('auth.checkingBonus')}
                  </p>
                )}
                {!isLoadingBonus && referralBonus !== null && referralBonus > 0 && (
                  <p className="text-xs text-green-500 font-medium mt-1">
                    {t('auth.bonusPoints', { amount: formatBalance(referralBonus, 2) })}
                  </p>
                )}
                {!isLoadingBonus && referralCode.trim() && referralBonus === null && (
                  <p className="text-xs text-red-500 mt-1">
                    {t('auth.invalidReferralCode')}
                  </p>
                )}
              </div>
            )}
            
            {(error || storeError) && (
              <div className="text-red-500 text-sm text-center p-2 bg-red-50 rounded-lg">
                {error || storeError}
              </div>
            )}
            
            <Button 
              type="submit" 
              className="w-full"
              size="lg"
              isLoading={isLoading}
            >
              {isRegister ? t('auth.register') : t('auth.login')}
            </Button>
          </form>
          
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => {
                setIsRegister(!isRegister);
                setError('');
              }}
              className="text-primary-600 hover:text-primary-700 font-medium"
              disabled={isLoading}
            >
              {isRegister 
                ? t('auth.alreadyHaveAccountLogin') 
                : t('auth.noAccount')}
            </button>
          </div>
        </div>
      </div>
      
    </div>
  );
}