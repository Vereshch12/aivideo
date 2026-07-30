'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '@/shared/ui/card';
import { Button } from '@/shared/ui/button/button';
import { getUserGpuServers, toggleGpuServer, deployGpuServer, pauseGpuServer, GpuServer } from '@/entities/gpu-server';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/shared/hooks/useTranslation';

export function ServersList() {
  const { t } = useTranslation();
  const [servers, setServers] = useState<GpuServer[]>([]);
  const [loading, setLoading] = useState(true);
  const [deploying, setDeploying] = useState<Set<string>>(new Set());
  const router = useRouter();

  useEffect(() => {
    loadServers();
  }, []);

  const loadServers = async () => {
    try {
      setLoading(true);
      const serverList = await getUserGpuServers();
      setServers(serverList);
    } catch (error: any) {
      toast.error(error.message || 'Failed to load servers');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleServer = async (serverId: string, currentStatus: boolean) => {
    try {
      await toggleGpuServer(serverId, !currentStatus);
      toast.success(`Server ${!currentStatus ? 'activated' : 'deactivated'}`);
      await loadServers();
    } catch (error: any) {
      toast.error(error.message || 'Failed to toggle server status');
    }
  };

  const handlePauseServer = async (serverId: string, currentPaused: boolean) => {
    try {
      await pauseGpuServer(serverId, !currentPaused);
      toast.success(`Server ${!currentPaused ? 'paused' : 'resumed'}`);
      await loadServers();
    } catch (error: any) {
      toast.error(error.message || 'Failed to pause/resume server');
    }
  };

  const handleDeployServer = async (serverId: string) => {
    try {
      setDeploying(prev => new Set(prev).add(serverId));
      await deployGpuServer(serverId);
      toast.success('Deployment started! Check status in a few minutes.');
      await loadServers();
    } catch (error: any) {
      toast.error(error.message || 'Failed to start deployment');
    } finally {
      setDeploying(prev => {
        const newSet = new Set(prev);
        newSet.delete(serverId);
        return newSet;
      });
    }
  };

  if (loading) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
        <p className="text-sm text-[var(--text-secondary)]">Loading servers...</p>
      </div>
    );
  }

  if (servers.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <div className="text-6xl mb-4">🖥️</div>
          <h3 className="text-xl font-semibold text-[var(--foreground)] mb-2">No Servers Yet</h3>
          <p className="text-sm text-[var(--text-secondary)] mb-6">
            {t('servers.addFirstServerEarn')}
          </p>
          <Button onClick={() => router.push('/add-server')}>
            Add Your First Server
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {servers.map((server) => (
        <Card key={server._id}>
          <CardContent className="pt-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2 flex-wrap">
                  <h3 className="text-lg font-semibold text-[var(--foreground)]">{server.name}</h3>
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-medium ${
                      server.isActive
                        ? 'bg-green-500/20 text-green-600'
                        : 'bg-gray-500/20 text-gray-600'
                    }`}
                  >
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
                  {server.lastDeployStatus && (
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        server.lastDeployStatus === 'success'
                          ? 'bg-green-500/20 text-green-600'
                          : server.lastDeployStatus === 'failed'
                          ? 'bg-red-500/20 text-red-600'
                          : 'bg-yellow-500/20 text-yellow-600'
                      }`}
                    >
                      {server.lastDeployStatus === 'success' ? 'Deployed' : 
                       server.lastDeployStatus === 'failed' ? 'Failed' : 'Pending'}
                    </span>
                  )}
                </div>
                <div className="text-sm text-[var(--text-secondary)] space-y-1">
                  <p>Host: {server.host}:{server.port}</p>
                  {server.specs?.gpuName && (
                    <p>GPU: {server.specs.gpuName} ({server.specs.gpuMemory}GB)</p>
                  )}
                  {server.lastDeployAt && (
                    <p>Last deployed: {new Date(server.lastDeployAt).toLocaleString()}</p>
                  )}
                </div>
                {server.lastDeployError && (
                  <div className="mt-2 p-2 bg-red-500/10 rounded text-xs text-red-600">
                    Error: {server.lastDeployError}
                  </div>
                )}
              </div>
              
              <div className="flex gap-2 flex-wrap">
                {server.isActive && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handlePauseServer(server._id, server.isPaused || false)}
                  >
                    {server.isPaused ? '▶ Resume' : '⏸ Pause'}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleToggleServer(server._id, server.isActive)}
                >
                  {server.isActive ? 'Deactivate' : 'Activate'}
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleDeployServer(server._id)}
                  disabled={deploying.has(server._id)}
                >
                  {deploying.has(server._id) ? 'Deploying...' : 'Redeploy'}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => router.push(`/servers/${server._id}`)}
                >
                  Details
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

