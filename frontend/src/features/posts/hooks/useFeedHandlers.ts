import { useRouter } from 'next/navigation';
import { usePostStore } from '../model/usePostStore';
import { useAuthStore } from '@/features/auth';
import { postService } from '@/entities/post';

interface UseFeedHandlersOptions {
	posts: any[];
}

export function useFeedHandlers({ posts }: UseFeedHandlersOptions) {
	const router = useRouter();
	const { isAuthenticated } = useAuthStore();
	const { updatePost, removePost } = usePostStore();

	const handleLike = async (postId: string) => {
		if (!isAuthenticated) {
			router.push('/login');
			return;
		}

		const post = posts.find(p => p.id === postId);
		if (!post) return;

		const wasLiked = post.isLiked;
		if (wasLiked) {
			await postService.unlikePost(postId);
		} else {
			await postService.likePost(postId);
		}
		updatePost(postId, {
			isLiked: !wasLiked,
			likesCount: (post.likesCount || 0) + (wasLiked ? -1 : 1),
		});
	};

	const handleDelete = (postId: string) => {
		removePost(postId);
	};

	return {
		handleLike,
		handleDelete,
	};
}
