import { useState } from 'react';
import { postService } from '@/entities/post';
import toast from 'react-hot-toast';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface UsePostDeleteOptions {
	postId: string;
	onDelete?: (postId: string) => void;
}

export function usePostDelete({ postId, onDelete }: UsePostDeleteOptions) {
	const [showDeleteDialog, setShowDeleteDialog] = useState(false);
	const [isDeleting, setIsDeleting] = useState(false);
	const { t } = useTranslation();

	const handleDeleteClick = () => {
		setShowDeleteDialog(true);
	};

	const handleConfirmDelete = async () => {
		setIsDeleting(true);
		try {
			const result = await postService.deletePost(postId);
			if (result.success) {
				toast.success(t('posts.postDeleted'));
				onDelete?.(postId);
			} else {
				toast.error(result.error || t('posts.failedToDelete'));
			}
		} catch (error: any) {
			console.error('Error deleting post:', error);
			toast.error(t('posts.failedToDelete'));
		} finally {
			setIsDeleting(false);
			setShowDeleteDialog(false);
		}
	};

	const handleCancelDelete = () => {
		setShowDeleteDialog(false);
	};

	return {
		showDeleteDialog,
		isDeleting,
		handleDeleteClick,
		handleConfirmDelete,
		handleCancelDelete,
	};
}
