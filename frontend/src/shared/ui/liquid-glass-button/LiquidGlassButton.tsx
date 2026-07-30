'use client';

import React from 'react';
import Link from 'next/link';

interface LiquidGlassButtonProps {
  href?: string;
  onClick?: () => void;
  children: React.ReactNode;
  className?: string;
  variant?: 'primary' | 'secondary';
}

export function LiquidGlassButton({ 
  href, 
  onClick, 
  children, 
  className = '',
  variant = 'primary' 
}: LiquidGlassButtonProps) {
  const baseStyles = 'flex items-center gap-2 px-4 py-2.5 rounded-2xl backdrop-blur-md shadow-lg border transition-all duration-200 hover:scale-105 active:scale-95';
  
  const variantStyles = {
    primary: 'bg-black/20 border-white/10 hover:bg-black/30 hover:border-white/20',
    secondary: 'bg-white/10 border-white/20 hover:bg-white/15 hover:border-white/30',
  };

  const styles = `${baseStyles} ${variantStyles[variant]} ${className}`;

  if (href) {
    return (
      <Link href={href} className={styles} onClick={onClick}>
        {children}
      </Link>
    );
  }

  return (
    <button className={styles} onClick={onClick}>
      {children}
    </button>
  );
}