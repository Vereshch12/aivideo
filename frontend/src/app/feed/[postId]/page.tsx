'use client';

import { useEffect, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { usePostStore } from '@/features/posts';
import { useAuthStore } from '@/features/auth';
import FeedPage from '../page';

export default function FeedPostPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const postId = params.postId as string;
  const { isAuthenticated, loading: authLoading } = useAuthStore();
  const { loadPostById, loadFeed, posts, isSearchResults } = usePostStore();
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    if (authLoading || hasLoadedRef.current) return;

    // Фиды теперь доступны без авторизации

    // Если мы переходим из поиска и посты уже установлены, не перезагружаем
    if (isSearchResults && posts.length > 0) {
      const postExists = posts.some(p => String(p.id) === postId);
      if (postExists) {
        hasLoadedRef.current = true;
        return; // Не перезагружаем, если пост уже есть в списке из поиска
      }
    }

    // Check if SearchFeedViewer is open - if so, don't reload feed
    if (typeof window !== 'undefined') {
      const searchFeedViewer = document.querySelector('[data-search-feed-viewer]');
      if (searchFeedViewer && searchFeedViewer.getAttribute('data-is-open') === 'true') {
        hasLoadedRef.current = true;
        return; // SearchFeedViewer is handling the feed, don't interfere
      }
      
      // Also check if we're restoring feed after closing search
      // If isSearchResults is false but posts exist, check if current post is in the list
      // This prevents reload when closing search and restoring previous feed state
      if (!isSearchResults && posts.length > 0) {
        const postExists = posts.some(p => String(p.id) === postId);
        if (postExists) {
          // Post exists in current feed, no need to reload - just ensure index is correct
          const postIndex = posts.findIndex(p => String(p.id) === postId);
          if (postIndex >= 0 && postIndex !== usePostStore.getState().currentPostIndex) {
            usePostStore.getState().setCurrentPost(postIndex);
          }
          hasLoadedRef.current = true;
          return;
        }
      }
    }

    if (postId) {
      hasLoadedRef.current = true;
      
      // Проверяем, является ли это обновлением страницы (F5)
      // Используем sessionStorage для надежного определения
      let isPageRefresh = false;
      if (typeof window !== 'undefined') {
        const currentUrl = window.location.href;
        const currentPath = window.location.pathname;
        const previousUrl = sessionStorage.getItem('lastFeedUrl');
        const previousPath = sessionStorage.getItem('lastFeedPath');
        
        // Проверяем performance API
        try {
          const navEntry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
          const isReload = navEntry?.type === 'reload' || 
                          (performance.navigation && (performance.navigation as any).type === 1);
          
          // Это обновление если:
          // 1. Performance API говорит что это reload
          // 2. ИЛИ предыдущий путь совпадает с текущим (переходим на тот же пост)
          isPageRefresh = isReload || (previousPath === currentPath);
        } catch (e) {
          // Fallback: если предыдущий путь совпадает - это обновление
          isPageRefresh = previousPath === currentPath;
        }
        
        // Сохраняем текущий URL и путь для следующей проверки
        sessionStorage.setItem('lastFeedUrl', currentUrl);
        sessionStorage.setItem('lastFeedPath', currentPath);
      }
      
      // Проверяем, есть ли флаг fromProfile и userId в query параметрах
      const fromProfile = searchParams.get('fromProfile') === 'true';
      const userId = searchParams.get('userId') || undefined;
      
       // Если это обновление страницы (F5) или pull-to-refresh - ВСЕГДА загружаем новый фид
       // и переходим на первый пост (самый актуальный)
       if (isPageRefresh) {
         // Сбрасываем флаг навигации по ссылке при обновлении
         usePostStore.getState().setIsNavigatedViaLink(false);
         
         // Если fromProfile, загружаем посты пользователя заново
         if (fromProfile && userId) {
           loadPostById(postId, fromProfile, userId).catch((error) => {
             console.error('Error loading post by ID:', error);
             router.replace('/feed');
           });
         } else {
           // Обычный фид - ВСЕГДА загружаем новый фид при обновлении и переходим на первый пост
           loadFeed(true).then(() => {
             const posts = usePostStore.getState().posts;
             
             // ВСЕГДА переходим на первый пост (самый актуальный) при обновлении
             if (posts.length > 0) {
               const firstPost = posts[0];
               usePostStore.getState().setCurrentPost(0);
               // Обновляем URL на первый пост БЕЗ перезагрузки страницы
               // Используем replaceState чтобы избежать повторной инициализации
               if (typeof window !== 'undefined') {
                 window.history.replaceState(
                   { ...window.history.state, as: `/feed/${firstPost.id}`, url: `/feed/${firstPost.id}` },
                   '',
                   `/feed/${firstPost.id}`
                 );
               }
             } else {
               // Если фид пустой, загружаем пост отдельно
               loadPostById(postId, false, undefined).catch((error) => {
                 console.error('Error loading post by ID:', error);
                 router.replace('/feed');
               });
             }
           }).catch(() => {
             // Если фид не загрузился, загружаем пост отдельно
             loadPostById(postId, false, undefined).catch((error) => {
               console.error('Error loading post by ID:', error);
               router.replace('/feed');
             });
           });
         }
       } else {
         // Если это переход с другой страницы - проверяем медиа и открываем конкретный пост
         // СНАЧАЛА проверяем наличие медиа перед загрузкой
         // Устанавливаем флаг, что переход был по ссылке (не обновление)
         usePostStore.getState().setIsNavigatedViaLink(true);
         
         (async () => {
           const { postService } = await import('@/entities/post');
           try {
             const response = await postService.getPostById(postId);
             if (response.success && response.post) {
               const postType = response.post.postType || 'media';
               // Проверяем наличие медиа для media типа
               // Строгая проверка: медиа должно существовать, иметь url и url не должен быть пустым
               const hasValidMedia = postType !== 'media' || (response.post.media && response.post.media.length > 0 && 
                 response.post.media.some((m: any) => !!m && !!m.url && typeof m.url === 'string' && m.url.trim().length > 0));
               
               // Если пост без медиа - загружаем как отдельный пост (isSinglePost: true)
               // loadPostById сам установит isSinglePost: true для постов без медиа
               loadPostById(postId, fromProfile, userId);
             } else {
               // Если не удалось загрузить пост, загружаем фид
               loadFeed(true).then(() => {
                 const firstPost = usePostStore.getState().posts[0];
                 if (firstPost) {
                   router.replace(`/feed/${firstPost.id}`);
                 } else {
                   router.replace('/feed');
                 }
               }).catch(() => {
                 router.replace('/feed');
               });
             }
           } catch (error) {
             console.error('Error checking post:', error);
             // Если ошибка при проверке, загружаем фид
             loadFeed(true).then(() => {
               const firstPost = usePostStore.getState().posts[0];
               if (firstPost) {
                 router.replace(`/feed/${firstPost.id}`);
               } else {
                 router.replace('/feed');
               }
             }).catch(() => {
               router.replace('/feed');
             });
           }
         })();
       }
    }
  }, [postId, isAuthenticated, authLoading, loadPostById, loadFeed, router, searchParams]);

  // Используем тот же компонент FeedPage для отображения
  return <FeedPage />;
}

