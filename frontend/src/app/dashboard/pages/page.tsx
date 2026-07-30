'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { AuthGuard } from '../components/AuthGuard';
import { PageStatsList } from '../components/PageStatsList';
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

export default function PagesPage() {
	return (
		<AuthGuard>
			<PagesPageContent />
		</AuthGuard>
	);
}

function PagesPageContent() {
	const { t } = useTranslation();
	const router = useRouter();
	const [pageStats, setPageStats] = useState<PageStats[]>([]);
	const [period, setPeriod] = useState<'1d' | '7d' | '30d' | 'all'>('7d');
	const [dataLoading, setDataLoading] = useState(false);
	const apiBaseUrl = getApiBaseUrl();

	const loadData = async () => {
		setDataLoading(true);
		try {
			const credentials = sessionStorage.getItem('analytics_credentials');
			if (!credentials) {
				router.push('/dashboard');
				return;
			}

			const response = await fetch(`${apiBaseUrl}/api/analytics/pages/stats?period=${period}`, {
				headers: { Authorization: `Basic ${credentials}` },
			});

			if (response.ok) {
				const data = await response.json();
				setPageStats(data.data?.pages || []);
			} else if (response.status === 401) {
				sessionStorage.removeItem('analytics_session');
				sessionStorage.removeItem('analytics_credentials');
				router.push('/dashboard');
			}
		} catch (error) {
			console.error('Failed to load page stats:', error);
		} finally {
			setDataLoading(false);
		}
	};

	useEffect(() => {
		loadData();
	}, [period]);

	const handleViewPageDetails = (pagePath: string) => {
		router.push(`/dashboard/pages/${encodeURIComponent(pagePath)}`);
	};

	return (
		<div className="max-w-7xl mx-auto space-y-6">
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold text-white">{t('dashboard.pages.title')}</h1>
					<p className="text-gray-400 text-sm mt-1">{t('dashboard.pages.description')}</p>
				</div>
				<div className="flex gap-2">
					{(['1d', '7d', '30d', 'all'] as const).map((p) => (
						<button
							key={p}
							onClick={() => setPeriod(p)}
							className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
								period === p ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
							}`}
						>
							{p === '1d' ? t('dashboard.today') : p === '7d' ? '7d' : p === '30d' ? '30d' : t('dashboard.all')}
						</button>
					))}
				</div>
			</div>

			{dataLoading ? (
				<div className="flex items-center justify-center py-12">
					<div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent"></div>
				</div>
			) : (
				<PageStatsList pages={pageStats} onViewPageDetails={handleViewPageDetails} />
			)}
		</div>
	);
}
