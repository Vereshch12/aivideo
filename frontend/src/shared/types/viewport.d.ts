/**
 * TypeScript типы для работы с viewport
 */

export interface ViewportDimensions {
  width: number;
  height: number;
  safeHeight: number;
}

export interface DeviceInfo {
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isSafari: boolean;
  orientation: 'portrait' | 'landscape';
}

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

declare global {
  interface Window {
    // CSS переменные для viewport
    innerHeight: number;
    innerWidth: number;
  }

  interface CSSStyleDeclaration {
    // Поддержка safe-area-inset
    setProperty(property: '--vh' | '--safe-area-inset-top' | '--safe-area-inset-right' | '--safe-area-inset-bottom' | '--safe-area-inset-left', value: string): void;
  }
}

export {};

