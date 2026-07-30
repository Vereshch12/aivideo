'use client';

import React from 'react';

interface PortWarningModalProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function PortWarningModal({ isOpen, onConfirm, onCancel }: PortWarningModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-[var(--card-bg)] rounded-lg shadow-xl p-6 w-full max-w-md border-2 border-red-500">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex-shrink-0 w-12 h-12 bg-red-500/20 rounded-full flex items-center justify-center">
            <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h3 className="text-xl font-bold text-[var(--foreground)]">⚠️ Важное предупреждение</h3>
        </div>

        <div className="space-y-4 mb-6">
          <div className="p-4 bg-red-500/10 rounded-lg border border-red-500/30">
            <p className="text-sm font-semibold text-[var(--foreground)] mb-2">
              Мы будем использовать порт <span className="text-red-500 font-bold text-lg">8000</span> на вашем сервере
            </p>
            <p className="text-xs text-[var(--text-secondary)] mb-3">
              Это порт необходим для работы нашего AI приложения. Убедитесь, что:
            </p>
            <ul className="text-xs text-[var(--text-secondary)] space-y-1 list-disc list-inside">
              <li>Порт 8000 свободен (не занят другими приложениями)</li>
              <li>Если порт занят, процесс будет автоматически остановлен</li>
              <li>Firewall разрешает входящие соединения на порт 8000 (если требуется)</li>
            </ul>
          </div>

          <div className="p-3 bg-yellow-500/10 rounded-lg border border-yellow-500/30">
            <p className="text-xs text-[var(--text-secondary)]">
              <strong className="text-[var(--foreground)]">Проверка порта:</strong> Вы можете проверить, занят ли порт 8000 командой:
            </p>
            <code className="block mt-2 p-2 bg-[var(--background)] rounded text-xs text-[var(--foreground)] border border-[var(--border-color)]">
              sudo lsof -i:8000
            </code>
            <p className="text-xs text-[var(--text-secondary)] mt-2">
              или
            </p>
            <code className="block mt-1 p-2 bg-[var(--background)] rounded text-xs text-[var(--foreground)] border border-[var(--border-color)]">
              sudo netstat -tlnp | grep 8000
            </code>
          </div>

          <p className="text-xs text-[var(--text-secondary)]">
            Продолжая, вы подтверждаете, что понимаете, что порт 8000 будет использован нашим приложением.
          </p>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2 rounded-md border border-[var(--border-color)] bg-[var(--background)] text-[var(--foreground)] hover:bg-[var(--card-bg)] transition-colors text-sm font-medium"
          >
            Отмена
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 px-4 py-2 rounded-md bg-red-600 text-white hover:bg-red-700 transition-colors text-sm font-medium"
          >
            Понял, продолжить
          </button>
        </div>
      </div>
    </div>
  );
}

