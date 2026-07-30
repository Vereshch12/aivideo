import React from 'react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { Avatar } from '@/shared/ui/avatar';
import { Post } from '@/entities/post';

interface PostCardHeaderProps {
	post: Post;
	isCommentsOpen: boolean;
}

export function PostCardHeader({ post, isCommentsOpen }: PostCardHeaderProps) {
	if (post.user?.username) {
		return (
			<Link
				href={`/profile/${post.user.username}`}
				className="flex items-center mb-2 xl:mb-3 hover:opacity-80 transition-opacity"
			>
				<Avatar
					avatarUrl={post.user.avatarUrl}
					username={post.user.username}
					size="md"
					className="mr-3"
				/>
				<div>
					<p className={`font-bold ${isCommentsOpen ? 'text-[var(--text-on-primary)]' : 'text-[var(--text-on-primary)] xl:text-[var(--foreground)] xl:text-base'}`}>
						{post.user.username}
					</p>
				</div>
			</Link>
		);
	}

	return (
		<div className="flex items-center mb-2 xl:mb-3">
			<Avatar
				avatarUrl={post.user?.avatarUrl}
				username={post.user?.username || 'anonymous_creator'}
				size="md"
				className="mr-3"
			/>
			<div>
				<p className={`font-bold ${isCommentsOpen ? 'text-[var(--foreground)]' : 'text-[var(--foreground)] xl:text-base'}`}>
					{post.user?.username || 'anonymous_creator'}
				</p>
			</div>
		</div>
	);
}
