'use client';

import React, { useState } from 'react';
import { Button } from '@/shared/ui/button/button';
import { ServerCapacity } from '@/entities/gpu-server';

interface ModelSelectionStepProps {
  capacity: ServerCapacity;
  onSelect: (models: string[]) => void;
  onBack: () => void;
}

export function ModelSelectionStep({ capacity, onSelect, onBack }: ModelSelectionStepProps) {
  const [selectedModels, setSelectedModels] = useState<Record<string, number>>({});

  const handleModelToggle = (modelId: string, maxInstances: number) => {
    setSelectedModels(prev => {
      const current = prev[modelId] || 0;
      if (current === 0) {
        return { ...prev, [modelId]: 1 };
      } else if (current < maxInstances) {
        return { ...prev, [modelId]: current + 1 };
      } else {
        const newState = { ...prev };
        delete newState[modelId];
        return newState;
      }
    });
  };

  const getTotalMemoryUsed = () => {
    return capacity.availableModels.reduce((total, model) => {
      const instances = selectedModels[model.id] || 0;
      return total + (model.estimatedMemory * instances);
    }, 0);
  };

  const getTotalMemory = () => {
    // Estimate total GPU memory from available models
    return Math.max(...capacity.availableModels.map(m => m.estimatedMemory * m.maxInstances), 0);
  };

  const handleContinue = () => {
    const models: string[] = [];
    Object.entries(selectedModels).forEach(([modelId, count]) => {
      for (let i = 0; i < count; i++) {
        models.push(modelId);
      }
    });
    onSelect(models);
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xl font-semibold text-[var(--foreground)] mb-2">Select Models</h3>
        <p className="text-sm text-[var(--text-secondary)]">
          Choose which models to run on your server based on available resources
        </p>
      </div>

      {capacity.availableModels.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-[var(--text-secondary)]">No models available for your server configuration</p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {capacity.availableModels.map((model) => {
              const selectedCount = selectedModels[model.id] || 0;
              return (
                <div
                  key={model.id}
                  className={`p-4 rounded-lg border-2 transition-colors ${
                    selectedCount > 0
                      ? 'border-primary-500 bg-primary-500/10'
                      : 'border-[var(--border-color)] bg-[var(--card-bg)]'
                  }`}
                >
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h4 className="font-semibold text-[var(--foreground)]">{model.name}</h4>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">
                        {model.estimatedMemory} GB per instance
                      </p>
                    </div>
                    {selectedCount > 0 && (
                      <span className="text-sm font-medium text-primary-600">
                        {selectedCount} selected
                      </span>
                    )}
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleModelToggle(model.id, model.maxInstances)}
                      className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                        selectedCount > 0
                          ? 'bg-primary-600 text-white hover:bg-primary-700'
                          : 'bg-[var(--background)] border border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--card-bg)]'
                      }`}
                    >
                      {selectedCount > 0 ? `Remove (${selectedCount})` : 'Add Model'}
                    </button>
                    <span className="text-xs text-[var(--text-secondary)]">
                      Max: {model.maxInstances} instance{model.maxInstances > 1 ? 's' : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Resource Usage Summary */}
          <div className="p-4 bg-blue-500/10 rounded-lg border border-blue-500/20">
            <h4 className="font-semibold mb-2">Resource Usage:</h4>
            <div className="text-sm text-[var(--text-secondary)] space-y-1">
              <div className="flex justify-between">
                <span>GPU Memory Used:</span>
                <span className="font-medium">{getTotalMemoryUsed()} GB</span>
              </div>
              <div className="flex justify-between">
                <span>Estimated Capacity:</span>
                <span className="font-medium">{capacity.maxConcurrentTasks} concurrent tasks</span>
              </div>
            </div>
          </div>
        </>
      )}

      <div className="flex gap-4 pt-4">
        <Button onClick={onBack} variant="secondary" className="flex-1">
          Back
        </Button>
        <Button
          onClick={handleContinue}
          disabled={Object.keys(selectedModels).length === 0}
          className="flex-1"
        >
          Continue
        </Button>
      </div>
    </div>
  );
}

