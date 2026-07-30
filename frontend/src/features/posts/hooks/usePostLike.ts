import { useState, useEffect } from 'react';
import { postService } from '@/entities/post';
import toast from 'react-hot-toast';
import { useAnalytics } from '@/shared/analytics';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface UsePostLikeOptions {
	postId: string;
	initialIsLiked: boolean;
	initialLikeCount: number;
	onLikeChange?: (postId: string) => void;
	enableAnalytics?: boolean;
	enableToast?: boolean;
}

export function usePostLike({
	postId,
	initialIsLiked,
	initialLikeCount,
	onLikeChange,
	enableAnalytics = false,
	enableToast = true,
}: UsePostLikeOptions) {
	const [isLiked, setIsLiked] = useState(initialIsLiked);
	const [likeCount, setLikeCount] = useState(initialLikeCount);
	const [isLikeUpdating, setIsLikeUpdating] = useState(false);
	const { trackClick, trackCustom } = useAnalytics();
	const { t } = useTranslation();

	useEffect(() => {
		setIsLiked(initialIsLiked);
		setLikeCount(initialLikeCount);
	}, [initialIsLiked, initialLikeCount]);

	const handleLike = async () => {
		if (isLikeUpdating) {
			return;
		}

		if (enableAnalytics) {
			trackClick(`like_button_${postId}`, isLiked ? 'Unlike' : 'Like', 'button', {
				post_id: postId,
				was_liked: isLiked,
			});
		}

		setIsLikeUpdating(true);
		try {
			const response = isLiked
				? await postService.unlikePost(postId)
				: await postService.likePost(postId);

			if (!response.success) {
				throw new Error(response.error || 'Failed to toggle like');
			}

			setIsLiked(response.liked);
			setLikeCount(response.likesCount);

			if (enableAnalytics) {
				trackCustom('post_like', 'engagement', {
					post_id: postId,
					action: response.liked ? 'like' : 'unlike',
					likes_count: response.likesCount,
				});
			}

			if (enableToast) {
				toast.success(response.liked ? t('posts.liked') : t('posts.likeRemoved'), {
					position: 'top-right',
					duration: 1500,
				});
			}

			onLikeChange?.(postId);
		} catch (error) {
			console.error('Error toggling like:', error);
			
			if (enableToast) {
				toast.error(t('posts.failedToUpdateLike'), {
					position: 'top-right',
					duration: 2000,
				});
			} else {
				toast.error('Failed to like post');
			}
		} finally {
			setIsLikeUpdating(false);
		}
	};

	return {
		isLiked,
		likeCount,
		isLikeUpdating,
		handleLike,
	};
}
