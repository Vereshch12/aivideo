'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useTranslation } from '@/shared/hooks/useTranslation';

export default function PageDetailsPage() {
	const { t } = useTranslation();
	const router = useRouter();
	const params = useParams();
	const pagePath = params.pagePath as string;
	const decodedPath = decodeURIComponent(pagePath);

	const [stats, setStats] = useState<any>(null);
	const [timeline, setTimeline] = useState<any[]>([]);
	const [actions, setActions] = useState<any[]>([]);
	const [period, setPeriod] = useState<'1d' | '7d' | '30d' | 'all'>('7d');
	const [loading, setLoading] = useState(true);
	const apiBaseUrl = getApiBaseUrl();


	useEffect(() => {
		loadData();
	}, [period, pagePath]);

	const loadData = async () => {
		setLoading(true);
		try {
			const storedCredentials = sessionStorage.getItem('analytics_credentials');
			if (!storedCredentials) {
				router.push('/dashboard');
				return;
			}

			const response = await fetch(`${apiBaseUrl}/api/analytics/pages/${encodeURIComponent(decodedPath)}?period=${period}`, {
				headers: { Authorization: `Basic ${storedCredentials}` },
			});

			if (response.ok) {
				const data = await response.json();
				if (data.success && data.data) {
					setStats(data.data.stats || {});
					setTimeline(data.data.timeline || []);
					setActions(data.data.actions || []);
				} else {
					setStats({});
					setTimeline([]);
					setActions([]);
				}
			} else if (response.status === 401) {
				sessionStorage.removeItem('analytics_session');
				sessionStorage.removeItem('analytics_credentials');
				router.push('/dashboard');
			}
		} catch (error) {
			console.error('Failed to load page details:', error);
		} finally {
			setLoading(false);
		}
	};

	const timelineData = timeline.map((point) => ({
		date: new Date(point.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
		views: Number(point.views || 0),
		clicks: Number(point.clicks || 0),
		avgDuration: Number(point.avg_duration || 0),
		users: Number(point.unique_users || 0),
	}));

	const actionsData = actions.slice(0, 20).map((action) => ({
		name: action.element_text || action.element_id || action.event_type,
		count: Number(action.count || 0),
		users: Number(action.unique_users || 0),
	}));

	const formatDuration = (seconds: number) => {
		if (!seconds || seconds === 0) return '0s';
		if (seconds < 60) return `${Math.round(seconds)}s`;
		if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
		return `${Math.round(seconds / 3600)}h`;
	};

	return (
		<div className="max-w-7xl mx-auto space-y-6">
			<button
				onClick={() => router.push('/dashboard/pages')}
				className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-sm"
			>
				<ArrowLeftIcon className="w-4 h-4" />
				{t('dashboard.pages.backToPages')}
			</button>

			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold text-white">{decodedPath}</h1>
					<p className="text-gray-400 text-sm mt-1">{t('dashboard.pages.pageStatistics')}</p>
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
					{/* Stats Cards */}
					{stats && (
						<div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<div className="text-2xl font-bold text-white">{Number(stats.page_views || 0).toLocaleString()}</div>
								<div className="text-gray-400 text-xs mt-1">{t('dashboard.pages.views')}</div>
							</div>
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<div className="text-2xl font-bold text-white">{Number(stats.clicks || 0).toLocaleString()}</div>
								<div className="text-gray-400 text-xs mt-1">{t('dashboard.pages.clicks')}</div>
							</div>
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<div className="text-2xl font-bold text-white">{formatDuration(Number(stats.avg_duration_seconds || 0))}</div>
								<div className="text-gray-400 text-xs mt-1">{t('dashboard.pages.avgTime')}</div>
							</div>
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<div className="text-2xl font-bold text-white">{Number(stats.unique_users || 0).toLocaleString()}</div>
								<div className="text-gray-400 text-xs mt-1">{t('dashboard.pages.users')}</div>
							</div>
						</div>
					)}

					{/* Timeline */}
					{timelineData.length > 0 && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.pages.timeline')}</h2>
							<ResponsiveContainer width="100%" height={250}>
								<LineChart data={timelineData}>
									<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
									<XAxis dataKey="date" stroke="#9ca3af" fontSize={12} />
									<YAxis stroke="#9ca3af" fontSize={12} />
									<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
									<Legend />
									<Line type="monotone" dataKey="views" stroke="#3b82f6" name="Views" strokeWidth={2} />
									<Line type="monotone" dataKey="clicks" stroke="#10b981" name="Clicks" strokeWidth={2} />
									<Line type="monotone" dataKey="users" stroke="#8b5cf6" name="Users" strokeWidth={2} />
								</LineChart>
							</ResponsiveContainer>
						</div>
					)}

					{/* Actions */}
					{actionsData.length > 0 && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.pages.userActions')}</h2>
							<ResponsiveContainer width="100%" height={300}>
								<BarChart data={actionsData}>
									<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
									<XAxis dataKey="name" stroke="#9ca3af" fontSize={10} angle={-45} textAnchor="end" height={80} />
									<YAxis stroke="#9ca3af" fontSize={12} />
									<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
									<Legend />
									<Bar dataKey="count" fill="#3b82f6" name="Count" />
									<Bar dataKey="users" fill="#10b981" name="Users" />
								</BarChart>
							</ResponsiveContainer>
						</div>
					)}
				</div>
			)}
		</div>
	);
}

