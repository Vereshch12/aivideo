import { BalanceDisplay } from './BalanceDisplay';
import { ActionButtons } from './ActionButtons';

interface MobileBalanceCardProps {
  balance: number;
  onActionClick: (key: 'send' | 'earn' | 'p2p') => void;
  activePanel: 'send' | 'earn' | 'p2p' | null;
}

export function MobileBalanceCard({ balance, onActionClick, activePanel }: MobileBalanceCardProps) {
  return (
    <div className="md:hidden relative rounded-2xl overflow-hidden mt-8"
      style={{
        backgroundColor: 'rgba(0, 0, 0, 0.013)',
        border: '1px solid rgba(103, 0, 230, 0.2)',
        backdropFilter: 'blur(20px) saturate(180%)',
        WebkitBackdropFilter: 'blur(20px) saturate(180%)',
        boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 20px rgba(103, 0, 230, 0.1), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
      }}
    >
      {/* Фиолетовое свечение по всей ширине сверху плашки */}
      <div className="absolute inset-0 pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.2) 0%, rgba(103, 0, 230, 0.05) 30%, transparent 60%)',
        }}
      />
      {/* Свечение по кругу */}
      <div className="absolute inset-0 pointer-events-none rounded-2xl"
        style={{
          background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.15) 0%, transparent 70%)',
        }}
      />
      <div className="absolute inset-0 pointer-events-none"
        style={{
          background: 'rgba(255, 255, 255, 0.08)',
          mixBlendMode: 'overlay',
        }}
      />
      
      {/* Баланс */}
      <div className="relative z-10 p-6 text-white">
        <BalanceDisplay balance={balance} />
        <ActionButtons onActionClick={onActionClick} activePanel={activePanel} />
      </div>
    </div>
  );
}
