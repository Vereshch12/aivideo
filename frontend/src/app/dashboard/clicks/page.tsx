'use client';

import { useState, useEffect } from 'react';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { AuthGuard } from '../components/AuthGuard';
import { CursorArrowRaysIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@/shared/hooks/useTranslation';
import {
	LineChart,
	Line,
	BarChart,
	Bar,
	PieChart,
	Pie,
	Cell,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	Legend,
	ResponsiveContainer,
	AreaChart,
	Area,
} from 'recharts';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];

export default function ClicksPage() {
	return (
		<AuthGuard>
			<ClicksPageContent />
		</AuthGuard>
	);
}

function ClicksPageContent() {
	const { t } = useTranslation();
	const [period, setPeriod] = useState<'1d' | '7d' | '30d' | 'all'>('7d');
	const [loading, setLoading] = useState(true);
	const [stats, setStats] = useState<any>(null);
	const [timeline, setTimeline] = useState<any[]>([]);
	const [byPage, setByPage] = useState<any[]>([]);
	const [byElement, setByElement] = useState<any[]>([]);
	const [byUser, setByUser] = useState<any[]>([]);
	const [byDevice, setByDevice] = useState<any[]>([]);
	const [byBrowser, setByBrowser] = useState<any[]>([]);
	const [byHour, setByHour] = useState<any[]>([]);
	const [byReferrer, setByReferrer] = useState<any[]>([]);
	const [clickPaths, setClickPaths] = useState<any[]>([]);
	const apiBaseUrl = getApiBaseUrl();

	const credentials = sessionStorage.getItem('analytics_credentials')
		? sessionStorage.getItem('analytics_credentials')!
		: '';

	useEffect(() => {
		loadData();
	}, [period]);

	const loadData = async () => {
		setLoading(true);
		try {
			const [
				statsRes,
				timelineRes,
				byPageRes,
				byElementRes,
				byUserRes,
				byDeviceRes,
				byBrowserRes,
				byHourRes,
				byReferrerRes,
				clickPathsRes,
			] = await Promise.all([
				fetch(`${apiBaseUrl}/api/analytics/clicks/stats?period=${period}`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/clicks/timeline?period=${period}`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/clicks/by-page?period=${period}&limit=20`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/clicks/by-element?period=${period}&limit=20`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/clicks/by-user?period=${period}&limit=20`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/clicks/by-device?period=${period}&limit=10`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/clicks/by-browser?period=${period}&limit=10`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/clicks/by-hour?period=${period}`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/clicks/by-referrer?period=${period}&limit=10`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/clicks/paths?period=${period}&limit=20`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
			]);

			if (statsRes.ok) {
				const data = await statsRes.json();
				setStats(data.data);
			}
			if (timelineRes.ok) {
				const data = await timelineRes.json();
				setTimeline(data.data?.timeline || []);
			}
			if (byPageRes.ok) {
				const data = await byPageRes.json();
				setByPage(data.data?.pages || []);
			}
			if (byElementRes.ok) {
				const data = await byElementRes.json();
				setByElement(data.data?.elements || []);
			}
			if (byUserRes.ok) {
				const data = await byUserRes.json();
				setByUser(data.data?.users || []);
			}
			if (byDeviceRes.ok) {
				const data = await byDeviceRes.json();
				setByDevice(data.data?.devices || []);
			}
			if (byBrowserRes.ok) {
				const data = await byBrowserRes.json();
				setByBrowser(data.data?.browsers || []);
			}
			if (byHourRes.ok) {
				const data = await byHourRes.json();
				setByHour(data.data?.hours || []);
			}
			if (byReferrerRes.ok) {
				const data = await byReferrerRes.json();
				setByReferrer(data.data?.referrers || []);
			}
			if (clickPathsRes.ok) {
				const data = await clickPathsRes.json();
				setClickPaths(data.data?.paths || []);
			}
		} catch (error) {
			console.error('Failed to load clicks data:', error);
		} finally {
			setLoading(false);
		}
	};

	return (
		<div className="max-w-7xl mx-auto space-y-6">
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold text-white">{t('dashboard.clicks.title')}</h1>
					<p className="text-gray-400 text-sm mt-1">{t('dashboard.clicks.description')}</p>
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
					{/* Summary Stats */}
					{stats && (
						<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<div className="flex items-center gap-3 mb-2">
									<CursorArrowRaysIcon className="w-5 h-5 text-blue-400" />
									<div className="text-2xl font-bold text-white">{Number(stats.total_clicks || 0).toLocaleString()}</div>
								</div>
								<div className="text-gray-400 text-xs">{t('dashboard.clicks.totalClicks')}</div>
							</div>
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<div className="text-2xl font-bold text-white">{Number(stats.unique_users || 0).toLocaleString()}</div>
								<div className="text-gray-400 text-xs mt-1">{t('dashboard.clicks.uniqueUsers')}</div>
							</div>
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<div className="text-2xl font-bold text-white">{Number(stats.unique_pages || 0).toLocaleString()}</div>
								<div className="text-gray-400 text-xs mt-1">{t('dashboard.clicks.pagesWithClicks')}</div>
							</div>
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<div className="text-2xl font-bold text-white">
									{stats.total_clicks > 0 && stats.unique_users > 0
										? (Number(stats.total_clicks) / Number(stats.unique_users)).toFixed(1)
										: '0'}
								</div>
								<div className="text-gray-400 text-xs mt-1">{t('dashboard.clicks.clicksPerUser')}</div>
							</div>
						</div>
					)}

					{/* Timeline - Clicks */}
					{timeline.length > 0 && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.clicks.clicksTimeline')}</h2>
							<ResponsiveContainer width="100%" height={300}>
								<AreaChart data={timeline.map((t: any) => ({
									date: new Date(t.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
									clicks: Number(t.clicks || 0),
								}))}>
									<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
									<XAxis dataKey="date" stroke="#9ca3af" fontSize={10} />
									<YAxis stroke="#9ca3af" fontSize={12} />
									<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
									<Area type="monotone" dataKey="clicks" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.3} name="Clicks" />
								</AreaChart>
							</ResponsiveContainer>
						</div>
					)}

					{/* Timeline - Users */}
					{timeline.length > 0 && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.clicks.uniqueUsersTimeline')}</h2>
							<ResponsiveContainer width="100%" height={300}>
								<AreaChart data={timeline.map((t: any) => ({
									date: new Date(t.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
									users: Number(t.unique_users || 0),
								}))}>
									<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
									<XAxis dataKey="date" stroke="#9ca3af" fontSize={10} />
									<YAxis stroke="#9ca3af" fontSize={12} />
									<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
									<Area type="monotone" dataKey="users" stroke="#10b981" fill="#10b981" fillOpacity={0.3} name="Users" />
								</AreaChart>
							</ResponsiveContainer>
						</div>
					)}

					{/* By Hour - Clicks */}
					{byHour.length > 0 && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.clicks.clicksByHour')}</h2>
							<ResponsiveContainer width="100%" height={250}>
								<BarChart data={byHour.map((h: any) => ({
									hour: `${h.hour}:00`,
									clicks: Number(h.clicks || 0),
								}))}>
									<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
									<XAxis dataKey="hour" stroke="#9ca3af" fontSize={10} />
									<YAxis stroke="#9ca3af" fontSize={12} />
									<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
									<Bar dataKey="clicks" fill="#3b82f6" name="Clicks" />
								</BarChart>
							</ResponsiveContainer>
						</div>
					)}

					{/* By Hour - Users */}
					{byHour.length > 0 && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.clicks.usersByHour')}</h2>
							<ResponsiveContainer width="100%" height={250}>
								<BarChart data={byHour.map((h: any) => ({
									hour: `${h.hour}:00`,
									users: Number(h.unique_users || 0),
								}))}>
									<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
									<XAxis dataKey="hour" stroke="#9ca3af" fontSize={10} />
									<YAxis stroke="#9ca3af" fontSize={12} />
									<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
									<Bar dataKey="users" fill="#10b981" name="Users" />
								</BarChart>
							</ResponsiveContainer>
						</div>
					)}

					<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
						{/* By Page - Clicks */}
						{byPage.length > 0 && (
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.clicks.topPagesByClicks')}</h2>
								<ResponsiveContainer width="100%" height={300}>
									<BarChart data={byPage.slice(0, 10).map((p: any) => ({
											name: p.page_path && p.page_path.length > 20 ? p.page_path.substring(0, 20) + '...' : (p.page_path || t('dashboard.unknown')),
										clicks: Number(p.click_count || 0),
									}))} layout="vertical">
										<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
										<XAxis type="number" stroke="#9ca3af" fontSize={10} />
										<YAxis dataKey="name" type="category" width={150} stroke="#9ca3af" fontSize={10} />
										<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
										<Bar dataKey="clicks" fill="#3b82f6" name="Clicks" />
									</BarChart>
								</ResponsiveContainer>
							</div>
						)}

						{/* By Element - Clicks */}
						{byElement.length > 0 && (
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.clicks.topClickedElements')}</h2>
								<ResponsiveContainer width="100%" height={300}>
									<BarChart data={byElement.slice(0, 10).map((e: any) => ({
										name: (e.element_text || e.element_id || t('dashboard.unknown')).substring(0, 15),
										clicks: Number(e.click_count || 0),
									}))} layout="vertical">
										<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
										<XAxis type="number" stroke="#9ca3af" fontSize={10} />
										<YAxis dataKey="name" type="category" width={120} stroke="#9ca3af" fontSize={10} />
										<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
										<Bar dataKey="clicks" fill="#f59e0b" name="Clicks" />
									</BarChart>
								</ResponsiveContainer>
							</div>
						)}
					</div>

					<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
						{/* By Device */}
						{byDevice.length > 0 && (
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.clicks.clicksByDevice')}</h2>
								<ResponsiveContainer width="100%" height={250}>
									<PieChart>
										<Pie
											data={byDevice.map((d: any) => ({
												name: d.device_type || t('dashboard.unknown'),
												value: Number(d.clicks || 0),
											}))}
											cx="50%"
											cy="50%"
											labelLine={false}
											label={({ name, percent }: { name?: string; percent?: number }) => `${name || t('dashboard.unknown')}: ${((percent || 0) * 100).toFixed(0)}%`}
											outerRadius={80}
											fill="#8884d8"
											dataKey="value"
										>
											{byDevice.map((_: any, index: number) => (
												<Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
											))}
										</Pie>
										<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
									</PieChart>
								</ResponsiveContainer>
							</div>
						)}

						{/* By Browser */}
						{byBrowser.length > 0 && (
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.clicks.clicksByBrowser')}</h2>
								<ResponsiveContainer width="100%" height={250}>
									<PieChart>
										<Pie
											data={byBrowser.map((b: any) => ({
												name: b.browser || t('dashboard.unknown'),
												value: Number(b.clicks || 0),
											}))}
											cx="50%"
											cy="50%"
											labelLine={false}
											label={({ name, percent }: { name?: string; percent?: number }) => `${name || t('dashboard.unknown')}: ${((percent || 0) * 100).toFixed(0)}%`}
											outerRadius={80}
											fill="#8884d8"
											dataKey="value"
										>
											{byBrowser.map((_: any, index: number) => (
												<Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
											))}
										</Pie>
										<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
									</PieChart>
								</ResponsiveContainer>
							</div>
						)}
					</div>

					{/* Click Paths */}
					{clickPaths.length > 0 && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.clicks.topClickPaths')}</h2>
							<div className="space-y-2">
								{clickPaths.map((path: any, idx: number) => (
									<div key={idx} className="flex items-center justify-between p-3 bg-gray-800 rounded text-sm">
										<div className="flex items-center gap-3 min-w-0 flex-1">
											<span className="text-gray-500 w-6">#{idx + 1}</span>
											<div className="min-w-0 flex-1">
												<div className="text-white font-medium truncate flex items-center gap-2">
													<span className="text-gray-400 truncate">{path.from_page || t('dashboard.unknown')}</span>
													<span className="text-blue-400">→</span>
													<span className="text-gray-300 truncate">{path.to_page || t('dashboard.unknown')}</span>
												</div>
												{path.element_text && (
													<div className="text-gray-500 text-xs truncate mt-1">{t('dashboard.clicks.element')}: {path.element_text}</div>
												)}
											</div>
										</div>
										<div className="flex items-center gap-4 text-gray-400 flex-shrink-0">
											<span className="text-blue-400 font-medium">{Number(path.click_count || 0).toLocaleString()}</span>
											<span className="text-xs">({Number(path.unique_users || 0)} {t('dashboard.users')})</span>
										</div>
									</div>
								))}
							</div>
						</div>
					)}

					{/* By User */}
					{byUser.length > 0 && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.clicks.mostActiveUsers')}</h2>
							<div className="space-y-2">
								{byUser.map((user: any, idx: number) => (
									<div key={idx} className="flex items-center justify-between p-3 bg-gray-800 rounded text-sm">
										<div className="flex items-center gap-3 min-w-0 flex-1">
											<span className="text-gray-500 w-6">#{idx + 1}</span>
											<div className="min-w-0 flex-1">
												<div className="text-white font-medium truncate">{t('dashboard.clicks.user')} {user.user_id?.substring(0, 12)}...</div>
											</div>
										</div>
										<div className="flex items-center gap-4 text-gray-400 flex-shrink-0">
											<span className="text-blue-400 font-medium">{Number(user.click_count || 0).toLocaleString()}</span>
											<span className="text-xs">{t('dashboard.clicks.clicks')}</span>
										</div>
									</div>
								))}
							</div>
						</div>
					)}

					{/* By Referrer */}
					{byReferrer.length > 0 && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.clicks.clicksByReferrer')}</h2>
							<div className="space-y-2">
								{byReferrer.map((ref: any, idx: number) => (
									<div key={idx} className="flex items-center justify-between p-3 bg-gray-800 rounded text-sm">
										<div className="flex items-center gap-3 min-w-0 flex-1">
											<span className="text-gray-500 w-6">#{idx + 1}</span>
											<div className="min-w-0 flex-1">
												<div className="text-white font-medium truncate">{ref.referrer || t('dashboard.clicks.direct')}</div>
											</div>
										</div>
										<div className="flex items-center gap-4 text-gray-400 flex-shrink-0">
											<span className="text-blue-400 font-medium">{Number(ref.clicks || 0).toLocaleString()}</span>
											<span className="text-xs">({Number(ref.unique_users || 0)} {t('dashboard.users')})</span>
										</div>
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

