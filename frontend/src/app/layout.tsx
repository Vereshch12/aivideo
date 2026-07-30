import './styles/globals.css';
import { Source_Code_Pro } from 'next/font/google';
import ClientLayout from './ClientLayout';

const sourceCodePro = Source_Code_Pro({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-source-code-pro',
});

export const metadata = {
  title: 'robingood.ai',
  description: 'Create and discover amazing AI-generated short videos',
  icons: {
    icon: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
  manifest: '/manifest.json',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: 'no',
  themeColor: '#6700e6',
  viewportFit: 'cover', // Для поддержки safe areas на iOS
  interactiveWidget: 'resizes-content', // Для Android Chrome - скрывает адресную строку
};

// Скрипт инициализации темы (предотвращает мелькание)
const themeInitScript = `
  (function() {
    try {
      var theme = localStorage.getItem('app-theme');
      if (theme && ['light', 'dark'].includes(theme)) {
        document.documentElement.setAttribute('data-theme', theme);
      } else {
        document.documentElement.setAttribute('data-theme', 'dark');
      }
    } catch (e) {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  })();
`;

// Скрипт для синхронной установки viewport height (критично для PWA)
const viewportInitScript = `
  (function() {
    function setVH() {
      // Используем visualViewport API если доступен (более точный для мобильных)
      var height = window.visualViewport && window.visualViewport.height 
        ? window.visualViewport.height 
        : window.innerHeight;
      var vh = height * 0.01;
      document.documentElement.style.setProperty('--vh', vh + 'px');
      document.documentElement.style.setProperty('--vh-px', height + 'px');
    }
    
    // Устанавливаем сразу (синхронно, до рендера)
    setVH();
    
    // Обновляем при изменении размера (для случаев когда UI браузера появляется/скрывается)
    window.addEventListener('resize', setVH, { passive: true });
    window.addEventListener('orientationchange', setVH);
    
    // Используем visualViewport API если доступен (более точный для мобильных)
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', setVH, { passive: true });
      window.visualViewport.addEventListener('scroll', setVH, { passive: true });
    }
  })();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const isDev = process.env.NODE_ENV === 'development';
  
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script dangerouslySetInnerHTML={{ __html: viewportInitScript }} />
        
        {/* Мета-теги для полноэкранного режима на iOS */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="robingood.ai" />
        
        {/* Мета-теги для полноэкранного режима на Android */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="application-name" content="robingood.ai" />
        
        {/* Дополнительные мета-теги для лучшей поддержки */}
        <meta name="format-detection" content="telephone=no" />
        <meta name="msapplication-TileColor" content="#6700e6" />
        <meta name="msapplication-navbutton-color" content="#6700e6" />
        
        {/* Отключаем кэш в dev режиме */}
        {isDev && (
          <>
            <meta httpEquiv="Cache-Control" content="no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0" />
            <meta httpEquiv="Pragma" content="no-cache" />
            <meta httpEquiv="Expires" content="0" />
          </>
        )}
      </head>
      <body className={sourceCodePro.className}>
        <ClientLayout>{children}</ClientLayout>
      </body>
    </html>
  );
}