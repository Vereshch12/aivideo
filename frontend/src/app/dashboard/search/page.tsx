'use client';

import { useState, useEffect } from 'react';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { AuthGuard } from '../components/AuthGuard';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { SearchChart } from '../components/Charts';
import { useTranslation } from '@/shared/hooks/useTranslation';

export default function SearchPage() {
	return (
		<AuthGuard>
			<SearchPageContent />
		</AuthGuard>
	);
}

function SearchPageContent() {
	const { t } = useTranslation();
	const [searchStats, setSearchStats] = useState<any>(null);
	const [period, setPeriod] = useState<'1d' | '7d' | '30d' | 'all'>('7d');
	const [loading, setLoading] = useState(true);
	const apiBaseUrl = getApiBaseUrl();

	const credentials = sessionStorage.getItem('analytics_credentials')
		? atob(sessionStorage.getItem('analytics_credentials') || '')
		: 'admin:change_this_password_in_production';

	useEffect(() => {
		loadData();
	}, [period]);

	const loadData = async () => {
		setLoading(true);
		try {
			const response = await fetch(`${apiBaseUrl}/api/analytics/search/stats?period=${period}&limit=20`, {
				headers: { Authorization: `Basic ${btoa(credentials)}` },
			});

			if (response.ok) {
				const data = await response.json();
				setSearchStats(data.data);
			}
		} catch (error) {
			console.error('Failed to load search stats:', error);
		} finally {
			setLoading(false);
		}
	};

	const searchChartData = searchStats?.top_queries?.slice(0, 10).map((query: any) => ({
		name: query.search_query || 'Unknown',
		searches: Number(query.search_count),
		users: Number(query.unique_users),
	})) || [];

	return (
		<div className="max-w-7xl mx-auto space-y-6">
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold text-white">{t('dashboard.search.title')}</h1>
					<p className="text-gray-400 text-sm mt-1">{t('dashboard.search.description')}</p>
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

			{loading ? (
				<div className="flex items-center justify-center py-12">
					<div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent"></div>
				</div>
			) : (
				<div className="space-y-6">
					{searchStats && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<div className="flex items-center gap-2 mb-4">
								<MagnifyingGlassIcon className="w-5 h-5 text-blue-400" />
								<h2 className="text-lg font-semibold text-white">{t('dashboard.search.statistics')}</h2>
							</div>
							<div className="mb-4">
								<div className="text-3xl font-bold text-blue-400">{searchStats.total_searches.toLocaleString()}</div>
								<div className="text-gray-400 text-sm mt-1">{t('dashboard.search.totalSearches')}</div>
							</div>
							{searchChartData.length > 0 && <SearchChart data={searchChartData} />}
						</div>
					)}

					{/* Top Queries List */}
					{searchStats?.top_queries?.length > 0 && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.search.topQueries')}</h2>
							<div className="space-y-2">
								{searchStats.top_queries.slice(0, 20).map((query: any, idx: number) => (
									<div key={idx} className="flex items-center justify-between p-2 bg-gray-800 rounded text-sm">
										<div className="flex items-center gap-3">
											<span className="text-gray-500 w-6">#{idx + 1}</span>
											<span className="text-white">{query.search_query}</span>
										</div>
										<div className="text-gray-400">{query.search_count} {t('dashboard.search.searches')}</div>
									</div>
								))}
							</div>
						</div>
					)}
				</div>
			)}
		</div>
	);
}

