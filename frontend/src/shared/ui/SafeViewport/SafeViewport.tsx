'use client';

import React, { CSSProperties } from 'react';

interface SafeViewportProps extends React.HTMLAttributes<HTMLDivElement> {
  fullHeight?: boolean;
  minFullHeight?: boolean;
  safeArea?: boolean;
  style?: CSSProperties;
  children: React.ReactNode;
}

export function SafeViewport({
  fullHeight = false,
  minFullHeight = false,
  safeArea = false,
  style,
  children,
  className = '',
  ...props
}: SafeViewportProps) {
  const dynamicStyles: CSSProperties = {
    ...style,
  };

  if (fullHeight) {
    dynamicStyles.height = 'calc(var(--vh, 1vh) * 100)';
    if (!dynamicStyles.minHeight) {
      dynamicStyles.minHeight = '100vh';
    }
  } else if (minFullHeight) {
    dynamicStyles.minHeight = 'calc(var(--vh, 1vh) * 100)';
    if (!dynamicStyles.height) {
      (dynamicStyles as any).height = '100vh';
    }
  }

  if (safeArea) {
    dynamicStyles.paddingTop = 'env(safe-area-inset-top, 0px)';
    dynamicStyles.paddingRight = 'env(safe-area-inset-right, 0px)';
    dynamicStyles.paddingBottom = 'env(safe-area-inset-bottom, 0px)';
    dynamicStyles.paddingLeft = 'env(safe-area-inset-left, 0px)';
  }

  return (
    <div
      className={className}
      style={dynamicStyles}
      {...props}
    >
      {children}
    </div>
  );
}

interface SafeFixedProps extends React.HTMLAttributes<HTMLDivElement> {
  position?: 'top' | 'bottom' | 'left' | 'right';
  safeArea?: boolean;
  style?: CSSProperties;
  children: React.ReactNode;
}

export function SafeFixed({
  position = 'bottom',
  safeArea = true,
  style,
  className = '',
  children,
  ...props
}: SafeFixedProps) {
  const positionClasses = {
    top: 'fixed top-0 left-0 right-0',
    bottom: 'fixed bottom-0 left-0 right-0',
    left: 'fixed top-0 bottom-0 left-0',
    right: 'fixed top-0 bottom-0 right-0',
  };

  const dynamicStyles: CSSProperties = {
    ...style,
  };

  if (safeArea) {
    if (position === 'bottom') {
      dynamicStyles.paddingBottom = 'env(safe-area-inset-bottom, 0px)';
    } else if (position === 'top') {
      dynamicStyles.paddingTop = 'env(safe-area-inset-top, 0px)';
    } else if (position === 'left') {
      dynamicStyles.paddingLeft = 'env(safe-area-inset-left, 0px)';
    } else if (position === 'right') {
      dynamicStyles.paddingRight = 'env(safe-area-inset-right, 0px)';
    }
  }

  return (
    <div
      className={`${positionClasses[position]} ${className}`}
      style={dynamicStyles}
      {...props}
    >
      {children}
    </div>
  );
}
