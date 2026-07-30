'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/shared/ui/button';
import { usePwaStore } from '../model/usePwaStore';


export function PwaInstallPrompt() {
  const { isInstallable, deferredPrompt, hideInstallPrompt } = usePwaStore();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Проверяем, не скрывали ли мы уже подсказку
    const hiddenTime = localStorage.getItem('pwa-install-prompt-hidden');
    if (hiddenTime) {
      const hoursSinceHidden = (Date.now() - parseInt(hiddenTime)) / (1000 * 60 * 60);
      if (hoursSinceHidden < 24) {
        return; // Не показываем, если прошло меньше 24 часов
      }
    }

    // Показываем подсказку через 5 секунд после загрузки
    const timer = setTimeout(() => {
      setIsVisible(isInstallable);
    }, 5000);

    return () => clearTimeout(timer);
  }, [isInstallable]);

  if (!isVisible || !deferredPrompt) return null;

  const handleInstall = async () => {
    try {
      // Показываем системный диалог установки
      await deferredPrompt.prompt();
      
      // Проверяем результат
      const { outcome } = await deferredPrompt.userChoice;
      console.log(`User ${outcome} the install prompt`);
      
      // Скрываем нашу подсказку в любом случае
      hideInstallPrompt();
    } catch (error) {
      console.error('Error during installation:', error);
      hideInstallPrompt();
    }
  };

  const handleCancel = () => {
    hideInstallPrompt();
  };

  return (
    <div className="pwa-install-prompt">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
          <svg className="w-6 h-6 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
          </svg>
        </div>
        <div className="flex-1">
          <p className="font-medium text-[var(--foreground)]">Install robingood.ai App</p>
          <p className="text-sm text-[var(--foreground)]">Get quick access and offline support</p>
        </div>
        <div className="flex gap-2">
          <Button 
            variant="secondary" 
            size="sm" 
            onClick={handleCancel}
            className="px-2 py-1 min-w-[60px]"
          >
            Cancel
          </Button>
          <Button 
            variant="primary" 
            size="sm" 
            onClick={handleInstall}
            className="px-2 py-1 min-w-[60px] pulse"
          >
            Install
          </Button>
        </div>
      </div>
    </div>
  );
}