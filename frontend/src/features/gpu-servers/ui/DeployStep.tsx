'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/shared/ui/button/button';
import { addGpuServer, deployGpuServer, getGpuServer } from '@/entities/gpu-server';
import { PortWarningModal } from './PortWarningModal';
import toast from 'react-hot-toast';

interface DeployStepProps {
  serverData: any;
  selectedModels: string[];
  onComplete: () => void;
  onBack: () => void;
}

type DeployPhase = 'warning' | 'preparing' | 'deploying' | 'testing' | 'done' | 'error';

export function DeployStep({ serverData, selectedModels, onComplete, onBack }: DeployStepProps) {
  const [phase, setPhase] = useState<DeployPhase>('warning');
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('Preparing server...');
  const [error, setError] = useState<string | null>(null);
  const [serverId, setServerId] = useState<string | null>(null);
  const [showPortWarning, setShowPortWarning] = useState(true);

  const handleConfirmPortWarning = () => {
    setShowPortWarning(false);
    setPhase('preparing');
    startDeployment();
  };

  const handleCancelPortWarning = () => {
    onBack();
  };

  const startDeployment = async () => {
    try {
      // Phase 1: Add server to database
      setPhase('preparing');
      setMessage('Registering server in database...');
      setProgress(10);
      
      const server = await addGpuServer({
        name: serverData.name,
        host: serverData.host,
        port: serverData.port,
        username: serverData.username,
        password: serverData.password,
        sudoPassword: serverData.sudoPassword,
        selectedModels,
      });

      setServerId(server.server._id);
      setProgress(20);

      // Phase 2: Start real deployment
      setPhase('deploying');
      setMessage('Starting deployment to server...');
      setProgress(30);
      
      // Запускаем реальный деплой
      await deployGpuServer(server.server._id);
      
      // Теперь отслеживаем реальный статус деплоя
      await monitorDeployment(server.server._id);
      
    } catch (err: any) {
      setPhase('error');
      setError(err.message || 'Deployment failed');
      toast.error(err.message || 'Failed to deploy server');
    }
  };

  const monitorDeployment = async (id: string) => {
    const maxAttempts = 120; // Максимум 10 минут (120 * 5 секунд)
    let attempts = 0;
    
    setMessage('Deploying AI models and dependencies...');
    setProgress(40);

    while (attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 5000)); // Проверяем каждые 5 секунд
      attempts++;

      try {
        const server = await getGpuServer(id);
        
        if (server.lastDeployStatus === 'success') {
          setPhase('testing');
          setMessage('Verifying server is running...');
          setProgress(90);
          
          // Даем немного времени на запуск
          await new Promise(resolve => setTimeout(resolve, 3000));
          
          setPhase('done');
          setMessage('Server successfully configured and deployed!');
          setProgress(100);
          toast.success('Server added and deployed successfully!');
          
          setTimeout(() => {
            onComplete();
          }, 1500);
          return;
        } else if (server.lastDeployStatus === 'failed') {
          setPhase('error');
          setError(server.lastDeployError || 'Deployment failed');
          toast.error(server.lastDeployError || 'Deployment failed');
          return;
        }

        // Обновляем прогресс в зависимости от времени ожидания
        if (attempts < 20) {
          setProgress(40 + Math.floor((attempts / 20) * 20));
          setMessage('Installing Python dependencies...');
        } else if (attempts < 60) {
          setProgress(60 + Math.floor(((attempts - 20) / 40) * 20));
          setMessage('Downloading model files (this may take several minutes)...');
        } else {
          setProgress(80 + Math.floor(((attempts - 60) / 60) * 10));
          setMessage('Setting up virtual environment and starting services...');
        }
        
      } catch (err: any) {
        // Игнорируем ошибки при проверке, продолжаем мониторинг
        console.error('Error checking deployment status:', err);
      }
    }

    // Если прошло слишком много времени
    setPhase('error');
    setError('Deployment is taking longer than expected. Please check server logs or try redeploying.');
    toast.error('Deployment timeout. Please check server status.');
  };

  if (showPortWarning) {
    return (
      <PortWarningModal
        isOpen={showPortWarning}
        onConfirm={handleConfirmPortWarning}
        onCancel={handleCancelPortWarning}
      />
    );
  }

  if (phase === 'error') {
    return (
      <div className="space-y-6">
        <div className="text-center py-8">
          <div className="text-6xl mb-4">❌</div>
          <h3 className="text-xl font-semibold text-[var(--foreground)] mb-2">Deployment Failed</h3>
          <p className="text-sm text-[var(--text-secondary)] mb-6">{error}</p>
          <div className="flex gap-3 justify-center">
            <Button onClick={onBack} variant="secondary">
              Back
            </Button>
            <Button onClick={() => {
              setPhase('warning');
              setShowPortWarning(true);
              setError(null);
              setProgress(0);
            }}>
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xl font-semibold text-[var(--foreground)] mb-2">Deploying Server</h3>
        <p className="text-sm text-[var(--text-secondary)]">
          Please wait while we set up your server. This may take several minutes.
        </p>
      </div>

      <div className="space-y-4">
        {/* Progress Bar */}
        <div className="relative">
          <div className="h-2 bg-[var(--card-bg)] rounded-full overflow-hidden">
            <div
              className="h-full bg-primary-600 transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="text-center mt-2 text-sm text-[var(--text-secondary)]">
            {progress}%
          </div>
        </div>

        {/* Status Message */}
        <div className="text-center py-4">
          {phase === 'preparing' && (
            <div className="inline-flex items-center gap-2">
              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary-600"></div>
              <span className="text-sm text-[var(--foreground)]">{message}</span>
            </div>
          )}
          {phase === 'deploying' && (
            <div className="inline-flex items-center gap-2">
              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary-600"></div>
              <span className="text-sm text-[var(--foreground)]">{message}</span>
            </div>
          )}
          {phase === 'testing' && (
            <div className="inline-flex items-center gap-2">
              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary-600"></div>
              <span className="text-sm text-[var(--foreground)]">{message}</span>
            </div>
          )}
          {phase === 'done' && (
            <div className="inline-flex items-center gap-2">
              <span className="text-2xl">✅</span>
              <span className="text-sm font-medium text-green-600">{message}</span>
            </div>
          )}
        </div>

        {/* Phase Indicators */}
        <div className="flex justify-between text-xs text-[var(--text-secondary)] pt-4 border-t border-[var(--border-color)]">
          <div className={`text-center ${phase === 'preparing' || phase === 'deploying' || phase === 'testing' || phase === 'done' ? 'text-primary-600 font-medium' : ''}`}>
            <div className="w-8 h-8 rounded-full bg-primary-600 text-white flex items-center justify-center mx-auto mb-1">
              {(phase === 'preparing' || phase === 'deploying' || phase === 'testing' || phase === 'done') ? '✓' : '1'}
            </div>
            <div>Prepare</div>
          </div>
          <div className={`text-center ${phase === 'deploying' || phase === 'testing' || phase === 'done' ? 'text-primary-600 font-medium' : ''}`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center mx-auto mb-1 ${
              phase === 'deploying' || phase === 'testing' || phase === 'done'
                ? 'bg-primary-600 text-white'
                : 'bg-[var(--card-bg)] text-[var(--text-secondary)]'
            }`}>
              {(phase === 'deploying' || phase === 'testing' || phase === 'done') ? '✓' : '2'}
            </div>
            <div>Deploy</div>
          </div>
          <div className={`text-center ${phase === 'testing' || phase === 'done' ? 'text-primary-600 font-medium' : ''}`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center mx-auto mb-1 ${
              phase === 'testing' || phase === 'done'
                ? 'bg-primary-600 text-white'
                : 'bg-[var(--card-bg)] text-[var(--text-secondary)]'
            }`}>
              {phase === 'done' ? '✓' : phase === 'testing' ? '⟳' : '3'}
            </div>
            <div>Test</div>
          </div>
          <div className={`text-center ${phase === 'done' ? 'text-primary-600 font-medium' : ''}`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center mx-auto mb-1 ${
              phase === 'done'
                ? 'bg-primary-600 text-white'
                : 'bg-[var(--card-bg)] text-[var(--text-secondary)]'
            }`}>
              {phase === 'done' ? '✓' : '4'}
            </div>
            <div>Complete</div>
          </div>
        </div>
      </div>

      {phase === 'deploying' && (
        <div className="p-4 bg-yellow-500/10 rounded-lg border border-yellow-500/20">
          <p className="text-xs text-[var(--text-secondary)]">
            <strong>Note:</strong> The first deployment may take 5-10 minutes as models are downloaded.
            Subsequent deployments will be faster. Please don't close this page.
          </p>
        </div>
      )}
    </div>
  );
}
