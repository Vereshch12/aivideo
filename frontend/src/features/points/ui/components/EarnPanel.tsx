import { useRouter } from 'next/navigation';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { GlassPanel } from './GlassPanel';

interface EarnPanelProps {
  onClose: () => void;
}

export function EarnPanel({ onClose }: EarnPanelProps) {
  const { t } = useTranslation();
  const router = useRouter();

  const earnOptions = [
    {
      icon: (
        <svg className="w-5 h-5 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"></path>
        </svg>
      ),
      title: 'Generate Content',
      description: 'Create videos, images and posts to earn points',
      action: 'Generate',
      onClick: () => router.push('/generate'),
    },
    {
      icon: (
        <svg className="w-5 h-5 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
        </svg>
      ),
      title: 'Watch Content',
      description: 'View videos and interact with posts to get rewards',
      action: 'Feed',
      onClick: () => router.push('/feed'),
    },
    {
      icon: (
        <svg className="w-5 h-5 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path>
        </svg>
      ),
      title: 'Complete Tasks',
      description: 'Participate in special activities and challenges',
      action: null,
      onClick: null,
      soon: true,
    },
    {
      icon: (
        <svg className="w-5 h-5 text-purple-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z"></path>
        </svg>
      ),
      title: t('points.provideResources'),
      description: t('points.provideResourcesDescription'),
      action: 'Add',
      onClick: () => router.push('/add-server'),
    },
  ];

  return (
    <>
      {/* Мобильная версия */}
      <GlassPanel title={t('points.title')} onClose={onClose}>
        <div className="space-y-0 text-sm text-white/80">
          {earnOptions.map((option, index) => (
            <div
              key={index}
              className={`flex items-center gap-3 py-3 ${index < earnOptions.length - 1 ? 'border-b border-white/10' : ''}`}
            >
              {option.icon}
              <div className="flex-1 min-w-0">
                <span className="text-white/90 font-medium">
                  {option.title}
                  {option.soon && <span className="text-white/50"> (soon)</span>}
                </span>
                <p className="text-xs mt-0.5 text-white/70">{option.description}</p>
              </div>
              {option.action && option.onClick && (
                <button
                  type="button"
                  onClick={option.onClick}
                  className="relative flex-shrink-0 w-20 px-3 py-1.5 rounded-xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden"
                  style={{
                    backgroundColor: 'transparent',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    backdropFilter: 'blur(2px)',
                    WebkitBackdropFilter: 'blur(2px)',
                    boxShadow: 'none',
                  }}
                  onMouseDown={(e) => {
                    e.currentTarget.style.boxShadow = '0 0 20px rgba(103, 0, 230, 0.6)';
                  }}
                  onMouseUp={(e) => {
                    const target = e.currentTarget;
                    setTimeout(() => {
                      if (target) {
                        target.style.boxShadow = 'none';
                      }
                    }, 1000);
                  }}
                  onTouchStart={(e) => {
                    e.currentTarget.style.boxShadow = '0 0 20px rgba(103, 0, 230, 0.6)';
                  }}
                  onTouchEnd={(e) => {
                    const target = e.currentTarget;
                    setTimeout(() => {
                      if (target) {
                        target.style.boxShadow = 'none';
                      }
                    }, 1000);
                  }}
                >
                  <span className="text-xs font-medium text-white relative z-10">{option.action}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </GlassPanel>

      {/* Десктопная версия */}
      <div className="hidden md:block p-4 bg-gradient-to-r from-green-500/10 via-emerald-500/10 to-teal-500/10 rounded-lg border border-green-500/20">
        <h3 className="text-lg font-semibold text-[var(--foreground)] mb-3">{t('points.title')}</h3>
        <div className="space-y-2 text-sm text-[var(--text-secondary)]">
          <div className="flex items-start gap-2">
            <svg className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"></path>
            </svg>
            <span>{t('servers.generateContent')}</span>
          </div>
          <div className="flex items-start gap-2">
            <svg className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
            </svg>
            <span>{t('servers.watchContent')}</span>
          </div>
          <div className="flex items-start gap-2">
            <svg className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path>
            </svg>
            <span>Complete tasks - Participate in special activities and challenges</span>
          </div>
          <div className="flex items-start gap-2 mt-4 pt-4 border-t border-green-500/20">
            <svg className="w-5 h-5 text-primary-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z"></path>
            </svg>
            <div className="flex-1">
              <span className="font-medium text-[var(--foreground)]">Provide Your Resources</span>
              <p className="text-xs mt-1">You can provide your GPU server resources for running tasks and earn points for each completed request</p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => router.push('/add-server')}
          className="mt-4 w-full inline-flex items-center justify-center rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 transition-colors"
        >
          Add Your Resources
        </button>
      </div>
    </>
  );
}
