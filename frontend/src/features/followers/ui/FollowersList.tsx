'use client';

import { RelationshipListItem, usersService } from '@/entities/user';
import React, { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Avatar } from '@/shared/ui/avatar';
import { UnfollowConfirmModal } from './UnfollowConfirmModal';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface FollowersListProps {
  isOpen: boolean;
  onClose: () => void;
  username: string;
  type: 'followers' | 'following';
  title: string;
  isOwnProfile?: boolean;
  onUnfollow?: (username: string) => void;
}

export function FollowersList({ isOpen, onClose, username, type, title, isOwnProfile = false, onUnfollow }: FollowersListProps) {
  const { t } = useTranslation();
  const [items, setItems] = useState<RelationshipListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [unfollowingIds, setUnfollowingIds] = useState<Set<string>>(new Set());
  const [confirmingUnfollow, setConfirmingUnfollow] = useState<string | null>(null);

  const loadMore = useCallback(async (reset = false, currentOffset = 0) => {
    setLoading(true);

    try {
      const response = type === 'followers' 
        ? await usersService.getFollowers(username, { limit: 20, offset: currentOffset })
        : await usersService.getFollowing(username, { limit: 20, offset: currentOffset });

      if (response.success) {
        if (reset) {
          setItems(response.items);
        } else {
          setItems((prev: RelationshipListItem[]) => [...prev, ...response.items]);
        }
        setTotal(response.total);
        const newOffset = currentOffset + response.items.length;
        setOffset(newOffset);
        setHasMore(response.items.length === 20 && newOffset < response.total);
      } else {
        toast.error(response.error || 'Failed to load list');
      }
    } catch (error) {
      toast.error('Failed to load list');
    } finally {
      setLoading(false);
    }
  }, [type, username]);

  useEffect(() => {
    if (isOpen) {
      setOffset(0);
      setItems([]);
      setHasMore(true);
      setConfirmingUnfollow(null);
      loadMore(true, 0);
    }
  }, [isOpen, username, type, loadMore]);

  const handleUnfollowClick = (targetUsername: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmingUnfollow(targetUsername);
  };

  const handleCancelUnfollow = (e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmingUnfollow(null);
  };

  const handleConfirmUnfollow = async (targetUsername: string, e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (unfollowingIds.has(targetUsername)) return;
    
    setConfirmingUnfollow(null);
    setUnfollowingIds((prev: Set<string>) => new Set(prev).add(targetUsername));

    try {
      const response = await usersService.unfollow(targetUsername);
      
      if (response.success) {
        // Удаляем пользователя из списка
        setItems((prev: RelationshipListItem[]) => prev.filter((item: RelationshipListItem) => item.user.username !== targetUsername));
        setTotal((prev: number) => Math.max(0, prev - 1));
        
        if (onUnfollow) {
          onUnfollow(targetUsername);
        }
      } else {
        toast.error(response.error || 'Failed to unfollow');
      }
    } catch (error: any) {
      const rawMsg: string | undefined = error?.response?.data?.error || error?.message;
      toast.error(rawMsg || 'Failed to unfollow');
    } finally {
      setUnfollowingIds((prev: Set<string>) => {
        const next = new Set(prev);
        next.delete(targetUsername);
        return next;
      });
    }
  };

  const glassPanelStyle = {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    border: '1px solid rgba(103, 0, 230, 0.25)',
    backdropFilter: 'blur(20px) saturate(180%)',
    WebkitBackdropFilter: 'blur(20px) saturate(180%)',
    boxShadow: '0 4px 30px rgba(0, 0, 0, 0.15), 0 0 20px rgba(103, 0, 230, 0.12), inset 0 0 0 1px rgba(255, 255, 255, 0.08)',
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="relative rounded-2xl w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden"
        style={glassPanelStyle}
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-white/10">
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading && items.length === 0 ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-2 border-white/30 border-t-white" />
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-8 text-white/70">
              {type === 'followers' ? t('profile.noFollowersYet') : t('profile.noFollowingYet')}
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item: RelationshipListItem) => (
                <div
                  key={item.user.id}
                  className="flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 transition-colors border border-transparent hover:border-white/10"
                >
                  <div
                    className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                    onClick={() => {
                      setConfirmingUnfollow(null);
                      window.location.href = `/profile/${item.user.username}`;
                    }}
                  >
                    <Avatar
                      avatarUrl={item.user.avatarUrl}
                      username={item.user.username}
                      size="md"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-white truncate">
                        {item.user.username}
                      </p>
                      <p className="text-xs text-white/70">
                        @{item.user.username}
                      </p>
                    </div>
                  </div>
                  {isOwnProfile && type === 'following' && (
                    <button
                      onClick={(e) => handleUnfollowClick(item.user.username, e)}
                      disabled={unfollowingIds.has(item.user.username) || confirmingUnfollow !== null}
                      className="px-3 py-1.5 text-xs font-medium text-red-400 hover:text-red-300 rounded-xl hover:bg-white/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      {t('profile.unfollow')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {hasMore && items.length > 0 && !loading && (
            <div className="mt-4 text-center">
              <button
                onClick={() => !loading && loadMore(false, offset)}
                disabled={loading}
                className="px-4 py-2 text-sm text-primary-400 hover:text-primary-300 rounded-xl hover:bg-white/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t('common.loadMore')}
              </button>
            </div>
          )}
          {loading && items.length > 0 && (
            <div className="mt-4 text-center">
              <div className="inline-flex items-center text-sm text-white/70">
                <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white mr-2"></div>
                {t('common.loading')}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-white/10 text-sm text-white/70 text-center">
          {total} {type === 'followers' ? t('profile.followers') : t('profile.following')}
        </div>
      </div>

      {confirmingUnfollow !== null && (
        <UnfollowConfirmModal
          isOpen={true}
          username={confirmingUnfollow}
          onConfirm={() => {
            if (confirmingUnfollow) {
              const fakeEv = { stopPropagation: () => {} } as React.MouseEvent;
              handleConfirmUnfollow(confirmingUnfollow, fakeEv);
            }
          }}
          onCancel={() => handleCancelUnfollow({} as React.MouseEvent)}
          isLoading={unfollowingIds.has(confirmingUnfollow)}
        />
      )}
    </div>
  );
}

