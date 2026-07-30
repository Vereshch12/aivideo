'use client';

import { useState, useEffect } from 'react';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { AuthGuard } from '../components/AuthGuard';
import { FilmIcon, ShareIcon } from '@heroicons/react/24/outline';
import { GenerationChart } from '../components/Charts';
import { useTranslation } from '@/shared/hooks/useTranslation';

export default function ContentPage() {
	return (
		<AuthGuard>
			<ContentPageContent />
		</AuthGuard>
	);
}

function ContentPageContent() {
	const { t } = useTranslation();
	const [generationStats, setGenerationStats] = useState<any>(null);
	const [publishStats, setPublishStats] = useState<any>(null);
	const [engagementStats, setEngagementStats] = useState<any>(null);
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
			const [genRes, pubRes, engRes] = await Promise.all([
				fetch(`${apiBaseUrl}/api/analytics/generation/stats?period=${period}`, {
					headers: { Authorization: `Basic ${btoa(credentials)}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/publish/stats?period=${period}`, {
					headers: { Authorization: `Basic ${btoa(credentials)}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/engagement/stats?period=${period}`, {
					headers: { Authorization: `Basic ${btoa(credentials)}` },
				}),
			]);

			if (genRes.ok) {
				const data = await genRes.json();
				setGenerationStats(data.data);
			}
			if (pubRes.ok) {
				const data = await pubRes.json();
				setPublishStats(data.data);
			}
			if (engRes.ok) {
				const data = await engRes.json();
				setEngagementStats(data.data);
			}
		} catch (error) {
			console.error('Failed to load content stats:', error);
		} finally {
			setLoading(false);
		}
	};

	return (
		<div className="max-w-7xl mx-auto space-y-6">
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold text-white">{t('dashboard.content.title')}</h1>
					<p className="text-gray-400 text-sm mt-1">{t('dashboard.content.description')}</p>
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
					{/* Generation Stats */}
					{generationStats && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<div className="flex items-center gap-2 mb-4">
								<FilmIcon className="w-5 h-5 text-purple-400" />
								<h2 className="text-lg font-semibold text-white">{t('dashboard.content.generation')}</h2>
							</div>
							<div className="grid grid-cols-3 gap-4 mb-4">
								<div>
									<div className="text-2xl font-bold text-blue-400">{generationStats.total_generations}</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.content.started')}</div>
								</div>
								<div>
									<div className="text-2xl font-bold text-green-400">{generationStats.successful_generations}</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.content.successful')}</div>
								</div>
								<div>
									<div className="text-2xl font-bold text-purple-400">{generationStats.success_rate.toFixed(1)}%</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.content.successRate')}</div>
								</div>
							</div>
							{generationStats.by_type?.length > 0 && <GenerationChart data={generationStats.by_type} />}
						</div>
					)}

					{/* Publishing Stats */}
					{publishStats && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<div className="flex items-center gap-2 mb-4">
								<ShareIcon className="w-5 h-5 text-green-400" />
								<h2 className="text-lg font-semibold text-white">{t('dashboard.content.publishing')}</h2>
							</div>
							<div className="grid grid-cols-3 gap-4">
								<div>
									<div className="text-2xl font-bold text-green-400">{publishStats.total_publishes}</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.content.total')}</div>
								</div>
								<div>
									<div className="text-2xl font-bold text-blue-400">{publishStats.unique_publishers}</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.content.publishers')}</div>
								</div>
								<div>
									<div className="text-2xl font-bold text-purple-400">{publishStats.unique_posts}</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.content.posts')}</div>
								</div>
							</div>
						</div>
					)}

					{/* Engagement Stats */}
					{engagementStats && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.content.engagement')}</h2>
							<div className="grid grid-cols-3 gap-4">
								<div>
									<div className="text-2xl font-bold text-blue-400">{engagementStats.views.toLocaleString()}</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.content.views')}</div>
								</div>
								<div>
									<div className="text-2xl font-bold text-red-400">{engagementStats.likes.toLocaleString()}</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.content.likes')}</div>
								</div>
								<div>
									<div className="text-2xl font-bold text-purple-400">{engagementStats.comments.toLocaleString()}</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.content.comments')}</div>
								</div>
							</div>
						</div>
					)}
				</div>
			)}
		</div>
	);
}

