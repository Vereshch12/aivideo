import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { postService } from '@/entities/post';
import { publishPost } from '../lib/publishUtils';
import { useGenerationState } from './useGenerationState';
import { useAnalytics } from '@/shared/analytics';

interface UsePublishPostOptions {
	state: ReturnType<typeof useGenerationState>;
	generationIdRef: React.MutableRefObject<string | null>;
}

export function usePublishPost({ state, generationIdRef }: UsePublishPostOptions) {
	const router = useRouter();
	const [showPublishDialog, setShowPublishDialog] = useState(false);
	const { trackPublish, trackClick } = useAnalytics();

	const handlePublish = useCallback(() => {
		if (state.postId) {
			toast.success('✅ Your post has been published!', {
				duration: 2000,
			});
			return;
		}

		if (state.isGenerating || state.isPublishing) {
			return;
		}

		const mediaToUse = state.savedMedia.length > 0 
			? state.savedMedia 
			: (state.images.length > 0 ? state.images.map((url, idx) => ({
					mediaType: 'video' as const,
					mediaUrl: url,
					thumbnailUrl: url,
					orderIndex: idx,
				})) : []);

		if (mediaToUse.length === 0) {
			toast.error('No videos to publish. Please regenerate.');
			return;
		}

		setShowPublishDialog(true);
	}, [state]);

	const handleConfirmPublish = useCallback(async () => {
		setShowPublishDialog(false);
		state.setIsPublishing(true);

		trackClick('publish_button', 'Publish Post', 'button', {
			has_caption: !!state.caption,
			has_description: !!state.description,
			media_count: state.savedMedia.length || state.images.length,
		});

		try {
			const originalScenario = state.storyboard.length > 0 
				? state.storyboard.map(frame => ({
						scene: frame.scene,
						description: frame.description,
						duration: frame.duration,
					}))
				: null;
			
			const duplicateCheck = await postService.checkDuplicatePost('media', {
				originalPrompt: state.prompt || null,
				originalScenario: originalScenario,
			});

			if (duplicateCheck.isDuplicate) {
				toast.error(duplicateCheck.error || 'You have already published similar content');
				state.setIsPublishing(false);
				return;
			}
			
			const mediaToUse = state.savedMedia.length > 0 
				? state.savedMedia 
				: (state.images.length > 0 ? state.images.map((url, idx) => ({
						mediaType: 'video' as const,
						mediaUrl: url,
						thumbnailUrl: url,
						orderIndex: idx,
					})) : []);
			
			const postId = await publishPost(
				mediaToUse, 
				state.caption || state.prompt, 
				state.description,
				state.prompt,
				originalScenario
			);
			state.setPostId(postId);
			
			trackPublish(postId.toString(), {
				generation_id: generationIdRef.current,
				media_count: mediaToUse.length,
				has_caption: !!state.caption,
				has_description: !!state.description,
				has_scenario: !!originalScenario,
			});
			
			toast.success('✅ Post published successfully!', {
				duration: 2000,
			});
		} catch (error: any) {
			console.error('Error publishing post:', error);
			
			trackClick('publish_error', 'Publish Failed', 'error', {
				error: error?.response?.data?.error || error?.message || 'Unknown error',
			});
			
			toast.error(error?.response?.data?.error || error?.message || 'Failed to publish post. Please try again.');
		} finally {
			state.setIsPublishing(false);
		}
	}, [state, generationIdRef, trackPublish, trackClick]);

	return {
		showPublishDialog,
		setShowPublishDialog,
		handlePublish,
		handleConfirmPublish,
	};
}
