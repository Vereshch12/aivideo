'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ServerStackIcon } from '@heroicons/react/24/outline';
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { User } from '@/entities/user';
import { Cog6ToothIcon, PlusIcon, CheckIcon, UserPlusIcon } from '@heroicons/react/24/outline';
import { settingsService } from '@/features/settings/api/settingsService';
import { ReferralDialog } from '@/features/referral';
import { Button } from '@/shared/ui/button/button';
import { useTranslation } from '@/shared/hooks/useTranslation';
import toast from 'react-hot-toast';

interface ProfileHeaderProps {
  user: User & { avatarUrl?: string };
  postsCount: number;
  balance: number;
  followersCount: number;
  followingCount: number;
  onShowFollowers: () => void;
  onShowFollowing: () => void;
  onAvatarUpdate?: (url: string) => void;
  /** При клике на счётчик постов — переключить на вкладку Posts (media) */
  onPostsClick?: () => void;
}

export function ProfileHeader({
  user,
  postsCount,
  balance,
  followersCount,
  followingCount,
  onShowFollowers,
  onShowFollowing,
  onAvatarUpdate,
  onPostsClick,
}: ProfileHeaderProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [imagePosition, setImagePosition] = useState({ x: 0, y: 0 });
  const [imageScale, setImageScale] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [showCropModal, setShowCropModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isReferralDialogOpen, setIsReferralDialogOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      toast.error(t('errors.generic'));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error(t('errors.generic'));
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      setPreview(e.target?.result as string);
      setSelectedFile(file);
      setShowCropModal(true);
      setImagePosition({ x: 0, y: 0 });
      setImageScale(1);
    };
    reader.readAsDataURL(file);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!previewRef.current) return;
    e.preventDefault();
    setIsDragging(true);
    const rect = previewRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    setDragStart({
      x: e.clientX - imagePosition.x - centerX,
      y: e.clientY - imagePosition.y - centerY,
    });
  };

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging || !previewRef.current) return;
    const rect = previewRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    
    const newX = e.clientX - dragStart.x - centerX;
    const newY = e.clientY - dragStart.y - centerY;
    
    const CROP_SIZE = 256;
    const radius = CROP_SIZE / 2;
    const maxOffset = Math.max(0, (imageScale - 1) * radius);
    
    setImagePosition({ 
      x: Math.max(-maxOffset, Math.min(maxOffset, newX)), 
      y: Math.max(-maxOffset, Math.min(maxOffset, newY)) 
    });
  }, [isDragging, dragStart, imageScale]);

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleWheel = useCallback((e: WheelEvent) => {
    if (!showCropModal) return;
    e.preventDefault();
    e.stopPropagation();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setImageScale(prev => Math.max(0.5, Math.min(3, prev * delta)));
  }, [showCropModal]);

  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove]);

  useEffect(() => {
    if (showCropModal && previewRef.current) {
      const element = previewRef.current;
      element.addEventListener('wheel', handleWheel, { passive: false });
      return () => {
        element.removeEventListener('wheel', handleWheel);
      };
    }
  }, [showCropModal, handleWheel]);

  const cropImage = async (): Promise<File> => {
    return new Promise((resolve, reject) => {
      if (!preview || !selectedFile) {
        reject(new Error('No image to crop'));
        return;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const CROP_SIZE = 256;
        const canvas = document.createElement('canvas');
        canvas.width = CROP_SIZE;
        canvas.height = CROP_SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not get canvas context'));
          return;
        }

        const displaySize = CROP_SIZE * imageScale;
        
        const imgAspect = img.width / img.height;
        let scaleFromSourceToDisplay;
        
        if (imgAspect > 1) {
          scaleFromSourceToDisplay = displaySize / img.height;
        } else {
          scaleFromSourceToDisplay = displaySize / img.width;
        }
        
        const visibleSourceWidth = displaySize / scaleFromSourceToDisplay;
        const visibleSourceHeight = displaySize / scaleFromSourceToDisplay;
        
        const circleCenterDisplayX = CROP_SIZE / 2;
        const circleCenterDisplayY = CROP_SIZE / 2;
        
        const imageCenterDisplayX = circleCenterDisplayX - imagePosition.x;
        const imageCenterDisplayY = circleCenterDisplayY - imagePosition.y;
        
        const visibleSourceCenterX = img.width / 2;
        const visibleSourceCenterY = img.height / 2;
        
        const offsetDisplayX = imageCenterDisplayX - circleCenterDisplayX;
        const offsetDisplayY = imageCenterDisplayY - circleCenterDisplayY;
        
        const offsetSourceX = offsetDisplayX / scaleFromSourceToDisplay;
        const offsetSourceY = offsetDisplayY / scaleFromSourceToDisplay;
        
        const cropCenterSourceX = visibleSourceCenterX + offsetSourceX;
        const cropCenterSourceY = visibleSourceCenterY + offsetSourceY;
        
        const cropDiameterSource = CROP_SIZE / scaleFromSourceToDisplay;
        
        const sourceX = cropCenterSourceX - cropDiameterSource / 2;
        const sourceY = cropCenterSourceY - cropDiameterSource / 2;

        ctx.save();
        ctx.beginPath();
        ctx.arc(circleCenterDisplayX, circleCenterDisplayY, CROP_SIZE / 2, 0, 2 * Math.PI);
        ctx.clip();
        
        const sx = Math.max(0, sourceX);
        const sy = Math.max(0, sourceY);
        const sw = Math.min(cropDiameterSource, img.width - sx);
        const sh = Math.min(cropDiameterSource, img.height - sy);
        
        const offsetX = sourceX < 0 ? -sourceX / cropDiameterSource * CROP_SIZE : 0;
        const offsetY = sourceY < 0 ? -sourceY / cropDiameterSource * CROP_SIZE : 0;
        const dw = sw / cropDiameterSource * CROP_SIZE;
        const dh = sh / cropDiameterSource * CROP_SIZE;
        
        ctx.drawImage(
          img,
          sx, sy, sw, sh,
          offsetX, offsetY, dw, dh
        );
        ctx.restore();

        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error('Failed to create blob'));
            return;
          }
          const file = new File([blob], 'avatar.png', { type: 'image/png' });
          resolve(file);
        }, 'image/png', 0.95);
      };
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = preview;
    });
  };

  const handleCropConfirm = async () => {
    if (!selectedFile) return;

    try {
      setUploading(true);
      const croppedFile = await cropImage();
      const result = await settingsService.uploadAvatar(croppedFile);
      onAvatarUpdate?.(result.avatarUrl);
      toast.success('Avatar updated successfully');
      setShowCropModal(false);
      setPreview(null);
      setSelectedFile(null);
      setImagePosition({ x: 0, y: 0 });
      setImageScale(1);
    } catch (error: any) {
      toast.error(error.message || 'Failed to upload avatar');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const getAvatarUrl = () => {
    if (!user.avatarUrl) return null;
    
    if (user.avatarUrl.startsWith('http')) {
      if (typeof window !== 'undefined' && window.location.hostname !== 'localhost') {
        if (user.avatarUrl.includes('localhost:3000')) {
          return user.avatarUrl.replace(/https?:\/\/localhost:3000/, '');
        }
      }
      return user.avatarUrl;
    }
    
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 
      (typeof window !== 'undefined' && window.location.hostname !== 'localhost'
        ? ''
        : 'http://localhost:3000');
    return `${apiBaseUrl}${user.avatarUrl}`;
  };

  const glassStyle = {
    backgroundColor: 'transparent',
    border: '1px solid rgba(255, 255, 255, 0.15)',
    backdropFilter: 'blur(2px)',
    WebkitBackdropFilter: 'blur(2px)',
    boxShadow: 'none',
  } as const;

  const glassHandlers = {
    onMouseDown: (e: React.MouseEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
    onMouseUp: (e: React.MouseEvent) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); },
    onTouchStart: (e: React.TouchEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
    onTouchEnd: (e: React.TouchEvent) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); },
  };

  const profileCardStyle = {
    backgroundColor: 'rgba(0, 0, 0, 0.013)',
    border: '1px solid rgba(103, 0, 230, 0.2)',
    backdropFilter: 'blur(20px) saturate(180%)',
    WebkitBackdropFilter: 'blur(20px) saturate(180%)',
    boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 20px rgba(103, 0, 230, 0.1), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
  };

  return (
    <>
      {/* Плашка инфы о профиле — в точности как баланс в /points (MobileBalanceCard) */}
      <div
        className="relative rounded-2xl overflow-hidden mb-6 md:mb-8"
        style={profileCardStyle}
      >
        <div className="absolute inset-0 pointer-events-none z-0" style={{ background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.2) 0%, rgba(103, 0, 230, 0.05) 30%, transparent 60%)' }} />
        <div className="absolute inset-0 pointer-events-none rounded-2xl z-0" style={{ background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.15) 0%, transparent 70%)' }} />
        <div className="absolute inset-0 pointer-events-none z-0" style={{ background: 'rgba(255, 255, 255, 0.08)', mixBlendMode: 'overlay' }} />

        <div className="relative z-10 p-4 md:p-6 text-[var(--foreground)]">
          {/* Настройки и Servers — над стеклом */}
          <div className="absolute top-4 right-4 z-20 flex flex-col gap-2 items-end">
            <button
              onClick={() => router.push('/settings')}
              className="flex items-center justify-center w-[76px] h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden"
              style={glassStyle}
              {...glassHandlers}
              aria-label={t('nav.settings')}
            >
              <Cog6ToothIcon className="w-4 h-4 text-white" />
            </button>
            <Link
              href="/servers"
              className="flex items-center justify-center w-[76px] h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden"
              style={glassStyle}
              {...glassHandlers}
              aria-label={t('nav.servers')}
            >
              <ServerStackIcon className="w-4 h-4 text-white" />
            </Link>
          </div>

          {/* Аватар слева, справа @username и кнопка рефералки (только иконка) */}
          <div className="flex items-start gap-3 md:gap-4">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="relative flex-shrink-0 w-[72px] h-[72px] rounded-2xl flex items-center justify-center overflow-hidden transition-all duration-200 hover:scale-105 active:scale-90 disabled:opacity-50"
              style={glassStyle}
              {...glassHandlers}
            >
              {getAvatarUrl() ? (
                <img src={getAvatarUrl()!} alt="Avatar" className="w-full h-full object-cover rounded-2xl" />
              ) : (
                <span className="text-2xl font-bold text-white">{user.username?.[0]?.toUpperCase() || 'U'}</span>
              )}
              {uploading && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-2xl">
                  <div className="animate-spin rounded-full h-6 w-6 border-2 border-white border-t-transparent" />
                </div>
              )}
              {!uploading && (
                <div className="absolute bottom-0 right-0 w-6 h-6 bg-primary-600 rounded-full flex items-center justify-center border-2 border-[var(--background)]">
                  <PlusIcon className="w-3 h-3 text-white" />
                </div>
              )}
            </button>
            <div className="flex-1 min-w-0 flex flex-col gap-2">
              <p className="text-lg font-bold text-white">@{user.username?.toLowerCase() || 'user'}</p>
              {/* Рефералка — над стеклом, чёткая */}
              <button
                onClick={() => setIsReferralDialogOpen(true)}
                className="relative z-20 flex items-center justify-center w-[76px] h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden"
                style={glassStyle}
                {...glassHandlers}
                aria-label={t('referral.title')}
              >
                <UserPlusIcon className="w-4 h-4 text-white" />
              </button>
            </div>
          </div>

          {/* Подписчики, подписки, посты — под аватаркой и рефералкой */}
          <div className="flex flex-wrap gap-2 justify-center md:justify-center mt-4">
            <button
              type="button"
              onClick={() => onPostsClick?.()}
              className="flex items-center justify-center gap-1.5 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
              style={glassStyle}
              {...glassHandlers}
            >
              <span className="text-sm font-bold text-white tabular-nums">{postsCount}</span>
              <span className="text-xs text-white/90">{t('profile.posts')}</span>
            </button>
            <button
              type="button"
              onClick={onShowFollowers}
              className="flex items-center justify-center gap-1.5 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
              style={glassStyle}
              {...glassHandlers}
            >
              <span className="text-sm font-bold text-white tabular-nums">{followersCount}</span>
              <span className="text-xs text-white/90">{t('profile.followers')}</span>
            </button>
            <button
              type="button"
              onClick={onShowFollowing}
              className="flex items-center justify-center gap-1.5 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
              style={glassStyle}
              {...glassHandlers}
            >
              <span className="text-sm font-bold text-white tabular-nums">{followingCount}</span>
              <span className="text-xs text-white/90">{t('profile.following')}</span>
            </button>
          </div>

          <div className="mt-4 flex flex-col items-center">
            <Link href={`/profile/${user.username}`} className="text-sm text-primary-400 hover:text-primary-300 hover:underline">
              {t('profile.viewPublicProfile')}
            </Link>
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Modal для обрезки */}
      {showCropModal && preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-[var(--card-bg)] rounded-2xl p-6 max-w-md w-full border border-[var(--border-color)]">
            <h3 className="text-lg font-semibold text-[var(--foreground)] mb-2">
              Adjust Photo Position
            </h3>
            <p className="text-sm text-[var(--text-secondary)] mb-6">
              Drag to move and scroll to zoom. The circular area will be your profile photo.
            </p>
            
            <div 
              ref={previewRef}
              className="relative w-64 h-64 mx-auto mb-6"
              style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
            >
              {/* Круглая маска для обрезки */}
              <div
                className="relative w-64 h-64 rounded-full overflow-hidden border-4 border-[var(--border-color)] bg-[var(--background)]"
              >
                <div
                  className="absolute select-none pointer-events-none"
                  style={{
                    width: `${256 * imageScale}px`,
                    height: `${256 * imageScale}px`,
                    left: '50%',
                    top: '50%',
                    marginLeft: `${-128 * imageScale}px`,
                    marginTop: `${-128 * imageScale}px`,
                    transform: `translate(${imagePosition.x}px, ${imagePosition.y}px)`,
                    transition: isDragging ? 'none' : 'transform 0.1s ease-out',
                  }}
                >
                  <img
                    src={preview}
                    alt="Preview"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                    }}
                  />
                </div>
              </div>
              <div
                className="absolute inset-0"
                onMouseDown={handleMouseDown}
                style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
              />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowCropModal(false);
                  setPreview(null);
                  setSelectedFile(null);
                  setImagePosition({ x: 0, y: 0 });
                  setImageScale(1);
                  if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                  }
                }}
                disabled={uploading}
                className="flex-1 px-4 py-2.5 text-sm font-medium text-[var(--foreground)] bg-[var(--background)] border border-[var(--border-color)] rounded-lg hover:bg-[var(--card-bg)] transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleCropConfirm}
                disabled={uploading}
                className="flex-1 px-4 py-2.5 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {uploading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    {t('profile.uploading')}
                  </>
                ) : (
                  <>
                    <CheckIcon className="w-4 h-4" />
                    Confirm
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      <ReferralDialog
        isOpen={isReferralDialogOpen}
        onClose={() => setIsReferralDialogOpen(false)}
        referralCode={user?.referralCode}
      />
    </>
  )
}
