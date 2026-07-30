import { useTranslation } from '@/shared/hooks/useTranslation';

interface FeedLoadingStateProps {
	message?: string;
}

export function FeedLoadingState({ message }: FeedLoadingStateProps) {
	const { t } = useTranslation();

	return (
		<div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
			<div className="text-center">
				<div className="inline-block p-4 mb-4">
					<div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
				</div>
				<p className="text-white text-lg">{message || t('feed.loading')}</p>
			</div>
		</div>
	);
}
