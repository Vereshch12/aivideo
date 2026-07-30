import React, { useState } from 'react';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { formatDistanceToNow } from 'date-fns';

interface PostCardDescriptionProps {
	caption?: string;
	description?: string | null;
	isCommentsOpen: boolean;
	createdAt?: string | Date | null;
	className?: string;
}

export function PostCardDescription({
	caption,
	description,
	isCommentsOpen,
	createdAt,
	className = '',
}: PostCardDescriptionProps) {
	const { t } = useTranslation();
	const [isExpanded, setIsExpanded] = useState(false);

	return (
		<>
			{caption && (
				<h3 className={`text-[var(--text-on-primary)] font-bold text-lg mb-1 xl:mb-2 line-clamp-2 ${isCommentsOpen ? 'xl:text-[var(--text-on-primary)]' : 'xl:text-[var(--foreground)] xl:line-clamp-none xl:whitespace-normal xl:break-words'} ${className}`}>
					{caption}
				</h3>
			)}

			{description && (
				<div className="mb-2">
					{!isExpanded ? (
						<>
							<p
								onClick={() => setIsExpanded(true)}
								className={`text-gray-300 line-clamp-1 cursor-pointer hover:text-white transition-colors text-sm ${isCommentsOpen ? '' : 'xl:text-[var(--foreground)] xl:line-clamp-none xl:whitespace-normal xl:break-words xl:hover:opacity-80'}`}
							>
								{description}
							</p>
							{description.length > 100 && (
								<button
									onClick={() => setIsExpanded(true)}
									className="text-primary-500 text-xs hover:underline mt-1 xl:block hidden"
								>
									{t('posts.showMore')}
								</button>
							)}
						</>
					) : (
						<>
							<p className={`text-gray-300 whitespace-pre-wrap break-words text-sm ${isCommentsOpen ? '' : 'xl:text-[var(--foreground)]'}`}>
								{description}
							</p>
							<button
								onClick={() => setIsExpanded(false)}
								className="text-primary-500 text-xs hover:underline mt-1 md:block hidden"
							>
								{t('posts.showLess')}
							</button>
						</>
					)}
				</div>
			)}

			{createdAt && (
				<div className={`flex items-center text-gray-300 text-xs ${isCommentsOpen ? '' : 'xl:text-[var(--foreground)] xl:opacity-70'}`}>
					<span>{formatDistanceToNow(new Date(createdAt || new Date()), { addSuffix: true })}</span>
				</div>
			)}
		</>
	);
}
