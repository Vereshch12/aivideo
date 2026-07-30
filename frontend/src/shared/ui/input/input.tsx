import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Input: React.FC<InputProps> = ({ label, error, className = '', ...props }) => {
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={props.id} className="block text-sm font-medium text-[var(--foreground)] mb-1">
          {label}
        </label>
      )}
      <input
        className={`w-full px-4 py-2.5 border rounded-lg bg-[var(--card-bg)] placeholder:text-[var(--text-secondary)] focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors ${
          error ? 'border-red-500' : 'border-[var(--border-color)]'
        } ${className}`}
        style={{ 
          color: 'var(--foreground)',
          WebkitTextFillColor: 'var(--foreground)',
        }}
        {...props}
      />
      {error && <p className="mt-1 text-sm text-red-500">{error}</p>}
    </div>
  );
};