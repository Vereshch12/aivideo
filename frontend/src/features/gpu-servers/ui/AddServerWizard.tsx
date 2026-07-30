'use client';

import React, { useState } from 'react';
import { Card, CardContent } from '@/shared/ui/card';
import { Button } from '@/shared/ui/button/button';
import { AddServerForm } from './AddServerForm';
import { ServerCheckStep } from './ServerCheckStep';
import { ModelSelectionStep } from './ModelSelectionStep';
import { DeployStep } from './DeployStep';
import { ServerCheckResult, ServerCapacity } from '@/entities/gpu-server';

type WizardStep = 'form' | 'check' | 'select' | 'deploy' | 'done';

export function AddServerWizard() {
  const [currentStep, setCurrentStep] = useState<WizardStep>('form');
  const [serverData, setServerData] = useState<any>(null);
  const [checkResult, setCheckResult] = useState<{ check: ServerCheckResult; capacity: ServerCapacity } | null>(null);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);

  const handleFormSubmit = (data: any) => {
    setServerData(data);
    setCurrentStep('check');
  };

  const handleCheckComplete = (result: { check: ServerCheckResult; capacity: ServerCapacity }) => {
    setCheckResult(result);
    setCurrentStep('select');
  };

  const handleModelSelection = (models: string[]) => {
    setSelectedModels(models);
    setCurrentStep('deploy');
  };

  const handleDeployComplete = () => {
    setCurrentStep('done');
  };

  return (
    <Card>
      <CardContent className="pt-6">
        {currentStep === 'form' && (
          <AddServerForm onSubmit={handleFormSubmit} />
        )}
        
        {currentStep === 'check' && serverData && (
          <ServerCheckStep
            serverData={serverData}
            onComplete={handleCheckComplete}
            onBack={() => setCurrentStep('form')}
          />
        )}

        {currentStep === 'select' && checkResult && (
          <ModelSelectionStep
            capacity={checkResult.capacity}
            onSelect={handleModelSelection}
            onBack={() => setCurrentStep('check')}
          />
        )}

        {currentStep === 'deploy' && serverData && selectedModels.length > 0 && (
          <DeployStep
            serverData={serverData}
            selectedModels={selectedModels}
            onComplete={handleDeployComplete}
            onBack={() => setCurrentStep('select')}
          />
        )}

        {currentStep === 'done' && (
          <div className="text-center py-8">
            <div className="text-6xl mb-4">✅</div>
            <h2 className="text-2xl font-bold text-[var(--foreground)] mb-2">Server Added Successfully!</h2>
            <p className="text-[var(--text-secondary)] mb-6">
              Your GPU server has been added and is now processing tasks. You'll earn points for each completed request.
            </p>
            <div className="flex gap-3 justify-center">
              <Button onClick={() => window.location.href = '/servers'} variant="secondary">
                View My Servers
              </Button>
              <Button onClick={() => window.location.href = '/profile'}>
                Go to Profile
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

