'use client';

import React, { useState } from 'react';

interface CollapsibleProps {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
}

export function Collapsible({ title, children, defaultOpen = false, className = '' }: CollapsibleProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className={`border border-[var(--border-color)] rounded-lg overflow-hidden transition-all duration-200 hover:border-[var(--primary-500)]/30 ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-4 bg-[var(--card-bg)] hover:bg-[var(--card-bg)]/80 transition-all duration-200 active:scale-[0.98]"
      >
        <span className="text-sm font-semibold text-[var(--foreground)]">{title}</span>
        <svg
          className={`w-5 h-5 text-[var(--text-secondary)] transform transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      <div
        className={`overflow-hidden transition-all duration-200 ease-in-out ${
          isOpen ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'
        }`}
      >
        <div className="p-4 space-y-3 bg-[var(--card-bg)]/30 backdrop-blur-sm">
          {children}
        </div>
      </div>
    </div>
  );
}

