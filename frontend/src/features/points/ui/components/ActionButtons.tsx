import { useTranslation } from '@/shared/hooks/useTranslation';

interface ActionButtonsProps {
  onActionClick: (key: 'send' | 'earn' | 'p2p') => void;
  activePanel: 'send' | 'earn' | 'p2p' | null;
}

export function ActionButtons({ onActionClick, activePanel }: ActionButtonsProps) {
  const { t } = useTranslation();

  const actions = [
    {
      key: 'send' as const,
      paths: [
        'M12 21a9 9 0 100-18 9 9 0 000 18z',
        'M12 9v6',
        'M12 9l-2.5 2.5',
        'M12 9l2.5 2.5',
      ],
      label: t('points.sendShort'),
    },
    {
      key: 'earn' as const,
      paths: [
        'M12 3a9 9 0 100 18 9 9 0 000-18z',
        'M12 15V9',
        'M12 15l-2.5-2.5',
        'M12 15l2.5-2.5',
      ],
      label: t('points.earnShort'),
    },
    {
      key: 'p2p' as const,
      paths: [
        'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
        'M8 8l4-4v4h4M16 16l-4 4v-4H8',
      ],
      label: t('points.p2pShort'),
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-2">
      {actions.map(({ key, paths, label }) => (
        <button
          key={key}
          type="button"
          onClick={() => onActionClick(key)}
          className="relative flex flex-col items-center justify-center px-3 h-12 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden"
          style={{
            backgroundColor: 'transparent',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            backdropFilter: 'blur(2px)',
            WebkitBackdropFilter: 'blur(2px)',
            boxShadow: 'none',
          }}
          onMouseDown={(e) => {
            e.currentTarget.style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)';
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
            e.currentTarget.style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)';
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
          <svg className="w-10 h-10 text-white mb-0.5 relative z-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            {paths.map((d, i) => (
              <path key={i} strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d={d} />
            ))}
          </svg>
          <span className="text-xs text-white/80 relative z-10">{label}</span>
        </button>
      ))}
    </div>
  );
}
