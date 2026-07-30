import { useState, useEffect } from 'react';

interface UsePostCommentsOptions {
	postId: string;
	initialCommentCount: number;
	externalIsCommentsOpen?: boolean;
	onCommentsToggle?: (isOpen: boolean) => void;
}

export function usePostComments({
	postId,
	initialCommentCount,
	externalIsCommentsOpen,
	onCommentsToggle,
}: UsePostCommentsOptions) {
	const [isCommentsOpen, setIsCommentsOpen] = useState(false);
	const [commentCount, setCommentCount] = useState(initialCommentCount);

	useEffect(() => {
		setCommentCount(initialCommentCount);
	}, [postId, initialCommentCount]);

	const actualIsCommentsOpen = externalIsCommentsOpen !== undefined ? externalIsCommentsOpen : isCommentsOpen;

	const handleCommentsToggle = () => {
		const newState = !actualIsCommentsOpen;
		if (onCommentsToggle) {
			onCommentsToggle(newState);
		} else {
			setIsCommentsOpen(newState);
		}
	};

	const updateCommentCount = (count: number) => {
		setCommentCount(count);
	};

	return {
		isCommentsOpen: actualIsCommentsOpen,
		commentCount,
		handleCommentsToggle,
		updateCommentCount,
	};
}
