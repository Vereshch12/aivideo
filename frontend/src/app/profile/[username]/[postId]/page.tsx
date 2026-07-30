'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Post, PostMedia } from '@/entities/post';
import { usersService } from '@/entities/user';
import { ProfileFeedViewer } from '@/features/posts';
import { Sidebar } from '@/features/navigation/ui/Navbar';
import { useTranslation } from '@/shared/hooks/useTranslation';

export default function PostPage() {
  const params = useParams();
  const router = useRouter();
  const { t } = useTranslation();
  const username = params.username as string;
  const postId = params.postId as string;
  
  const [posts, setPosts] = useState<Post[]>([]);
  const [initialIndex, setInitialIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadPosts = async () => {
      try {
        setIsLoading(true);
        // Загружаем медиа посты пользователя для листания подряд
        const response = await usersService.getProfilePosts(username, 8, undefined, 'media');
        
        if (response.success && response.posts) {
          // Фильтруем посты с валидным медиа
          const validPosts = response.posts.filter(post => {
            const hasValidMedia = post.media && post.media.length > 0 && 
              post.media.some((m: PostMedia) => !!m.url && m.url && m.url.trim().length > 0);
            return hasValidMedia;
          });
          
          if (validPosts.length === 0) {
            setError(t('profile.noPostsWithMedia'));
            setIsLoading(false);
            return;
          }
          
          // Находим индекс нужного поста
          const targetIndex = validPosts.findIndex(p => String(p.id) === postId);
          
          if (targetIndex === -1) {
            // Если пост не найден, но есть другие посты - показываем первый
            setPosts(validPosts);
            setInitialIndex(0);
          } else {
            setPosts(validPosts);
            setInitialIndex(targetIndex);
          }
        } else {
          setError(t('profile.failedToLoadPosts'));
        }
      } catch (err) {
        console.error('Error loading posts:', err);
        setError(t('profile.failedToLoadPosts'));
      } finally {
        setIsLoading(false);
      }
    };

    if (username && postId) {
      loadPosts();
    }
  }, [username, postId, router]);

  const handleClose = () => {
    // Переходим на feed вместо профиля
    router.replace('/feed');
  };

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-50 bg-black flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
      </div>
    );
  }

  if (error || posts.length === 0) {
    return (
      <div className="fixed inset-0 z-50 bg-black flex items-center justify-center">
        <div className="text-center p-6">
          <p className="text-white text-lg mb-4">{error || t('feed.noPosts')}</p>
          <button
            onClick={handleClose}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
          >
            {t('profile.goToProfile')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black">
      {/* Sidebar - только на десктопе */}
      <Sidebar />
      
      {/* Кнопка Back - только на мобильных устройствах, на десктопе скрыта (там есть крестик в ProfileFeedViewer) */}
      <div className="absolute top-4 left-4 z-50 md:hidden">
        <button
          onClick={handleClose}
          className="flex items-center gap-2 px-4 py-2 bg-[var(--card-bg)]/90 backdrop-blur-sm border border-[var(--border-color)] rounded-lg text-[var(--foreground)] hover:bg-[var(--card-bg)] transition-colors"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"></path>
          </svg>
          <span>{t('common.back')}</span>
        </button>
      </div>
      
      <ProfileFeedViewer
        posts={posts}
        initialIndex={initialIndex}
        isOpen={true}
        onClose={handleClose}
        username={username}
      />
    </div>
  );
}
