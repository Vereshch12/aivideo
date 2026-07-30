import { useRouter } from 'next/navigation';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface FeedErrorStateProps {
	error: string;
}

export function FeedErrorState({ error }: FeedErrorStateProps) {
	const { t } = useTranslation();
	const router = useRouter();

	return (
		<div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
			<div className="text-center p-6 bg-[var(--card-bg)] rounded-xl max-w-md mx-4">
				<div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mx-auto mb-4">
					<svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
					</svg>
				</div>
				<h2 className="text-xl font-bold text-[var(--foreground)] mb-2">{t('feed.errorLoading')}</h2>
				<p className="text-[var(--foreground)] mb-4">{error}</p>
				<button
					onClick={() => router.push('/feed')}
					className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
				>
					Go to Feed
				</button>
			</div>
		</div>
	);
}
