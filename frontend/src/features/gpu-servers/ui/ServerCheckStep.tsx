'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/shared/ui/button/button';
import { checkServer, ServerCheckRequest } from '@/entities/gpu-server';
import toast from 'react-hot-toast';

interface ServerCheckStepProps {
  serverData: ServerCheckRequest & { name: string };
  onComplete: (result: { check: any; capacity: any }) => void;
  onBack: () => void;
}

export function ServerCheckStep({ serverData, onComplete, onBack }: ServerCheckStepProps) {
  const [isChecking, setIsChecking] = useState(true);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    performCheck();
  }, []);

  const performCheck = async () => {
    try {
      setIsChecking(true);
      setError(null);
      
      const checkResult = await checkServer({
        host: serverData.host,
        port: serverData.port,
        username: serverData.username,
        password: serverData.password,
        sudoPassword: serverData.sudoPassword,
      });

      setResult(checkResult);
      
      if (!checkResult.check.success || !checkResult.check.suitable) {
        setError(checkResult.check.error || 'Server is not suitable');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to check server');
      toast.error(err.message || 'Failed to check server');
    } finally {
      setIsChecking(false);
    }
  };

  if (isChecking) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
        <h3 className="text-lg font-semibold text-[var(--foreground)] mb-2">Checking Server...</h3>
        <p className="text-sm text-[var(--text-secondary)]">
          Please wait while we verify your server configuration and resources
        </p>
      </div>
    );
  }

  if (error || !result?.check?.suitable) {
    return (
      <div className="space-y-6">
        <div className="text-center py-8">
          <div className="text-6xl mb-4">❌</div>
          <h3 className="text-xl font-semibold text-[var(--foreground)] mb-2">Server Check Failed</h3>
          <p className="text-sm text-[var(--text-secondary)] mb-6">
            {error || result?.check?.error || 'Server does not meet the requirements'}
          </p>
          
          {result?.check?.specs && (
            <div className="mt-6 p-4 bg-[var(--card-bg)] rounded-lg border border-[var(--border-color)] text-left">
              <h4 className="font-semibold mb-2">Server Specifications:</h4>
              <div className="text-sm text-[var(--text-secondary)] space-y-1">
                {result.check.specs.gpuName && <p>GPU: {result.check.specs.gpuName}</p>}
                {result.check.specs.gpuMemory && <p>GPU Memory: {result.check.specs.gpuMemory} GB</p>}
                {result.check.specs.os && <p>OS: {result.check.specs.os}</p>}
              </div>
            </div>
          )}
          
          <div className="flex gap-4 justify-center mt-6">
            <Button onClick={onBack} variant="secondary">Back</Button>
            <Button onClick={performCheck}>Retry</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-center py-8">
        <div className="text-6xl mb-4">✅</div>
        <h3 className="text-xl font-semibold text-[var(--foreground)] mb-2">Server Verified!</h3>
        <p className="text-sm text-[var(--text-secondary)] mb-6">
          Your server meets all requirements and is ready to be configured
        </p>
      </div>

      {result?.check?.specs && (
        <div className="p-4 bg-green-500/10 rounded-lg border border-green-500/20">
          <h4 className="font-semibold mb-3">Server Specifications:</h4>
          <div className="grid grid-cols-2 gap-3 text-sm">
            {result.check.specs.gpuName && (
              <div>
                <span className="text-[var(--text-secondary)]">GPU:</span>
                <span className="ml-2 font-medium">{result.check.specs.gpuName}</span>
              </div>
            )}
            {result.check.specs.gpuMemory && (
              <div>
                <span className="text-[var(--text-secondary)]">GPU Memory:</span>
                <span className="ml-2 font-medium">{result.check.specs.gpuMemory} GB</span>
              </div>
            )}
            {result.check.specs.cudaVersion && (
              <div>
                <span className="text-[var(--text-secondary)]">CUDA:</span>
                <span className="ml-2 font-medium">{result.check.specs.cudaVersion}</span>
              </div>
            )}
            {result.check.specs.pythonVersion && (
              <div>
                <span className="text-[var(--text-secondary)]">Python:</span>
                <span className="ml-2 font-medium">{result.check.specs.pythonVersion}</span>
              </div>
            )}
            {result.check.specs.os && (
              <div>
                <span className="text-[var(--text-secondary)]">OS:</span>
                <span className="ml-2 font-medium">{result.check.specs.os}</span>
              </div>
            )}
            {result.check.specs.totalMemory && (
              <div>
                <span className="text-[var(--text-secondary)]">Total Memory:</span>
                <span className="ml-2 font-medium">{result.check.specs.totalMemory} GB</span>
              </div>
            )}
          </div>
        </div>
      )}

      {result?.capacity && (
        <div className="p-4 bg-blue-500/10 rounded-lg border border-blue-500/20">
          <h4 className="font-semibold mb-2">Estimated Capacity:</h4>
          <p className="text-sm text-[var(--text-secondary)]">
            Your server can handle up to <strong>{result.capacity.maxConcurrentTasks}</strong> concurrent tasks
          </p>
        </div>
      )}

      <div className="flex gap-4 pt-4">
        <Button onClick={onBack} variant="secondary" className="flex-1">
          Back
        </Button>
        <Button onClick={() => onComplete(result)} className="flex-1">
          Continue
        </Button>
      </div>
    </div>
  );
}

