'use client';

import { PageStatsCard } from './PageStatsCard';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface PageStats {
	page_path: string;
	page_views: string;
	clicks: string;
	time_tracked: string;
	avg_duration_seconds: string;
	max_duration_seconds: string;
	min_duration_seconds: string;
	unique_users: string;
	unique_sessions: string;
	actions: Array<{
		event_type: string;
		event_category: string;
		action_count: string;
		unique_users: string;
	}>;
	top_elements: Array<{
		element_id: string;
		element_text: string;
		element_type: string;
		click_count: string;
		unique_users: string;
	}>;
}

interface PageStatsListProps {
	pages: PageStats[];
	onViewPageDetails?: (pagePath: string) => void;
}

export function PageStatsList({ pages, onViewPageDetails }: PageStatsListProps) {
	const { t } = useTranslation();
	if (pages.length === 0) {
		return (
			<div className="bg-gray-900 rounded-lg p-8 border border-gray-800 text-center">
				<p className="text-gray-400">{t('dashboard.pages.noData')}</p>
			</div>
		);
	}

	return (
		<div className="space-y-3">
			{pages.map((page) => (
				<PageStatsCard key={page.page_path} page={page} onViewDetails={onViewPageDetails} />
			))}
		</div>
	);
}
