import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Card, CardHeader, CardContent } from '@/shared/ui/card';
import { format } from 'date-fns';
import { 
  ArrowUpRightIcon, 
  ArrowDownLeftIcon, 
  StarIcon,
  ArrowPathIcon,
  InformationCircleIcon,
  VideoCameraIcon,
  XMarkIcon,
  FunnelIcon,
  ArrowsUpDownIcon,
  ChevronDownIcon,
  ChevronUpIcon
} from '@heroicons/react/24/outline';
import { Transaction } from '@/entities/point';
import { formatBalance } from '@/shared/utils/formatBalance';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface TransactionsListProps {
  transactions: Transaction[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  onRefresh: () => void;
  onLoadMore: () => void;
}

export function TransactionsList({ 
  transactions, 
  loading, 
  loadingMore,
  hasMore,
  onRefresh, 
  onLoadMore 
}: TransactionsListProps) {
  const { t } = useTranslation();
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const observerTargetMobile = useRef<HTMLDivElement>(null);
  const observerTargetDesktop = useRef<HTMLDivElement>(null);
  const isLoadingRef = useRef(false);
  
  // Состояния для сортировки
  type SortField = 'date' | 'amount';
  type SortDirection = 'asc' | 'desc';
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  
  // Состояния для фильтров
  const [filterType, setFilterType] = useState<'generation' | 'post_view' | 'rewards' | 'all' | null>(null);
  const [filterSign, setFilterSign] = useState<'positive' | 'negative' | 'all'>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [showSort, setShowSort] = useState(false);

  // IntersectionObserver для мобильной версии
  useEffect(() => {
    if (!hasMore || loadingMore || loading || selectedTransaction !== null) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isLoadingRef.current && hasMore) {
          isLoadingRef.current = true;
          Promise.resolve(onLoadMore()).finally(() => {
            setTimeout(() => {
              isLoadingRef.current = false;
            }, 500);
          });
        }
      },
      { threshold: 0.1, rootMargin: '200px' }
    );

    const currentTarget = observerTargetMobile.current;
    if (currentTarget) {
      observer.observe(currentTarget);
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget);
      }
    };
  }, [hasMore, loadingMore, loading, onLoadMore, transactions.length, selectedTransaction]);

  // IntersectionObserver для десктопной версии
  useEffect(() => {
    if (!hasMore || loadingMore || loading || selectedTransaction !== null) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isLoadingRef.current && hasMore) {
          isLoadingRef.current = true;
          Promise.resolve(onLoadMore()).finally(() => {
            setTimeout(() => {
              isLoadingRef.current = false;
            }, 500);
          });
        }
      },
      { threshold: 0.1, rootMargin: '200px' }
    );

    const currentTarget = observerTargetDesktop.current;
    if (currentTarget) {
      observer.observe(currentTarget);
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget);
      }
    };
  }, [hasMore, loadingMore, loading, onLoadMore, transactions.length, selectedTransaction]);

  // Слушаем событие открытия транзакции
  useEffect(() => {
    const handleOpenTransaction = (event: Event) => {
      const customEvent = event as CustomEvent<{ transactionId: string }>;
      const transaction = transactions.find(tx => tx.id === customEvent.detail.transactionId);
      if (transaction) {
        // Используем небольшую задержку чтобы убедиться что компонент готов
        setTimeout(() => {
          setSelectedTransaction(transaction);
        }, 50);
      }
    };

    window.addEventListener('openTransaction', handleOpenTransaction);
    return () => {
      window.removeEventListener('openTransaction', handleOpenTransaction);
    };
  }, [transactions]);
  const getTransactionIcon = (type: string, amount: number) => {
    switch (type) {
      case 'reward':
        return <StarIcon className="w-5 h-5 text-yellow-500 flex-shrink-0" />;
      case 'transfer':
        return amount > 0 
          ? <ArrowDownLeftIcon className="w-5 h-5 text-green-500 flex-shrink-0" /> 
          : <ArrowUpRightIcon className="w-5 h-5 text-red-500 flex-shrink-0" />;
      case 'referral':
        return <ArrowDownLeftIcon className="w-5 h-5 text-purple-500 flex-shrink-0" />;
      case 'video_generation':
        return <VideoCameraIcon className="w-5 h-5 text-blue-500 flex-shrink-0" />;
      default:
        return <ArrowPathIcon className="w-5 h-5 text-gray-500 flex-shrink-0" />;
    }
  };

  const getTransactionDescription = (tx: Transaction) => {
    switch (tx.type) {
      case 'reward':
        // Для reward транзакций используем description если есть (админские бонусы), иначе стандартное сообщение
        return tx.description || t('points.dailyReward');
      case 'transfer':
        return tx.amount > 0 ? t('points.received') : t('points.sent');
      case 'generation':
        return t('points.postGeneration');
      case 'video_generation':
        return tx.description || t('points.videoGeneration');
      case 'view':
        return t('points.postViewReward');
      case 'referral':
        // Для реферальных транзакций показываем только описание (которое содержит username)
        return tx.description || t('points.referralReward');
      default:
        return tx.description || t('points.transaction');
    }
  };

  const getAmountColor = (amount: number) => {
    if (amount > 0) return 'text-green-600 font-medium';
    if (amount < 0) return 'text-red-600 font-medium';
    return 'text-gray-600';
  };

  const getTransactionTypeLabel = (type: string) => {
    switch (type) {
      case 'reward':
        return t('points.reward');
      case 'transfer':
        return t('points.transfer');
      case 'generation':
        return t('points.postGeneration');
      case 'video_generation':
        return t('points.videoGeneration');
      case 'view':
        return t('points.postView');
      case 'referral':
        return t('points.referralReward');
      case 'escrow':
        return t('points.escrow');
      case 'escrow_release':
        return t('points.escrowRelease');
      case 'other':
        return 'Other';
      default:
        return type || 'Other';
    }
  };

  const getStatusLabel = (status?: string) => {
    switch (status) {
      case 'completed':
        return t('points.completed');
      case 'pending':
        return t('points.pending');
      default:
        return status || t('points.unknown');
    }
  };

  const getStatusColor = (status?: string) => {
    switch (status) {
      case 'completed':
        return 'text-green-500';
      case 'pending':
        return 'text-yellow-500';
      default:
        return 'text-gray-500';
    }
  };

  // Получаем уникальные типы транзакций, добавляем "other" если есть неизвестные типы
  const transactionTypesSet = new Set(transactions.map(tx => tx.type));
  const knownTypes = ['reward', 'transfer', 'generation', 'video_generation', 'view', 'referral', 'escrow', 'escrow_release'];
  // Проверяем есть ли типы которые не обработаны в getTransactionTypeLabel
  const hasUnknownTypes = Array.from(transactionTypesSet).some(type => !knownTypes.includes(type));
  if (hasUnknownTypes && !transactionTypesSet.has('other')) {
    transactionTypesSet.add('other');
  }
  const transactionTypes = Array.from(transactionTypesSet);

  // Фильтрация и сортировка транзакций
  const filteredAndSortedTransactions = [...transactions]
    .filter(tx => {
      // Фильтр по типу (generation, post view, награды, all)
      if (filterType) {
        if (filterType === 'generation') {
          // generation включает generation и video_generation
          if (tx.type !== 'generation' && tx.type !== 'video_generation') {
            return false;
          }
        } else if (filterType === 'post_view') {
          // post view - это view
          if (tx.type !== 'view') {
            return false;
          }
        } else if (filterType === 'rewards') {
          // награды - это reward и referral
          if (tx.type !== 'reward' && tx.type !== 'referral') {
            return false;
          }
        }
        // Если filterType === 'all' или null, пропускаем все
      }
      // Фильтр по знаку
      if (filterSign === 'positive' && tx.amount <= 0) {
        return false;
      }
      if (filterSign === 'negative' && tx.amount >= 0) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      let comparison = 0;
      
      if (sortField === 'date') {
        comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      } else if (sortField === 'amount') {
        comparison = a.amount - b.amount;
      }
      
      return sortDirection === 'asc' ? comparison : -comparison;
    });

  const handleSortChange = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  // Функция для форматирования полного числа без обрезки
  const formatFullAmount = (amount: number): string => {
    if (!Number.isFinite(amount)) {
      return '0';
    }
    // Форматируем до 10 знаков после запятой без обрезки
    const formatted = amount.toFixed(10);
    // Удаляем trailing zeros, но оставляем минимум до 8 знаков после запятой если есть дробная часть
    return formatted.replace(/\.?0+$/, '') || '0';
  };

  return (
    <>
      {/* Мобильная версия - прозрачный LiquidGlass с небольшим фиолетовым свечением по кругу */}
      <div className="md:hidden mb-6 relative rounded-2xl overflow-hidden"
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.013)',
          border: '1px solid rgba(103, 0, 230, 0.2)',
          backdropFilter: 'blur(20px) saturate(180%)',
          WebkitBackdropFilter: 'blur(20px) saturate(180%)',
          boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 20px rgba(103, 0, 230, 0.07), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
        }}
      >
        {/* Фиолетовое свечение по всей ширине сверху плашки (в 2-3 раза менее яркое) */}
        <div className="absolute inset-0 pointer-events-none"
          style={{
            background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.07) 0%, rgba(103, 0, 230, 0.02) 30%, transparent 60%)',
          }}
        />
        {/* Свечение по кругу (в 2-3 раза менее яркое) */}
        <div className="absolute inset-0 pointer-events-none rounded-2xl"
          style={{
            background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.05) 0%, transparent 70%)',
          }}
        />
        {/* Liquid glass эффект */}
        <div 
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'rgba(255, 255, 255, 0.08)',
            mixBlendMode: 'overlay',
          }}
        />
        
        <div className="relative z-10 p-4">
          <div className="flex flex-row items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-white">{t('points.recentTransactions')}</h2>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowSort(!showSort)}
                className="text-white/70 hover:text-white transition-colors p-2 rounded-xl hover:bg-white/10"
                aria-label="Toggle sort"
              >
                <ArrowsUpDownIcon className="w-5 h-5" />
              </button>
              <button
                onClick={() => setShowFilters(!showFilters)}
                className="text-white/70 hover:text-white transition-colors p-2 rounded-xl hover:bg-white/10"
                aria-label="Toggle filters"
              >
                <FunnelIcon className="w-5 h-5" />
              </button>
            </div>
          </div>
          
          {/* Сортировка - мобильная версия */}
          {showSort && (
            <div className="mb-4 space-y-3 p-4 rounded-2xl bg-white/5 backdrop-blur-sm border border-white/10">
              <div className="flex items-center justify-between">
                <p className="text-sm text-white/80 font-medium">Sort by:</p>
                <button
                  onClick={() => setShowSort(false)}
                  className="text-white/70 hover:text-white transition-colors"
                  aria-label="Close sort"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleSortChange('date')}
                  className={`flex-1 flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-sm transition-all ${
                    sortField === 'date'
                      ? 'bg-white/20 text-white'
                      : 'bg-white/5 text-white/70 hover:bg-white/10'
                  }`}
                >
                  Date
                  {sortField === 'date' && (
                    sortDirection === 'asc' ? (
                      <ChevronUpIcon className="w-4 h-4" />
                    ) : (
                      <ChevronDownIcon className="w-4 h-4" />
                    )
                  )}
                </button>
                <button
                  onClick={() => handleSortChange('amount')}
                  className={`flex-1 flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-sm transition-all ${
                    sortField === 'amount'
                      ? 'bg-white/20 text-white'
                      : 'bg-white/5 text-white/70 hover:bg-white/10'
                  }`}
                >
                  Amount
                  {sortField === 'amount' && (
                    sortDirection === 'asc' ? (
                      <ChevronUpIcon className="w-4 h-4" />
                    ) : (
                      <ChevronDownIcon className="w-4 h-4" />
                    )
                  )}
                </button>
              </div>
            </div>
          )}
          
          {/* Фильтры - мобильная версия */}
          {showFilters && (
            <div className="mb-4 space-y-3 p-4 rounded-2xl bg-white/5 backdrop-blur-sm border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm text-white/80 font-medium">Filters:</p>
                <button
                  onClick={() => setShowFilters(false)}
                  className="text-white/70 hover:text-white transition-colors"
                  aria-label="Close filters"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>
              
              {/* Фильтр по знаку */}
              <div className="space-y-2">
                <p className="text-sm text-white/80 font-medium">Filter by sign:</p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setFilterSign('all')}
                    className={`flex-1 px-3 py-2 rounded-xl text-sm transition-all ${
                      filterSign === 'all'
                        ? 'bg-white/20 text-white'
                        : 'bg-white/5 text-white/70 hover:bg-white/10'
                    }`}
                  >
                    All
                  </button>
                  <button
                    onClick={() => setFilterSign('positive')}
                    className={`flex-1 px-3 py-2 rounded-xl text-sm transition-all ${
                      filterSign === 'positive'
                        ? 'bg-white/20 text-white'
                        : 'bg-white/5 text-white/70 hover:bg-white/10'
                    }`}
                  >
                    +
                  </button>
                  <button
                    onClick={() => setFilterSign('negative')}
                    className={`flex-1 px-3 py-2 rounded-xl text-sm transition-all ${
                      filterSign === 'negative'
                        ? 'bg-white/20 text-white'
                        : 'bg-white/5 text-white/70 hover:bg-white/10'
                    }`}
                  >
                    -
                  </button>
                </div>
              </div>
              
              {/* Фильтр по типу */}
              <div className="space-y-2">
                <p className="text-sm text-white/80 font-medium">Filter by type:</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setFilterType(filterType === 'all' ? null : 'all')}
                    className={`px-3 py-2 rounded-xl text-sm transition-all ${
                      filterType === 'all'
                        ? 'bg-white/20 text-white'
                        : 'bg-white/5 text-white/70 hover:bg-white/10'
                    }`}
                  >
                    All
                  </button>
                  <button
                    onClick={() => setFilterType(filterType === 'generation' ? null : 'generation')}
                    className={`px-3 py-2 rounded-xl text-sm transition-all ${
                      filterType === 'generation'
                        ? 'bg-white/20 text-white'
                        : 'bg-white/5 text-white/70 hover:bg-white/10'
                    }`}
                  >
                    {t('points.postGeneration')}
                  </button>
                  <button
                    onClick={() => setFilterType(filterType === 'post_view' ? null : 'post_view')}
                    className={`px-3 py-2 rounded-xl text-sm transition-all ${
                      filterType === 'post_view'
                        ? 'bg-white/20 text-white'
                        : 'bg-white/5 text-white/70 hover:bg-white/10'
                    }`}
                  >
                    {t('points.postView')}
                  </button>
                  <button
                    onClick={() => setFilterType(filterType === 'rewards' ? null : 'rewards')}
                    className={`px-3 py-2 rounded-xl text-sm transition-all ${
                      filterType === 'rewards'
                        ? 'bg-white/20 text-white'
                        : 'bg-white/5 text-white/70 hover:bg-white/10'
                    }`}
                  >
                    {t('points.rewards')}
                  </button>
                </div>
              </div>
              
              {/* Сброс фильтров */}
              {(filterType || filterSign !== 'all') && (
                <button
                  onClick={() => {
                    setFilterType(null);
                    setFilterSign('all');
                  }}
                  className="w-full px-3 py-2 rounded-xl text-sm bg-white/10 text-white/90 hover:bg-white/20 transition-all"
                >
                  Reset filters
                </button>
              )}
            </div>
          )}
          {loading ? (
            <div className="flex justify-center p-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white"></div>
            </div>
          ) : transactions.length === 0 ? (
            <div className="text-center py-8 text-white/70">
              {t('points.noTransactions')}
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {filteredAndSortedTransactions.map((tx) => (
                  <button
                    key={tx.id}
                    onClick={() => setSelectedTransaction(tx)}
                    className="group w-full flex items-center justify-between p-4 rounded-2xl transition-all duration-200 hover:scale-[1.02] active:scale-95 cursor-pointer text-left"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.05)',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      backdropFilter: 'blur(10px)',
                      WebkitBackdropFilter: 'blur(10px)',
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
                    <div className="flex items-center space-x-3 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0 backdrop-blur-sm">
                        {getTransactionIcon(tx.type, tx.amount)}
                      </div>
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <p className="font-medium truncate text-white">{getTransactionDescription(tx)}</p>
                        <p className="text-sm text-white/60 truncate">
                          {format(new Date(tx.createdAt), 'MMM dd, yyyy HH:mm')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2 flex-shrink-0 ml-2">
                      <div className="font-semibold text-white whitespace-nowrap text-sm">
                        {(() => {
                          const formatted = formatBalance(Math.abs(tx.amount), 3);
                          const isNegative = tx.amount < 0 && formatted !== '0';
                          return isNegative ? `-${formatted}` : (tx.amount > 0 ? `+${formatted}` : formatted);
                        })()}
                      </div>
                      <InformationCircleIcon className="w-5 h-5 text-white/60 flex-shrink-0" />
                    </div>
                  </button>
                ))}
              </div>
              {/* Элемент для IntersectionObserver - всегда присутствует в DOM для мобильной версии */}
              {hasMore && (
                <div ref={observerTargetMobile} className="flex justify-center py-4 min-h-[60px]">
                  {loadingMore && (
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Десктопная версия */}
      <Card className="hidden md:block mb-6">
        <CardHeader className="flex flex-row items-center justify-between">
          <h2 className="text-lg font-semibold">{t('points.recentTransactions')}</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSort(!showSort)}
              className="text-primary-600 hover:text-primary-800 transition-colors p-1"
              aria-label="Toggle sort"
            >
              <ArrowsUpDownIcon className="w-5 h-5" />
            </button>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="text-primary-600 hover:text-primary-800 transition-colors p-1"
              aria-label="Toggle filters"
            >
              <FunnelIcon className="w-5 h-5" />
            </button>
          </div>
        </CardHeader>
        
        {/* Сортировка - десктопная версия */}
        {showSort && (
          <div className="px-6 pb-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm text-[var(--text-secondary)] font-medium">Sort by:</p>
              <button
                onClick={() => setShowSort(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--foreground)] transition-colors"
                aria-label="Close sort"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              <div className="flex gap-2">
                <button
                  onClick={() => handleSortChange('date')}
                  className={`flex-1 flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-sm transition-all border ${
                    sortField === 'date'
                      ? 'bg-primary-50 border-primary-300 text-primary-700'
                      : 'bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--background)]'
                  }`}
                >
                  Date
                  {sortField === 'date' && (
                    sortDirection === 'asc' ? (
                      <ChevronUpIcon className="w-4 h-4" />
                    ) : (
                      <ChevronDownIcon className="w-4 h-4" />
                    )
                  )}
                </button>
                <button
                  onClick={() => handleSortChange('amount')}
                  className={`flex-1 flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-sm transition-all border ${
                    sortField === 'amount'
                      ? 'bg-primary-50 border-primary-300 text-primary-700'
                      : 'bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--background)]'
                  }`}
                >
                  Amount
                  {sortField === 'amount' && (
                    sortDirection === 'asc' ? (
                      <ChevronUpIcon className="w-4 h-4" />
                    ) : (
                      <ChevronDownIcon className="w-4 h-4" />
                    )
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
        
        {/* Фильтры - десктопная версия */}
        {showFilters && (
          <div className="px-6 pb-4 space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-[var(--text-secondary)] font-medium">Filters:</p>
              <button
                onClick={() => setShowFilters(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--foreground)] transition-colors"
                aria-label="Close filters"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            
            {/* Фильтр по знаку */}
            <div className="space-y-2">
              <p className="text-sm text-[var(--text-secondary)] font-medium">Filter by sign:</p>
              <div className="flex gap-2">
                <button
                  onClick={() => setFilterSign('all')}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm transition-all border ${
                    filterSign === 'all'
                      ? 'bg-primary-50 border-primary-300 text-primary-700'
                      : 'bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--background)]'
                  }`}
                >
                  All
                </button>
                <button
                  onClick={() => setFilterSign('positive')}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm transition-all border ${
                    filterSign === 'positive'
                      ? 'bg-primary-50 border-primary-300 text-primary-700'
                      : 'bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--background)]'
                  }`}
                >
                  +
                </button>
                <button
                  onClick={() => setFilterSign('negative')}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm transition-all border ${
                    filterSign === 'negative'
                      ? 'bg-primary-50 border-primary-300 text-primary-700'
                      : 'bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--background)]'
                  }`}
                >
                  -
                </button>
              </div>
            </div>
            
            {/* Фильтр по типу */}
            <div className="space-y-2">
              <p className="text-sm text-[var(--text-secondary)] font-medium">Filter by type:</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setFilterType(filterType === 'all' ? null : 'all')}
                  className={`px-3 py-2 rounded-lg text-sm transition-all border ${
                    filterType === 'all'
                      ? 'bg-primary-50 border-primary-300 text-primary-700'
                      : 'bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--background)]'
                  }`}
                >
                  All
                </button>
                <button
                  onClick={() => setFilterType(filterType === 'generation' ? null : 'generation')}
                  className={`px-3 py-2 rounded-lg text-sm transition-all border ${
                    filterType === 'generation'
                      ? 'bg-primary-50 border-primary-300 text-primary-700'
                      : 'bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--background)]'
                  }`}
                >
                  {t('points.postGeneration')}
                </button>
                <button
                  onClick={() => setFilterType(filterType === 'post_view' ? null : 'post_view')}
                  className={`px-3 py-2 rounded-lg text-sm transition-all border ${
                    filterType === 'post_view'
                      ? 'bg-primary-50 border-primary-300 text-primary-700'
                      : 'bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--background)]'
                  }`}
                >
                  {t('points.postView')}
                </button>
                <button
                  onClick={() => setFilterType(filterType === 'rewards' ? null : 'rewards')}
                  className={`px-3 py-2 rounded-lg text-sm transition-all border ${
                    filterType === 'rewards'
                      ? 'bg-primary-50 border-primary-300 text-primary-700'
                      : 'bg-[var(--card-bg)] border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--background)]'
                  }`}
                >
                  {t('points.reward')}
                </button>
              </div>
            </div>
            
            {/* Сброс фильтров */}
            {(filterType || filterSign !== 'all') && (
              <button
                onClick={() => {
                  setFilterType(null);
                  setFilterSign('all');
                }}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--card-bg)] border border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--background)] transition-all"
              >
                Reset filters
              </button>
            )}
          </div>
        )}
        
        <CardContent>
          {loading ? (
            <div className="flex justify-center p-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
            </div>
          ) : transactions.length === 0 ? (
            <div className="text-center py-8 text-[var(--foreground)]">
              {t('points.noTransactions')}
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {filteredAndSortedTransactions.map((tx) => (
                  <button
                    key={tx.id}
                    onClick={() => setSelectedTransaction(tx)}
                    className="group w-full flex items-center justify-between p-3 bg-[var(--card-bg)]/50 rounded-lg hover:bg-white hover:text-black transition-colors cursor-pointer text-left focus:outline-none focus:ring-0 active:bg-white active:text-black"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-primary-50 flex items-center justify-center flex-shrink-0">
                        {getTransactionIcon(tx.type, tx.amount)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium truncate">{getTransactionDescription(tx)}</p>
                        <p className="text-sm opacity-70">
                          {format(new Date(tx.createdAt), 'MMM dd, yyyy HH:mm')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2 flex-shrink-0 ml-2">
                      <div className={`font-semibold group-hover:text-black text-sm ${getAmountColor(tx.amount)}`}>
                        {(() => {
                          const formatted = formatBalance(Math.abs(tx.amount), 3);
                          const isNegative = tx.amount < 0 && formatted !== '0';
                          return isNegative ? `-${formatted}` : (tx.amount > 0 ? `+${formatted}` : formatted);
                        })()}
                      </div>
                      <InformationCircleIcon className="w-5 h-5 opacity-70 group-hover:opacity-100" />
                    </div>
                  </button>
                ))}
              </div>
              {/* Элемент для IntersectionObserver - всегда присутствует в DOM для десктопной версии */}
              {hasMore && (
                <div ref={observerTargetDesktop} className="flex justify-center py-4">
                  {loadingMore && (
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-600"></div>
                  )}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {selectedTransaction && (
        <div
          className={`fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm ${
            selectedTransaction === null ? 'hidden' : ''
          }`}
          style={{
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            margin: 0,
            padding: 0,
          }}
          onClick={() => {
            setSelectedTransaction(null);
            const event = new CustomEvent('transactionDialogClosed');
            window.dispatchEvent(event);
          }}
        >
          {/* Мобильная версия - LiquidGlass стиль */}
          <div
            className="md:hidden relative w-full max-w-md mx-4 rounded-2xl overflow-hidden p-6 outline-none"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.013)',
              border: '1px solid rgba(103, 0, 230, 0.2)',
              backdropFilter: 'blur(20px) saturate(180%)',
              WebkitBackdropFilter: 'blur(20px) saturate(180%)',
              boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 20px rgba(103, 0, 230, 0.1), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Фиолетовое свечение по всей ширине сверху плашки */}
            <div className="absolute inset-0 pointer-events-none"
              style={{
                background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.07) 0%, rgba(103, 0, 230, 0.02) 30%, transparent 60%)',
              }}
            />
            {/* Свечение по кругу */}
            <div className="absolute inset-0 pointer-events-none rounded-2xl"
              style={{
                background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.05) 0%, transparent 70%)',
              }}
            />
            {/* Liquid glass эффект */}
            <div 
              className="absolute inset-0 pointer-events-none"
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                mixBlendMode: 'overlay',
              }}
            />
            
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-white">
                  {t('points.transactionHistory')}
                </h2>
                <button
                  onClick={() => {
                    setSelectedTransaction(null);
                    const event = new CustomEvent('transactionDialogClosed');
                    window.dispatchEvent(event);
                  }}
                  className="text-white/70 hover:text-white transition-colors p-1 rounded hover:bg-white/10"
                  aria-label="Close"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

            {/* Animated background container */}
            <div
              className="relative w-full overflow-hidden rounded-xl border border-cyan-500/30 p-6 mb-4"
              style={{
                background: `linear-gradient(135deg,
                  rgba(6, 182, 212, 0.05) 0%,
                  rgba(139, 92, 246, 0.05) 50%,
                  rgba(59, 130, 246, 0.05) 100%)`,
                minHeight: '150px',
              }}
            >
              {/* Animated grid background */}
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage: `
                    linear-gradient(rgba(6, 182, 212, 0.1) 1px, transparent 1px),
                    linear-gradient(90deg, rgba(6, 182, 212, 0.1) 1px, transparent 1px)
                  `,
                  backgroundSize: '20px 20px',
                }}
              />

              {/* Animated neural network lines */}
              <div className="absolute inset-0 pointer-events-none">
                <div
                  className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-cyan-400/30 to-transparent"
                  style={{
                    top: '20%',
                  }}
                />
                <div
                  className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-purple-400/30 to-transparent"
                  style={{
                    top: '50%',
                  }}
                />
                <div
                  className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-blue-400/30 to-transparent"
                  style={{
                    top: '80%',
                  }}
                />
              </div>

              {/* Transaction icon */}
              <div className="relative z-10 flex flex-col items-center justify-center h-full space-y-3">
                <div className="w-14 h-14 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center">
                  {getTransactionIcon(selectedTransaction.type, selectedTransaction.amount)}
                </div>
                <div className="text-center">
                  <p className="text-xs text-white/60">{t('points.type')}</p>
                  <p className="text-sm font-semibold text-white mt-1">
                    {getTransactionTypeLabel(selectedTransaction.type)}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl p-4 space-y-3 backdrop-blur-sm border border-white/10"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                }}
              >
                <div className="flex justify-between items-center">
                  <span className="text-xs text-white/70">{t('points.type')}:</span>
                  <span className="text-sm font-semibold text-white">
                    {getTransactionTypeLabel(selectedTransaction.type)}
                  </span>
                </div>
                
                <div className="flex justify-between items-center">
                  <span className="text-xs text-white/70">{t('points.amountLabel')}:</span>
                  <span className={`text-sm font-semibold whitespace-nowrap ${
                    selectedTransaction.amount > 0 ? 'text-green-400' : selectedTransaction.amount < 0 ? 'text-red-400' : 'text-white'
                  }`}>
                    {(() => {
                      const formatted = formatFullAmount(Math.abs(selectedTransaction.amount));
                      const isNegative = selectedTransaction.amount < 0 && formatted !== '0';
                      return isNegative ? `-${formatted}` : (selectedTransaction.amount > 0 ? `+${formatted}` : formatted);
                    })()}
                  </span>
                </div>

                {selectedTransaction.status && (
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-white/70">{t('points.status')}:</span>
                    <span className={`text-xs font-medium ${
                      selectedTransaction.status === 'completed' ? 'text-green-400' : 
                      selectedTransaction.status === 'pending' ? 'text-yellow-400' : 
                      'text-white/60'
                    }`}>
                      {getStatusLabel(selectedTransaction.status)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between items-center">
                  <span className="text-xs text-white/70">Created:</span>
                  <span className="text-xs font-medium text-white/90 whitespace-nowrap">
                    {format(new Date(selectedTransaction.createdAt), 'MMM dd, yyyy HH:mm')}
                  </span>
                </div>

                <div className="pt-2 border-t border-white/10">
                  <span className="text-xs text-white/70">Transaction ID:</span>
                  <p className="font-mono text-xs text-white/60 break-all mt-1 p-1.5 rounded bg-white/5">
                    {selectedTransaction.id}
                  </p>
                </div>
              </div>

              {(selectedTransaction.fromUserId || selectedTransaction.toUserId) && (
                <div className="rounded-xl p-4 space-y-2 backdrop-blur-sm border border-white/10"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  }}
                >
                  <h3 className="text-xs font-semibold text-white mb-1">Participants:</h3>
                  {selectedTransaction.fromUserId && selectedTransaction.fromUserId !== selectedTransaction.toUserId && (
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-xs text-white/70 whitespace-nowrap">{t('points.from')}:</span>
                      {selectedTransaction.fromUsername ? (
                        <Link
                          href={`/profile/${selectedTransaction.fromUsername}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            sessionStorage.setItem('returnToTransaction', selectedTransaction.id);
                          }}
                          className="text-xs text-cyan-400 hover:text-cyan-300 hover:underline truncate"
                        >
                          {selectedTransaction.fromUsername}
                        </Link>
                      ) : (
                        <span className="font-mono text-xs text-white/60 truncate">
                          {selectedTransaction.fromUserId.length > 8 ? selectedTransaction.fromUserId.substring(0, 8) + '...' : selectedTransaction.fromUserId}
                        </span>
                      )}
                    </div>
                  )}
                  {selectedTransaction.toUserId && (
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-xs text-white/70 whitespace-nowrap">{t('points.to')}:</span>
                      {selectedTransaction.toUsername ? (
                        <Link
                          href={`/profile/${selectedTransaction.toUsername}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            sessionStorage.setItem('returnToTransaction', selectedTransaction.id);
                          }}
                          className="text-xs text-cyan-400 hover:text-cyan-300 hover:underline truncate"
                        >
                          {selectedTransaction.toUsername}
                        </Link>
                      ) : (
                        <span className="font-mono text-xs text-white/60 truncate">
                          {selectedTransaction.toUserId.length > 8 ? selectedTransaction.toUserId.substring(0, 8) + '...' : selectedTransaction.toUserId}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Для P2P сделок показываем ссылку на сделку - мобильная версия */}
              {selectedTransaction.type === 'p2p_deal' && selectedTransaction.dealId && (
                <div className="rounded-xl p-4 space-y-2 backdrop-blur-sm border border-white/10"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  }}
                >
                  <h3 className="text-xs font-semibold text-white mb-1">P2P Deal:</h3>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-xs text-white/70 whitespace-nowrap">Deal ID:</span>
                    <Link
                      href={`/points/p2p/${selectedTransaction.dealId}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTransaction(null);
                      }}
                      className="text-xs text-cyan-400 hover:text-cyan-300 hover:underline font-mono truncate"
                    >
                      {selectedTransaction.dealId}
                    </Link>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-xs text-white/70 whitespace-nowrap">Transaction ID:</span>
                    <span className="font-mono text-xs text-white/60 truncate">
                      {selectedTransaction.id}
                    </span>
                  </div>
                </div>
              )}

              {/* Для реферальных транзакций не показываем детали о посте */}
              {selectedTransaction.postId && selectedTransaction.postOwnerUsername && selectedTransaction.type !== 'referral' && selectedTransaction.type !== 'p2p_deal' && (
                <div className="rounded-xl p-4 space-y-2 backdrop-blur-sm border border-white/10"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  }}
                >
                  <h3 className="text-xs font-semibold text-white mb-1 flex items-center">
                    <VideoCameraIcon className="w-3 h-3 mr-2 text-white/70" />
                    Video:
                  </h3>
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-xs text-white/70 whitespace-nowrap">Post ID:</span>
                      <span className="font-mono text-xs text-white/60 bg-white/5 p-1.5 rounded truncate">
                        {selectedTransaction.postId.length > 8 ? selectedTransaction.postId.substring(0, 8) + '...' : selectedTransaction.postId}
                      </span>
                    </div>
                    {selectedTransaction.postOwnerUsername && (
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-xs text-white/70 whitespace-nowrap">Author:</span>
                        <Link
                          href={`/profile/${selectedTransaction.postOwnerUsername}`}
                          onClick={(e) => {
                            e.stopPropagation();
                          }}
                          className="text-xs text-cyan-400 hover:text-cyan-300 hover:underline truncate"
                        >
                          {selectedTransaction.postOwnerUsername}
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              )}
              </div>
            </div>
          </div>

          {/* Десктопная версия - без изменений */}
          <div
            className="hidden md:block relative w-full max-w-md mx-4 bg-[var(--background)] rounded-2xl border border-[var(--border-color)] shadow-xl p-6 outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold bg-gradient-to-r from-cyan-400 via-purple-400 to-blue-400 bg-clip-text text-transparent">
                {t('points.transactionHistory')}
              </h2>
              <button
                onClick={() => {
                  setSelectedTransaction(null);
                  const event = new CustomEvent('transactionDialogClosed');
                  window.dispatchEvent(event);
                }}
                className="text-[var(--text-secondary)] hover:text-[var(--foreground)] transition-colors p-1 rounded hover:bg-[var(--border-color)]"
                aria-label="Close"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Animated background container */}
            <div
              className="relative w-full overflow-hidden rounded-xl border border-cyan-500/30 p-6 mb-4"
              style={{
                background: `linear-gradient(135deg,
                  rgba(6, 182, 212, 0.05) 0%,
                  rgba(139, 92, 246, 0.05) 50%,
                  rgba(59, 130, 246, 0.05) 100%)`,
                minHeight: '150px',
              }}
            >
              {/* Animated grid background */}
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage: `
                    linear-gradient(rgba(6, 182, 212, 0.1) 1px, transparent 1px),
                    linear-gradient(90deg, rgba(6, 182, 212, 0.1) 1px, transparent 1px)
                  `,
                  backgroundSize: '20px 20px',
                }}
              />

              {/* Animated neural network lines */}
              <div className="absolute inset-0 pointer-events-none">
                <div
                  className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-cyan-400/30 to-transparent"
                  style={{
                    top: '20%',
                  }}
                />
                <div
                  className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-purple-400/30 to-transparent"
                  style={{
                    top: '50%',
                  }}
                />
                <div
                  className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-blue-400/30 to-transparent"
                  style={{
                    top: '80%',
                  }}
                />
              </div>

              {/* Transaction icon */}
              <div className="relative z-10 flex flex-col items-center justify-center h-full space-y-3">
                <div className="w-14 h-14 rounded-full bg-primary-50 flex items-center justify-center">
                  {getTransactionIcon(selectedTransaction.type, selectedTransaction.amount)}
                </div>
                <div className="text-center">
                  <p className="text-xs text-[var(--text-secondary)]">{t('points.type')}</p>
                  <p className="text-sm font-semibold text-[var(--foreground)] mt-1">
                    {getTransactionTypeLabel(selectedTransaction.type)}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="bg-[var(--card-bg)]/50 rounded-lg p-3 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-[var(--text-secondary)]">{t('points.amountLabel')}:</span>
                  <span className={`text-sm font-semibold ${getAmountColor(selectedTransaction.amount)}`}>
                    {selectedTransaction.amount > 0 ? '+' : ''}
                    {formatFullAmount(selectedTransaction.amount)}
                  </span>
                </div>

                {selectedTransaction.status && (
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-[var(--text-secondary)]">{t('points.status')}:</span>
                    <span className={`text-xs font-medium ${getStatusColor(selectedTransaction.status)}`}>
                      {getStatusLabel(selectedTransaction.status)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between items-center">
                  <span className="text-xs text-[var(--text-secondary)]">Created:</span>
                  <span className="text-xs font-medium text-[var(--foreground)]">
                    {format(new Date(selectedTransaction.createdAt), 'MMM dd, yyyy HH:mm')}
                  </span>
                </div>

                <div className="pt-2 border-t border-[var(--border-color)]">
                  <span className="text-xs text-[var(--text-secondary)]">Transaction ID:</span>
                  <p className="font-mono text-xs text-[var(--foreground)]/80 break-all mt-1 bg-[var(--background)] p-1.5 rounded">
                    {selectedTransaction.id}
                  </p>
                </div>
              </div>

              {(selectedTransaction.fromUserId || selectedTransaction.toUserId) && (
                <div className="bg-[var(--card-bg)]/50 rounded-lg p-3 space-y-2">
                  <h3 className="text-xs font-semibold text-[var(--foreground)] mb-1">Participants:</h3>
                  {selectedTransaction.fromUserId && selectedTransaction.fromUserId !== selectedTransaction.toUserId && (
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-[var(--text-secondary)]">{t('points.from')}:</span>
                      {selectedTransaction.fromUsername ? (
                        <Link
                          href={`/profile/${selectedTransaction.fromUsername}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            sessionStorage.setItem('returnToTransaction', selectedTransaction.id);
                          }}
                          className="text-xs text-primary-500 hover:text-primary-400 hover:underline"
                        >
                          {selectedTransaction.fromUsername}
                        </Link>
                      ) : (
                        <span className="font-mono text-xs text-[var(--foreground)]">
                          {selectedTransaction.fromUserId}
                        </span>
                      )}
                    </div>
                  )}
                  {selectedTransaction.toUserId && (
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-[var(--text-secondary)]">{t('points.to')}:</span>
                      {selectedTransaction.toUsername ? (
                        <Link
                          href={`/profile/${selectedTransaction.toUsername}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            sessionStorage.setItem('returnToTransaction', selectedTransaction.id);
                          }}
                          className="text-xs text-primary-500 hover:text-primary-400 hover:underline"
                        >
                          {selectedTransaction.toUsername}
                        </Link>
                      ) : (
                        <span className="font-mono text-xs text-[var(--foreground)]">
                          {selectedTransaction.toUserId}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Для P2P сделок показываем ссылку на сделку - десктопная версия */}
              {selectedTransaction.type === 'p2p_deal' && selectedTransaction.dealId && (
                <div className="bg-[var(--card-bg)]/50 rounded-lg p-3 space-y-2">
                  <h3 className="text-xs font-semibold text-[var(--foreground)] mb-1">P2P Deal:</h3>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-xs text-[var(--text-secondary)]">Deal ID:</span>
                    <Link
                      href={`/points/p2p/${selectedTransaction.dealId}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTransaction(null);
                      }}
                      className="text-xs text-primary-500 hover:text-primary-400 hover:underline font-mono truncate"
                    >
                      {selectedTransaction.dealId}
                    </Link>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-xs text-[var(--text-secondary)]">Transaction ID:</span>
                    <span className="font-mono text-xs text-[var(--foreground)]/80 bg-[var(--background)] p-1.5 rounded truncate">
                      {selectedTransaction.id}
                    </span>
                  </div>
                </div>
              )}

              {/* Для реферальных транзакций не показываем детали о посте */}
              {selectedTransaction.postId && selectedTransaction.postOwnerUsername && selectedTransaction.type !== 'referral' && selectedTransaction.type !== 'p2p_deal' && (
                <div className="bg-[var(--card-bg)]/50 rounded-lg p-3 space-y-2">
                  <h3 className="text-xs font-semibold text-[var(--foreground)] mb-1 flex items-center">
                    <VideoCameraIcon className="w-3 h-3 mr-2" />
                    Video:
                  </h3>
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-[var(--text-secondary)]">Post ID:</span>
                      <span className="font-mono text-xs text-[var(--foreground)]/80 bg-[var(--background)] p-1.5 rounded">
                        {selectedTransaction.postId}
                      </span>
                    </div>
                    {selectedTransaction.postOwnerUsername && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-[var(--text-secondary)]">Author:</span>
                        <Link
                          href={`/profile/${selectedTransaction.postOwnerUsername}`}
                          onClick={(e) => {
                            e.stopPropagation();
                          }}
                          className="text-xs text-primary-500 hover:text-primary-400 hover:underline"
                        >
                          {selectedTransaction.postOwnerUsername}
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}