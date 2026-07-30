import { useAnalytics } from '@/shared/analytics';
import { useTranslation } from '@/shared/hooks/useTranslation';
import toast from 'react-hot-toast';

interface UsePostShareOptions {
	postId: string;
	enableAnalytics?: boolean;
}

export function usePostShare({ postId, enableAnalytics = false }: UsePostShareOptions) {
	const { trackClick, trackCustom } = useAnalytics();
	const { t } = useTranslation();

	const handleShare = async () => {
		if (!postId) {
			toast.error(enableAnalytics ? t('posts.cannotShare') : 'Cannot share: post ID not found');
			return;
		}

		if (enableAnalytics) {
			trackClick(`share_button_${postId}`, 'Share Post', 'button', {
				post_id: postId,
			});
		}

		const shareUrl = `${window.location.origin}/feed/${postId}`;

		try {
			await navigator.clipboard.writeText(shareUrl);

			if (enableAnalytics) {
				trackCustom('post_share', 'engagement', {
					post_id: postId,
					method: 'clipboard',
				});
			}

			toast.success(enableAnalytics ? t('posts.linkCopied') : '🔗 Link copied to clipboard!', {
				position: 'top-right',
				duration: 1500,
			});
		} catch (error) {
			const textArea = document.createElement('textarea');
			textArea.value = shareUrl;
			document.body.appendChild(textArea);
			textArea.select();
			document.execCommand('copy');
			document.body.removeChild(textArea);

			if (enableAnalytics) {
				trackCustom('post_share', 'engagement', {
					post_id: postId,
					method: 'fallback',
				});
			}

			toast.success(enableAnalytics ? t('posts.linkCopied') : '🔗 Link copied to clipboard!', {
				position: 'top-right',
				duration: 1500,
			});
		}
	};

	return { handleShare };
}
