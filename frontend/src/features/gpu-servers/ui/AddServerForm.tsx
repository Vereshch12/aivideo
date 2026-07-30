'use client';

import React, { useState } from 'react';
import { Button } from '@/shared/ui/button/button';
import toast from 'react-hot-toast';

interface ServerFormData {
  name: string;
  host: string;
  port: number;
  username: string;
  password: string;
  sudoPassword?: string;
}

interface AddServerFormProps {
  onSubmit: (data: ServerFormData) => void;
}

export function AddServerForm({ onSubmit }: AddServerFormProps) {
  const [formData, setFormData] = useState<ServerFormData>({
    name: '',
    host: '',
    port: 22,
    username: '',
    password: '',
    sudoPassword: '',
  });
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name || !formData.host || !formData.username || !formData.password) {
      toast.error('Please fill in all required fields');
      return;
    }

    if (!agreedToTerms) {
      toast.error('Please agree to the terms and conditions');
      return;
    }

    onSubmit(formData);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[var(--foreground)] mb-2">Server Information</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Enter your GPU server details. We'll verify the server and set it up for running AI tasks.
        </p>
      </div>

      {/* Server Requirements Info */}
      <div className="p-4 bg-blue-500/10 rounded-lg border border-blue-500/20">
        <h3 className="text-sm font-semibold text-[var(--foreground)] mb-2">Server Requirements:</h3>
        <ul className="text-xs text-[var(--text-secondary)] space-y-1 list-disc list-inside">
          <li>GPU with at least 8GB VRAM (16GB+ recommended)</li>
          <li>Ubuntu 20.04 or newer</li>
          <li className="font-semibold text-[var(--foreground)]">SSH user must have sudo privileges (required for installation)</li>
          <li>Internet connection for downloading models</li>
          <li>Minimum 50GB free disk space</li>
        </ul>
        <div className="mt-3 p-3 bg-yellow-500/10 rounded border border-yellow-500/20">
          <p className="text-xs text-[var(--foreground)] font-medium mb-1">⚠️ About Sudo Access:</p>
          <p className="text-xs text-[var(--text-secondary)]">
            The SSH user you provide must have sudo privileges. This is required for installing system packages, 
            setting up Python environment, and managing services. If your user doesn't have sudo access, 
            contact your server administrator to grant it.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-[var(--foreground)] mb-1">
            Server Name *
          </label>
          <input
            type="text"
            required
            className="w-full rounded-md border border-[var(--border-color)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="My GPU Server"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[var(--foreground)] mb-1">
            Host (IP or Domain) *
          </label>
          <input
            type="text"
            required
            className="w-full rounded-md border border-[var(--border-color)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
            value={formData.host}
            onChange={(e) => setFormData({ ...formData, host: e.target.value })}
            placeholder="192.168.1.100 or server.example.com"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[var(--foreground)] mb-1">
            SSH Port *
          </label>
          <input
            type="number"
            required
            min="1"
            max="65535"
            className="w-full rounded-md border border-[var(--border-color)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
            value={formData.port}
            onChange={(e) => setFormData({ ...formData, port: parseInt(e.target.value) || 22 })}
            placeholder="22"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[var(--foreground)] mb-1">
            SSH Username *
          </label>
          <input
            type="text"
            required
            className="w-full rounded-md border border-[var(--border-color)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
            value={formData.username}
            onChange={(e) => setFormData({ ...formData, username: e.target.value })}
            placeholder="username"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[var(--foreground)] mb-1">
            SSH Password *
          </label>
          <input
            type="password"
            required
            className="w-full rounded-md border border-[var(--border-color)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            placeholder="••••••••"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[var(--foreground)] mb-1">
            Sudo Password (optional)
          </label>
          <input
            type="password"
            className="w-full rounded-md border border-[var(--border-color)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
            value={formData.sudoPassword}
            onChange={(e) => setFormData({ ...formData, sudoPassword: e.target.value })}
            placeholder="Leave empty if same as SSH password"
          />
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            If your sudo password is different from SSH password, enter it here
          </p>
        </div>

        {/* Terms and Conditions */}
        <div className="pt-4 border-t border-[var(--border-color)]">
          <div className="flex items-start gap-2">
            <input
              type="checkbox"
              id="terms"
              checked={agreedToTerms}
              onChange={(e) => setAgreedToTerms(e.target.checked)}
              className="mt-1"
            />
            <label htmlFor="terms" className="text-sm text-[var(--text-secondary)]">
              I agree to the{' '}
              <button
                type="button"
                onClick={() => setShowTerms(true)}
                className="text-primary-600 hover:underline"
              >
                Terms and Conditions
              </button>
            </label>
          </div>

          {showTerms && (
            <div className="mt-4 p-4 bg-[var(--card-bg)] rounded-lg border border-[var(--border-color)] max-h-64 overflow-y-auto">
              <h4 className="font-semibold text-[var(--foreground)] mb-2">Terms and Conditions</h4>
              <p className="text-xs text-[var(--text-secondary)] space-y-2">
                <p>
                  By providing your GPU server resources, you agree to allow our platform to:
                </p>
                <ul className="list-disc list-inside space-y-1 ml-2">
                  <li>Deploy AI model code and dependencies to your server</li>
                  <li>Execute AI generation tasks using your GPU resources</li>
                  <li>Monitor server performance and resource usage</li>
                  <li>Store temporary files and outputs on your server</li>
                </ul>
                <p>
                  You guarantee that you have the right to use this server and provide sudo privileges to the specified user.
                  You will earn points for each successfully completed task.
                </p>
                <p>
                  We take security seriously and use industry-standard practices to secure connections and data.
                </p>
              </p>
              <Button
                type="button"
                onClick={() => setShowTerms(false)}
                className="mt-4 w-full"
                variant="secondary"
              >
                Close
              </Button>
            </div>
          )}
        </div>

        <Button
          type="submit"
          className="w-full"
          disabled={!agreedToTerms}
        >
          Check Server
        </Button>
      </form>
    </div>
  );
}

