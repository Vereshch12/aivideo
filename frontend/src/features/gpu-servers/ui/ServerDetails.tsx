'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '@/shared/ui/card';
import { Button } from '@/shared/ui/button/button';
import { getGpuServer, deployGpuServer, toggleGpuServer, pauseGpuServer, updateServerModels, deactivateGpuServer, GpuServer } from '@/entities/gpu-server';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';

interface ServerDetailsProps {
  serverId: string;
}

export function ServerDetails({ serverId }: ServerDetailsProps) {
  const [server, setServer] = useState<GpuServer | null>(null);
  const [loading, setLoading] = useState(true);
  const [deploying, setDeploying] = useState(false);
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);
  const [showModelsModal, setShowModelsModal] = useState(false);
  const router = useRouter();

  useEffect(() => {
    loadServer();
  }, [serverId]);

  const loadServer = async () => {
    try {
      setLoading(true);
      const serverData = await getGpuServer(serverId);
      setServer(serverData);
    } catch (error: any) {
      toast.error(error.message || 'Failed to load server');
      router.push('/servers');
    } finally {
      setLoading(false);
    }
  };

  const handleDeploy = async () => {
    try {
      setDeploying(true);
      await deployGpuServer(serverId);
      toast.success('Deployment started! Check status in a few minutes.');
      await loadServer();
    } catch (error: any) {
      toast.error(error.message || 'Failed to start deployment');
    } finally {
      setDeploying(false);
    }
  };

  const handleToggle = async () => {
    if (!server) return;
    try {
      await toggleGpuServer(serverId, !server.isActive);
      toast.success(`Server ${!server.isActive ? 'activated' : 'deactivated'}`);
      await loadServer();
    } catch (error: any) {
      toast.error(error.message || 'Failed to toggle server status');
    }
  };

  const handlePause = async () => {
    if (!server) return;
    try {
      await pauseGpuServer(serverId, !server.isPaused);
      toast.success(`Server ${!server.isPaused ? 'paused' : 'resumed'}`);
      await loadServer();
    } catch (error: any) {
      toast.error(error.message || 'Failed to pause/resume server');
    }
  };

  const handleUpdateModels = async (enabledModels: string[]) => {
    try {
      console.log('Updating server models:', { serverId, enabledModels });
      const result = await updateServerModels(serverId, enabledModels);
      console.log('Server models updated successfully:', result);
      toast.success('Server models updated');
      setShowModelsModal(false);
      await loadServer();
    } catch (error: any) {
      console.error('Failed to update server models:', error);
      toast.error(error.message || 'Failed to update server models');
    }
  };

  const handleDeactivate = async () => {
    try {
      await deactivateGpuServer(serverId);
      toast.success('Server deactivated and cleaned up');
      router.push('/servers');
    } catch (error: any) {
      toast.error(error.message || 'Failed to deactivate server');
      setShowDeactivateConfirm(false);
    }
  };

  if (loading) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
        <p className="text-sm text-[var(--text-secondary)]">Loading server details...</p>
      </div>
    );
  }

  if (!server) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <div className="text-6xl mb-4">❌</div>
          <h3 className="text-xl font-semibold text-[var(--foreground)] mb-2">Server Not Found</h3>
          <Button onClick={() => router.push('/servers')}>Back to Servers</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[var(--foreground)]">{server.name}</h1>
              <div className="flex gap-2 mt-2">
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                  server.isActive ? 'bg-green-500/20 text-green-600' : 'bg-gray-500/20 text-gray-600'
                }`}>
                  {server.isActive ? 'Active' : 'Inactive'}
                </span>
                {server.isPaused && (
                  <span className="px-2 py-1 rounded-full text-xs font-medium bg-yellow-500/20 text-yellow-600">
                    Paused
                  </span>
                )}
                {server.load && (
                  <span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-500/20 text-blue-600">
                    {server.load.activeTasks || 0}/{server.load.maxConcurrentTasks || 1} tasks
                  </span>
                )}
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              {server.isActive && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handlePause}
                >
                  {server.isPaused ? '▶ Resume' : '⏸ Pause'}
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowModelsModal(true)}
              >
                Manage Models
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleToggle}
              >
                {server.isActive ? 'Deactivate' : 'Activate'}
              </Button>
              <Button
                size="sm"
                onClick={handleDeploy}
                disabled={deploying}
              >
                {deploying ? 'Deploying...' : 'Redeploy'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowDeactivateConfirm(true)}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                Delete & Cleanup
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-semibold text-[var(--foreground)] mb-2">Connection Info</h3>
              <div className="space-y-2 text-sm text-[var(--text-secondary)]">
                <p><span className="font-medium">Host:</span> {server.host}</p>
                <p><span className="font-medium">Port:</span> {server.port}</p>
                <p><span className="font-medium">Username:</span> {server.username}</p>
                <p>
                  <span className="font-medium">Status:</span>{' '}
                  <span className={server.isActive ? 'text-green-600' : 'text-gray-600'}>
                    {server.isActive ? 'Active' : 'Inactive'}
                  </span>
                  {server.isPaused && (
                    <span className="ml-2 text-yellow-600">(Paused)</span>
                  )}
                </p>
                {server.enabledModels && server.enabledModels.length > 0 && (
                  <p>
                    <span className="font-medium">Enabled Models:</span>{' '}
                    <span className="text-[var(--foreground)]">
                      {server.enabledModels.join(', ')}
                    </span>
                  </p>
                )}
              </div>
            </div>

            {server.specs && (
              <div>
                <h3 className="text-sm font-semibold text-[var(--foreground)] mb-2">Hardware Specifications</h3>
                <div className="space-y-2 text-sm text-[var(--text-secondary)]">
                  {server.specs.gpuName && (
                    <p><span className="font-medium">GPU:</span> {server.specs.gpuName}</p>
                  )}
                  {server.specs.gpuMemory && (
                    <p><span className="font-medium">GPU Memory:</span> {server.specs.gpuMemory} GB</p>
                  )}
                  {server.specs.cudaVersion && (
                    <p><span className="font-medium">CUDA:</span> {server.specs.cudaVersion}</p>
                  )}
                  {server.specs.pythonVersion && (
                    <p><span className="font-medium">Python:</span> {server.specs.pythonVersion}</p>
                  )}
                  {server.specs.os && (
                    <p><span className="font-medium">OS:</span> {server.specs.os}</p>
                  )}
                  {server.specs.totalMemory && (
                    <p><span className="font-medium">Total Memory:</span> {server.specs.totalMemory} GB</p>
                  )}
                  {server.specs.cpuCores && (
                    <p><span className="font-medium">CPU Cores:</span> {server.specs.cpuCores}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Load Metrics */}
          {server.load && (
            <div className="mt-6 pt-6 border-t border-[var(--border-color)]">
              <h3 className="text-sm font-semibold text-[var(--foreground)] mb-2">Load Metrics</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <p className="text-[var(--text-secondary)]">Active Tasks</p>
                  <p className="text-lg font-semibold text-[var(--foreground)]">
                    {server.load.activeTasks || 0} / {server.load.maxConcurrentTasks || 1}
                  </p>
                </div>
                {server.load.currentGpuUtilization !== undefined && (
                  <div>
                    <p className="text-[var(--text-secondary)]">GPU Utilization</p>
                    <p className="text-lg font-semibold text-[var(--foreground)]">
                      {server.load.currentGpuUtilization}%
                    </p>
                  </div>
                )}
                {server.load.queueLength !== undefined && (
                  <div>
                    <p className="text-[var(--text-secondary)]">Queue Length</p>
                    <p className="text-lg font-semibold text-[var(--foreground)]">
                      {server.load.queueLength}
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-[var(--text-secondary)]">Health</p>
                  <p className={`text-lg font-semibold ${
                    server.load.isHealthy !== false ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {server.load.isHealthy !== false ? 'Healthy' : 'Unhealthy'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {server.lastDeployStatus && (
            <div className="mt-6 pt-6 border-t border-[var(--border-color)]">
              <h3 className="text-sm font-semibold text-[var(--foreground)] mb-2">Deployment Status</h3>
              <div className="space-y-2 text-sm">
                <p>
                  <span className="text-[var(--text-secondary)]">Status:</span>{' '}
                  <span
                    className={`font-medium ${
                      server.lastDeployStatus === 'success'
                        ? 'text-green-600'
                        : server.lastDeployStatus === 'failed'
                        ? 'text-red-600'
                        : 'text-yellow-600'
                    }`}
                  >
                    {server.lastDeployStatus === 'success' ? 'Success' : 
                     server.lastDeployStatus === 'failed' ? 'Failed' : 'Pending'}
                  </span>
                </p>
                {server.lastDeployAt && (
                  <p className="text-[var(--text-secondary)]">
                    <span className="font-medium">Last Deployed:</span> {new Date(server.lastDeployAt).toLocaleString()}
                  </p>
                )}
                {server.lastDeployError && (
                  <div className="mt-2 p-3 bg-red-500/10 rounded text-sm text-red-600">
                    <span className="font-medium">Error:</span> {server.lastDeployError}
                  </div>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Статистика и логи - заглушка */}
      <Card>
        <CardContent className="pt-6">
          <h3 className="text-lg font-semibold text-[var(--foreground)] mb-4">Statistics & Logs</h3>
          <div className="text-center py-8 text-[var(--text-secondary)]">
            <p>Statistics and logs will be available soon</p>
            <p className="text-xs mt-2">This feature is coming in a future update</p>
          </div>
        </CardContent>
      </Card>

      {/* Модальное окно управления моделями */}
      {showModelsModal && server && (
        <ModelsManagementModal
          server={server}
          onClose={() => setShowModelsModal(false)}
          onSave={handleUpdateModels}
        />
      )}

      {/* Модальное окно подтверждения деактивации */}
      {showDeactivateConfirm && (
        <DeactivateConfirmModal
          serverName={server?.name || 'Server'}
          onClose={() => setShowDeactivateConfirm(false)}
          onConfirm={handleDeactivate}
        />
      )}
    </div>
  );
}

// Компонент управления моделями
function ModelsManagementModal({ 
  server, 
  onClose, 
  onSave 
}: { 
  server: GpuServer; 
  onClose: () => void; 
  onSave: (models: string[]) => void;
}) {
  const availableModels = [
    { id: 'image', name: 'Image Generation (Stable Diffusion)', memory: 6 },
    { id: 'text', name: 'Text Generation (Mistral-7B LLM)', memory: 5 },
  ];
  
  // Инициализируем с моделями сервера, фильтруя только доступные модели
  const availableModelIds = availableModels.map(m => m.id);
  const serverModels = (server.enabledModels || []).filter(id => availableModelIds.includes(id));
  const [selectedModels, setSelectedModels] = useState<string[]>(serverModels);

  // Обновляем selectedModels при изменении server.enabledModels
  React.useEffect(() => {
    const filtered = (server.enabledModels || []).filter(id => availableModelIds.includes(id));
    setSelectedModels(filtered);
  }, [server.enabledModels]);

  const toggleModel = (modelId: string) => {
    setSelectedModels(prev => 
      prev.includes(modelId) 
        ? prev.filter(id => id !== modelId)
        : [...prev, modelId]
    );
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-[var(--card-bg)] rounded-lg shadow-xl p-6 w-full max-w-md border border-[var(--border-color)]">
        <h3 className="text-xl font-bold text-[var(--foreground)] mb-4">Manage Models</h3>
        <p className="text-sm text-[var(--text-secondary)] mb-4">
          Select which AI models should run on this server:
        </p>
        
        <div className="space-y-2 mb-6">
          {availableModels.map(model => (
            <label key={model.id} className="flex items-center gap-3 p-3 bg-[var(--background)] rounded border border-[var(--border-color)] cursor-pointer hover:bg-[var(--card-bg)]">
              <input
                type="checkbox"
                checked={selectedModels.includes(model.id)}
                onChange={() => toggleModel(model.id)}
                className="w-4 h-4 text-primary-600 rounded"
              />
              <div className="flex-1">
                <p className="text-sm font-medium text-[var(--foreground)]">{model.name}</p>
                <p className="text-xs text-[var(--text-secondary)]">~{model.memory}GB VRAM</p>
              </div>
            </label>
          ))}
        </div>

        <div className="flex gap-3">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button onClick={() => onSave(selectedModels)} className="flex-1">
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}

// Компонент подтверждения деактивации
function DeactivateConfirmModal({ 
  serverName, 
  onClose, 
  onConfirm 
}: { 
  serverName: string; 
  onClose: () => void; 
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-[var(--card-bg)] rounded-lg shadow-xl p-6 w-full max-w-md border-2 border-red-500">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex-shrink-0 w-12 h-12 bg-red-500/20 rounded-full flex items-center justify-center">
            <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h3 className="text-xl font-bold text-[var(--foreground)]">Deactivate Server</h3>
        </div>

        <div className="space-y-4 mb-6">
          <div className="p-4 bg-red-500/10 rounded-lg border border-red-500/30">
            <p className="text-sm font-semibold text-[var(--foreground)] mb-2">
              This action will:
            </p>
            <ul className="text-xs text-[var(--text-secondary)] space-y-1 list-disc list-inside">
              <li>Stop all running processes on the server</li>
              <li>Remove all installed application files</li>
              <li>Delete the server from your account</li>
              <li>Clean up all temporary files and logs</li>
            </ul>
          </div>

          <p className="text-sm text-[var(--text-secondary)]">
            Are you sure you want to deactivate and clean up <strong className="text-[var(--foreground)]">{serverName}</strong>?
            This action cannot be undone.
          </p>
        </div>

        <div className="flex gap-3">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button 
            onClick={onConfirm} 
            className="flex-1 bg-red-600 hover:bg-red-700 text-white"
          >
            Yes, Deactivate
          </Button>
        </div>
      </div>
    </div>
  );
}

