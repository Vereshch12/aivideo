'use client';

import { useState, useEffect } from 'react';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { ChartBarIcon, UserIcon, HeartIcon, ChatBubbleLeftIcon, ArrowsRightLeftIcon, ArrowTrendingUpIcon } from '@heroicons/react/24/outline';
import { MetricCard } from './components/MetricCard';
import { TimelineChart } from './components/Charts';
import { LineChart, Line, BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface DashboardStats {
	total_events: number;
	unique_users: number;
	total_users?: number;
	active_sessions?: number;
	post_likes?: number;
	post_views?: number;
}

interface TopClick {
	element_id: string;
	element_text: string;
	element_type: string;
	page_path: string;
	from_page?: string;
	to_page?: string;
	click_count: string;
	unique_users: string;
}

interface TopPost {
	post_id: string;
	views: number;
	likes: number;
	comments: number;
	shares: number;
	engagement_score: number;
}

export default function DashboardPage() {
	const { t } = useTranslation();
	const [isAuthenticated, setIsAuthenticated] = useState(false);
	const [username, setUsername] = useState('');
	const [password, setPassword] = useState('');
	const [error, setError] = useState('');
	const [loading, setLoading] = useState(false);

	const [stats, setStats] = useState<DashboardStats | null>(null);
	const [prevStats, setPrevStats] = useState<DashboardStats | null>(null);
	const [timeline, setTimeline] = useState<Array<{ date: string; event_count: string; unique_users: string }>>([]);
	const [topClicks, setTopClicks] = useState<TopClick[]>([]);
	const [topPosts, setTopPosts] = useState<TopPost[]>([]);
	const [authStats, setAuthStats] = useState<any>(null);
	const [period, setPeriod] = useState<'1d' | '7d' | '30d' | 'all'>('7d');
	const [dataLoading, setDataLoading] = useState(false);

	const apiBaseUrl = getApiBaseUrl();

	const calculateChange = (current: number, previous: number): { value: number; isPositive: boolean } => {
		if (previous === 0) return { value: current > 0 ? 100 : 0, isPositive: current > 0 };
		const change = ((current - previous) / previous) * 100;
		return { value: Math.abs(change), isPositive: change >= 0 };
	};

	// Check authentication status on component mount
	useEffect(() => {
		const storedCredentials = sessionStorage.getItem('analytics_credentials');
		if (storedCredentials) {
			setIsAuthenticated(true);
		}
	}, []);

	const handleLogin = async (e: React.FormEvent) => {
		e.preventDefault();
		setError('');
		setLoading(true);

		try {
			const credentials = btoa(`${username}:${password}`);
			const response = await fetch(`${apiBaseUrl}/api/analytics/stats?period=7d`, {
				headers: { Authorization: `Basic ${credentials}` },
			});

			if (response.ok) {
				setIsAuthenticated(true);
				sessionStorage.setItem('analytics_session', 'authenticated');
				sessionStorage.setItem('analytics_credentials', credentials);
				if (typeof window !== 'undefined') {
					window.dispatchEvent(new Event('auth-update'));
				}
				loadData();
			} else {
				const errorText = await response.text();
				setError(t('dashboard.invalidCredentials', { status: response.status }));
			}
		} catch (error: any) {
			setError(t('dashboard.authFailed', { message: error.message }));
		} finally {
			setLoading(false);
		}
	};

	const loadData = async () => {
		setDataLoading(true);
		const storedCredentials = sessionStorage.getItem('analytics_credentials');
		const credentials = storedCredentials || btoa(`${username || 'admin'}:${password || 'admin'}`);

		try {
			setPrevStats(stats);

			const [statsRes, timelineRes, clicksRes, topPostsRes, authStatsRes] = await Promise.all([
				fetch(`${apiBaseUrl}/api/analytics/stats?period=${period}`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/timeline?period=${period}&group=day`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/clicks/top?limit=10&period=${period}`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/posts/top?period=${period}&sort=engagement&limit=5`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
				fetch(`${apiBaseUrl}/api/analytics/auth/stats?period=${period}`, {
					headers: { Authorization: `Basic ${credentials}` },
				}),
			]);

			if (statsRes.ok) {
				const statsData = await statsRes.json();
				setStats(statsData.data);
			}

			if (timelineRes.ok) {
				const timelineData = await timelineRes.json();
				setTimeline(timelineData.data?.timeline || []);
			}

			if (clicksRes.ok) {
				const clicksData = await clicksRes.json();
				setTopClicks(clicksData.data?.clicks || []);
			}

			if (topPostsRes.ok) {
				const topPostsData = await topPostsRes.json();
				setTopPosts(topPostsData.data?.posts || []);
			}

			if (authStatsRes.ok) {
				const authStatsData = await authStatsRes.json();
				setAuthStats(authStatsData.data);
			}
		} catch (error) {
			console.error('Failed to load dashboard data:', error);
		} finally {
			setDataLoading(false);
		}
	};

	useEffect(() => {
		if (isAuthenticated) {
			loadData();
		}
	}, [period, isAuthenticated]);

	if (!isAuthenticated) {
		return (
			<div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
				<div className="w-full max-w-md bg-gray-900 rounded-lg p-6 border border-gray-800">
					<h1 className="text-2xl font-semibold text-white mb-2 text-center">Analytics Dashboard</h1>
					<p className="text-gray-400 text-center mb-6 text-sm">Investor Statistics</p>
					<form onSubmit={handleLogin} className="space-y-4">
						<div>
							<label className="block text-sm font-medium text-gray-300 mb-2">{t('dashboard.username')}</label>
							<input
								type="text"
								value={username}
								onChange={(e) => setUsername(e.target.value)}
								className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
								placeholder={t('dashboard.usernamePlaceholder')}
								required
							/>
						</div>
						<div>
							<label className="block text-sm font-medium text-gray-300 mb-2">{t('dashboard.password')}</label>
							<input
								type="password"
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
								placeholder={t('dashboard.passwordPlaceholder')}
								required
							/>
						</div>
						{error && <p className="text-red-500 text-sm text-center">{error}</p>}
						<button
							type="submit"
							className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded transition-colors disabled:opacity-50"
							disabled={loading}
						>
							{loading ? t('dashboard.loggingIn') : t('dashboard.login')}
						</button>
					</form>
				</div>
			</div>
		);
	}

	const eventsChange = stats && prevStats ? calculateChange(stats.total_events, prevStats.total_events) : null;
	const usersChange = stats && prevStats ? calculateChange(stats.unique_users, prevStats.unique_users) : null;
	const activeSessionsChange = stats && prevStats && stats.active_sessions && prevStats.active_sessions ? calculateChange(stats.active_sessions, prevStats.active_sessions) : null;
	const postViewsChange = stats && prevStats && stats.post_views && prevStats.post_views ? calculateChange(stats.post_views, prevStats.post_views) : null;
	const postLikesChange = stats && prevStats && stats.post_likes && prevStats.post_likes ? calculateChange(stats.post_likes, prevStats.post_likes) : null;

	const timelineChartData = timeline.map((point) => ({
		date: new Date(point.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
		events: Number(point.event_count),
		users: Number(point.unique_users),
	}));

	return (
		<div className="max-w-7xl mx-auto space-y-6">
			{/* Header */}
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold text-white">{t('dashboard.overview')}</h1>
					<p className="text-gray-400 text-sm mt-1">{t('dashboard.growthMetrics')}</p>
				</div>

				<div className="flex gap-2 flex-wrap">
					{(['1d', '7d', '30d', 'all'] as const).map((p) => (
						<button
							key={p}
							onClick={() => setPeriod(p)}
							className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
								period === p
									? 'bg-blue-600 text-white'
									: 'bg-gray-800 text-gray-300 hover:bg-gray-700'
							}`}
						>
							{p === '1d' ? t('dashboard.today') : p === '7d' ? '7d' : p === '30d' ? '30d' : t('dashboard.all')}
						</button>
					))}
					<button
						onClick={loadData}
						disabled={dataLoading}
						className="px-3 py-1.5 bg-gray-800 text-gray-300 rounded hover:bg-gray-700 transition-colors disabled:opacity-50 text-sm"
					>
						{dataLoading ? '⏳' : '🔄'}
					</button>
				</div>
			</div>

			{dataLoading && (
				<div className="flex items-center justify-center py-12">
					<div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent"></div>
				</div>
			)}

			{!dataLoading && stats && (
				<div className="space-y-6">
					{/* Key Metrics */}
					<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
					<MetricCard
						title={t('dashboard.totalEvents')}
						value={stats.total_events}
						icon={<ChartBarIcon className="w-6 h-6" />}
						change={eventsChange}
						color="blue"
					/>
					<MetricCard
						title={t('dashboard.uniqueUsers')}
						value={stats.unique_users}
						icon={<UserIcon className="w-6 h-6" />}
						change={usersChange}
						color="purple"
					/>
					{stats.total_users !== undefined && (
						<MetricCard
							title={t('dashboard.totalUsers')}
							value={stats.total_users}
							icon={<UserIcon className="w-6 h-6" />}
							color="purple"
							subtitle={t('dashboard.allTime')}
						/>
					)}
					{stats.active_sessions !== undefined && (
						<MetricCard
							title={t('dashboard.activeSessions')}
							value={stats.active_sessions}
							icon={<ChartBarIcon className="w-6 h-6" />}
							change={activeSessionsChange}
							color="orange"
							subtitle={t('dashboard.last30Min')}
						/>
					)}
					</div>

					{/* Post Engagement Metrics */}
					<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
						{stats.post_views !== undefined && (
							<MetricCard
								title={t('dashboard.postViews')}
								value={stats.post_views}
								icon={<ChartBarIcon className="w-6 h-6" />}
								change={postViewsChange}
								color="blue"
							/>
						)}
						{stats.post_likes !== undefined && (
							<MetricCard
								title={t('dashboard.likes')}
								value={stats.post_likes}
								icon={<HeartIcon className="w-6 h-6" />}
								change={postLikesChange}
								color="red"
							/>
						)}
					</div>

					{/* Timelines */}
					{timelineChartData.length > 0 && (
						<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<h2 className="text-sm font-semibold text-white mb-3">{t('dashboard.eventsTimeline')}</h2>
								<ResponsiveContainer width="100%" height={220}>
									<AreaChart data={timelineChartData}>
										<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
										<XAxis dataKey="date" stroke="#9ca3af" fontSize={10} />
										<YAxis stroke="#9ca3af" fontSize={11} />
										<Tooltip
											contentStyle={{
												backgroundColor: '#111827',
												border: '1px solid #374151',
												borderRadius: '6px',
											}}
										/>
										<Area
											type="monotone"
											dataKey="events"
											stroke="#3b82f6"
											fill="#3b82f6"
											fillOpacity={0.3}
											name="Events"
										/>
									</AreaChart>
								</ResponsiveContainer>
							</div>

							<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
								<h2 className="text-sm font-semibold text-white mb-3">{t('dashboard.usersTimeline')}</h2>
								<ResponsiveContainer width="100%" height={220}>
									<AreaChart data={timelineChartData}>
										<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
										<XAxis dataKey="date" stroke="#9ca3af" fontSize={10} />
										<YAxis stroke="#9ca3af" fontSize={11} />
										<Tooltip
											contentStyle={{
												backgroundColor: '#111827',
												border: '1px solid #374151',
												borderRadius: '6px',
											}}
										/>
										<Area
											type="monotone"
											dataKey="users"
											stroke="#10b981"
											fill="#10b981"
											fillOpacity={0.3}
											name="Users"
										/>
									</AreaChart>
								</ResponsiveContainer>
							</div>
						</div>
					)}

					{/* Auth Statistics */}
					{authStats && (
						<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
							{/* Registrations */}
							{authStats.registrations && (
								<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
									<div className="flex items-center justify-between mb-4">
										<h2 className="text-lg font-semibold text-white">{t('dashboard.registrations')}</h2>
										<div className="text-2xl font-bold text-green-400">{authStats.registrations.total.toLocaleString()}</div>
									</div>
									{authStats.registrations.timeline && authStats.registrations.timeline.length > 0 && (
										<ResponsiveContainer width="100%" height={250}>
											<AreaChart data={authStats.registrations.timeline.map((r: any) => ({
												date: new Date(r.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
												count: r.count,
											}))}>
												<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
												<XAxis dataKey="date" stroke="#9ca3af" fontSize={10} />
												<YAxis stroke="#9ca3af" fontSize={10} />
												<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
												<Area type="monotone" dataKey="count" stroke="#10b981" fill="#10b981" fillOpacity={0.3} />
											</AreaChart>
										</ResponsiveContainer>
									)}
								</div>
							)}

							{/* Logins */}
							{authStats.logins && (
								<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
									<div className="flex items-center justify-between mb-4">
										<h2 className="text-lg font-semibold text-white">{t('dashboard.logins')}</h2>
										<div className="text-2xl font-bold text-blue-400">{authStats.logins.total.toLocaleString()}</div>
									</div>
									{authStats.logins.timeline && authStats.logins.timeline.length > 0 && (
										<ResponsiveContainer width="100%" height={250}>
											<AreaChart data={authStats.logins.timeline.map((l: any) => ({
												date: new Date(l.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
												count: l.count,
											}))}>
												<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
												<XAxis dataKey="date" stroke="#9ca3af" fontSize={10} />
												<YAxis stroke="#9ca3af" fontSize={10} />
												<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
												<Area type="monotone" dataKey="count" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.3} />
											</AreaChart>
										</ResponsiveContainer>
									)}
								</div>
							)}
						</div>
					)}

					{/* Top Clicks & Posts */}
					{(topClicks.length > 0 || topPosts.length > 0) && (
						<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
							{topClicks.length > 0 && (
								<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
									<h2 className="text-sm font-semibold text-white mb-3">{t('dashboard.topClicks')}</h2>
									<div className="space-y-1.5 max-h-80 overflow-auto pr-1">
										{topClicks.map((click: any, idx) => (
											<div
												key={idx}
												className="flex items-center justify-between px-2 py-1.5 bg-gray-800/80 rounded text-xs"
											>
												<div className="flex items-center gap-2 min-w-0 flex-1">
													<span className="text-gray-500 w-5 flex-shrink-0">#{idx + 1}</span>
													<div className="min-w-0 flex-1">
														<div className="text-white font-medium truncate">
															{click.element_text || click.element_id || t('dashboard.unknown')}
														</div>
														<div className="text-gray-400 text-[10px] truncate flex items-center gap-1.5">
															{click.from_page && click.to_page ? (
																<>
																	<span className="truncate">{click.from_page}</span>
																	<span className="text-blue-400 flex-shrink-0">→</span>
																	<span className="truncate">{click.to_page}</span>
																</>
															) : (
																<span className="truncate">{click.page_path}</span>
															)}
														</div>
													</div>
												</div>
												<div className="flex items-center gap-2 text-gray-400 flex-shrink-0 text-[11px]">
													<span className="text-blue-400 font-medium">
														{Number(click.click_count).toLocaleString()}
													</span>
													<span>· {Number(click.unique_users).toLocaleString()} {t('dashboard.users')}</span>
												</div>
											</div>
										))}
									</div>
								</div>
							)}

							{topPosts.length > 0 && (
								<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
									<h2 className="text-sm font-semibold text-white mb-3">{t('dashboard.topPostsByEngagement')}</h2>
									<div className="space-y-1.5 max-h-80 overflow-auto pr-1">
										{topPosts.map((post: any, idx: number) => (
											<div
												key={idx}
												className="flex items-center justify-between px-2 py-1.5 bg-gray-800/80 rounded text-xs"
											>
												<div className="flex items-center gap-2 min-w-0 flex-1">
													<span className="text-gray-500 w-5 flex-shrink-0">#{idx + 1}</span>
													<div className="min-w-0 flex-1">
														<div className="text-white font-medium truncate">
															{t('dashboard.post')} #{post.post_id}{' '}
															{post.post?.caption ? `· ${post.post?.caption?.substring(0, 40)}` : ''}
														</div>
													</div>
												</div>
												<div className="flex items-center gap-2 text-gray-400 flex-shrink-0 text-[11px]">
													<span className="text-blue-400">
														{Number(post.views || 0).toLocaleString()} v
													</span>
													<span className="text-red-400">
														{Number(post.likes || 0).toLocaleString()} ❤
													</span>
													<span className="text-green-400">
														{Number(post.comments || 0).toLocaleString()} 💬
													</span>
													<span className="text-purple-400">
														{Number(post.engagement || 0).toLocaleString()} {t('dashboard.score')}
													</span>
												</div>
											</div>
										))}
									</div>
								</div>
							)}
						</div>
					)}
				</div>
			)}
		</div>
	);
}
