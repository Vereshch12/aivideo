import { useRouter } from 'next/navigation';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { FeedType } from '../types';

interface FeedEmptyStateProps {
	feedType: FeedType;
	fromProfileUsername?: string | null;
	onBackToProfile?: () => void;
}

export function FeedEmptyState({ feedType, fromProfileUsername, onBackToProfile }: FeedEmptyStateProps) {
	const { t } = useTranslation();
	const router = useRouter();

	const handleBackToProfile = () => {
		if (onBackToProfile && fromProfileUsername) {
			onBackToProfile();
		} else if (fromProfileUsername) {
			router.push(`/profile/${fromProfileUsername}`);
		}
	};

	return (
		<div className="relative bg-[var(--background)] min-h-screen">
			{fromProfileUsername && (
				<button
					onClick={handleBackToProfile}
					className={`fixed right-4 z-50 md:right-6 flex items-center justify-center w-10 h-10 md:w-12 md:h-12 rounded-full bg-[var(--card-bg)]/90 backdrop-blur-sm border border-[var(--border-color)]/50 shadow-lg hover:bg-[var(--card-bg)] transition-all duration-200 hover:scale-105 active:scale-95 top-14 md:top-16`}
					aria-label="Вернуться к профилю"
				>
					<svg
						className="w-5 h-5 md:w-6 md:h-6 text-[var(--foreground)]"
						fill="none"
						stroke="currentColor"
						viewBox="0 0 24 24"
					>
						<path
							strokeLinecap="round"
							strokeLinejoin="round"
							strokeWidth={2}
							d="M15 19l-7-7 7-7"
						/>
					</svg>
				</button>
			)}
			<div className="h-12 md:h-0"></div>
			<div className="flex items-center justify-center min-h-[calc(100vh-12rem)] md:min-h-[calc(100vh-3rem)]">
				<div className="text-center p-6">
					<p className="text-[var(--text-secondary)] text-lg mb-2">
						{feedType === 'media' ? t('feed.noVideos') : feedType === 'prompts' ? t('feed.noPrompts') : t('feed.noScenarios')}
					</p>
					<p className="text-[var(--text-secondary)] text-sm">
						{t('feed.switchType')}
					</p>
				</div>
			</div>
		</div>
	);
}
