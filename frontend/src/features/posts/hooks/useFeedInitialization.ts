import { useEffect, useRef } from 'react';
import { useSearchParams, usePathname } from 'next/navigation';
import { usePostStore } from '../model/usePostStore';
import { FeedType } from '../types';

interface UseFeedInitializationOptions {
	authLoading: boolean;
	feedType: FeedType;
	setFeedType: (type: FeedType) => void;
}

export function useFeedInitialization({
	authLoading,
	feedType,
	setFeedType,
}: UseFeedInitializationOptions) {
	const searchParams = useSearchParams();
	const pathname = usePathname();
	const hasInitializedRef = useRef(false);
	const { loadFeed, loadPostById } = usePostStore();

	useEffect(() => {
		const hasPostIdInPath = pathname && pathname.match(/^\/feed\/(\d+)$/);
		const postIdFromQuery = searchParams.get('postId');
		
		if (pathname === '/feed' && !hasPostIdInPath && !postIdFromQuery && hasInitializedRef.current) {
			hasInitializedRef.current = false;
			loadFeed(true);
		}
	}, [pathname, searchParams, loadFeed]);

	useEffect(() => {
		if (feedType !== 'media') {
			setFeedType('media');
		}
	}, [feedType, setFeedType]);

	useEffect(() => {
		if (hasInitializedRef.current || authLoading) return;

		const path = typeof window !== 'undefined' ? window.location.pathname : '';
		const postIdMatch = path.match(/^\/feed\/(\d+)$/);
		
		if (postIdMatch) {
			hasInitializedRef.current = true;
			return;
		}

		const postIdFromQuery = searchParams.get('postId');
		
		if (postIdFromQuery) {
			hasInitializedRef.current = true;
			loadPostById(postIdFromQuery).catch((error) => {
				console.error('Error loading post by ID:', error);
				loadFeed(true);
			});
			setTimeout(() => {
				const newUrl = new URL(window.location.href);
				newUrl.searchParams.delete('postId');
				newUrl.searchParams.delete('type');
				window.history.replaceState({}, '', newUrl.pathname + newUrl.search);
			}, 100);
			return;
		}

		hasInitializedRef.current = true;
		loadFeed(true).then(() => {
			const firstPost = usePostStore.getState().posts[0];
			if (firstPost && typeof window !== 'undefined') {
				window.history.replaceState(
					{ ...window.history.state, as: `/feed/${firstPost.id}`, url: `/feed/${firstPost.id}` },
					'',
					`/feed/${firstPost.id}`
				);
			}
		});
	}, [authLoading, loadFeed, loadPostById, searchParams, pathname]);

	return { hasInitializedRef };
}
