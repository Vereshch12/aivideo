'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { AuthGuard } from '../components/AuthGuard';
import { UserIcon, ArrowLeftIcon } from '@heroicons/react/24/outline';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useTranslation } from '@/shared/hooks/useTranslation';

export default function UsersPage() {
	return (
		<AuthGuard>
			<UsersPageContent />
		</AuthGuard>
	);
}

function UsersPageContent() {
	const { t } = useTranslation();
	const router = useRouter();
	const [users, setUsers] = useState<any[]>([]);
	const [selectedUser, setSelectedUser] = useState<string | null>(null);
	const [userStats, setUserStats] = useState<any>(null);
	const [period, setPeriod] = useState<'1d' | '7d' | '30d' | 'all'>('7d');
	const [sort, setSort] = useState<'activity' | 'newest'>('activity');
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);
	const [hasMore, setHasMore] = useState(true);
	const [offset, setOffset] = useState(0);
	const observerTarget = useRef<HTMLDivElement>(null);
	const apiBaseUrl = getApiBaseUrl();

	const credentials = sessionStorage.getItem('analytics_credentials')
		? sessionStorage.getItem('analytics_credentials')!
		: '';

	const loadUsers = useCallback(async (reset = false) => {
		if (reset) {
			setUsers([]);
			setOffset(0);
			setHasMore(true);
		}

		const currentOffset = reset ? 0 : offset;
		setLoadingMore(true);

		try {
			const response = await fetch(`${apiBaseUrl}/api/analytics/users?period=${period}&sort=${sort}&limit=20&offset=${currentOffset}`, {
				headers: { Authorization: `Basic ${credentials}` },
			});

			if (response.ok) {
				const data = await response.json();
				const newUsers = data.data?.users || [];
				
				if (reset) {
					setUsers(newUsers);
				} else {
					setUsers(prev => [...prev, ...newUsers]);
				}
				
				setHasMore(newUsers.length === 20);
				setOffset(currentOffset + newUsers.length);
			} else if (response.status === 401) {
				sessionStorage.removeItem('analytics_session');
				sessionStorage.removeItem('analytics_credentials');
				router.push('/dashboard');
			}
		} catch (error) {
			console.error('Failed to load users:', error);
		} finally {
			setLoading(false);
			setLoadingMore(false);
		}
	}, [period, sort, offset, credentials, apiBaseUrl, router]);

	useEffect(() => {
		setLoading(true);
		loadUsers(true);
	}, [period, sort]);

	useEffect(() => {
		const observer = new IntersectionObserver(
			entries => {
				if (entries[0].isIntersecting && hasMore && !loadingMore) {
					loadUsers(false);
				}
			},
			{ threshold: 0.1 }
		);

		if (observerTarget.current) {
			observer.observe(observerTarget.current);
		}

		return () => {
			if (observerTarget.current) {
				observer.unobserve(observerTarget.current);
			}
		};
	}, [hasMore, loadingMore, loadUsers]);

	useEffect(() => {
		if (selectedUser) {
			loadUserStats(selectedUser);
		}
	}, [selectedUser, period]);

	const loadUserStats = async (userId: string) => {
		try {
			const credentials = sessionStorage.getItem('analytics_credentials');
			if (!credentials) return;

			const response = await fetch(`${apiBaseUrl}/api/analytics/users/${userId}?period=${period}`, {
				headers: { Authorization: `Basic ${credentials}` },
			});

			if (response.ok) {
				const data = await response.json();
				if (data.success && data.data) {
					setUserStats(data.data);
				}
			}
		} catch (error) {
			console.error('Failed to load user stats:', error);
		}
	};

	return (
		<div className="max-w-7xl mx-auto space-y-6">
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold text-white">{t('dashboard.users.title')}</h1>
					<p className="text-gray-400 text-sm mt-1">{t('dashboard.users.description')}</p>
				</div>
				<div className="flex gap-2 flex-wrap">
					<div className="flex gap-2">
						<button
							onClick={() => setSort('activity')}
							className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
								sort === 'activity' ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
							}`}
						>
							{t('dashboard.users.activity')}
						</button>
						<button
							onClick={() => setSort('newest')}
							className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
								sort === 'newest' ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
							}`}
						>
							{t('dashboard.users.newest')}
						</button>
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
			</div>

			{loading && users.length === 0 ? (
				<div className="flex items-center justify-center py-12">
					<div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent"></div>
				</div>
			) : (
				<div className="space-y-6">
					{/* Users List */}
					<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
						<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.users.allUsers')}</h2>
						{users.length === 0 ? (
							<p className="text-gray-400 text-sm">{t('dashboard.users.noData')}</p>
						) : (
							<div className="space-y-2">
								{users.map((user) => (
									<button
										key={user.user_id}
										onClick={() => setSelectedUser(user.user_id)}
										className={`w-full text-left p-4 rounded bg-gray-800 hover:bg-gray-700 transition-colors ${
											selectedUser === user.user_id ? 'ring-2 ring-blue-500' : ''
										}`}
									>
										<div className="flex items-center justify-between">
											<div className="flex items-center gap-3 flex-1 min-w-0">
												<div className="p-2 bg-purple-600/20 rounded">
													<UserIcon className="w-5 h-5 text-purple-400" />
												</div>
												<div className="flex-1 min-w-0">
													<div className="text-white font-medium truncate">
														{user.user?.username || `User ${user.user_id?.substring(0, 8) || 'Unknown'}`}
													</div>
													{user.user?.email && (
														<div className="text-gray-400 text-xs truncate">{user.user.email}</div>
													)}
													<div className="flex gap-4 text-gray-400 text-xs mt-1">
														<span className="text-blue-400">{Number(user.event_count || 0).toLocaleString()} {t('dashboard.users.events')}</span>
														<span className="text-green-400">{Number(user.post_views || 0).toLocaleString()} {t('dashboard.users.views')}</span>
														<span className="text-red-400">{Number(user.likes || 0).toLocaleString()} {t('dashboard.users.likes')}</span>
														<span className="text-purple-400">{Number(user.sessions || 0).toLocaleString()} {t('dashboard.users.sessions')}</span>
													</div>
												</div>
											</div>
											<div className="text-blue-400 text-sm ml-4">{t('dashboard.users.viewDetails')} →</div>
										</div>
									</button>
								))}
								{hasMore && (
									<div ref={observerTarget} className="flex items-center justify-center py-4">
										{loadingMore && (
											<div className="animate-spin rounded-full h-6 w-6 border-2 border-blue-500 border-t-transparent"></div>
										)}
									</div>
								)}
							</div>
						)}
					</div>

					{/* User Details */}
					{selectedUser && userStats && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<div className="flex items-center gap-2 mb-4">
								<button
									onClick={() => setSelectedUser(null)}
									className="p-1 hover:bg-gray-800 rounded"
								>
									<ArrowLeftIcon className="w-5 h-5 text-gray-400" />
								</button>
								<h2 className="text-lg font-semibold text-white">
									{userStats.user?.username || `User ${selectedUser?.substring(0, 8) || 'Unknown'}`}
								</h2>
							</div>
							<div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
								<div>
									<div className="text-2xl font-bold text-white">{Number(userStats.stats?.total_events || 0).toLocaleString()}</div>
									<div className="text-gray-400 text-xs mt-1">Total Events</div>
								</div>
								<div>
									<div className="text-2xl font-bold text-white">{Number(userStats.stats?.post_views || 0).toLocaleString()}</div>
									<div className="text-gray-400 text-xs mt-1">Post Views</div>
								</div>
								<div>
									<div className="text-2xl font-bold text-white">{Number(userStats.stats?.likes || 0).toLocaleString()}</div>
									<div className="text-gray-400 text-xs mt-1">Likes</div>
								</div>
								<div>
									<div className="text-2xl font-bold text-white">{Number(userStats.stats?.sessions || 0).toLocaleString()}</div>
									<div className="text-gray-400 text-xs mt-1">Sessions</div>
								</div>
							</div>
							{userStats.timeline && userStats.timeline.length > 0 && (
								<div className="mb-6">
									<h3 className="text-sm font-medium text-gray-300 mb-3">Activity Timeline</h3>
									<ResponsiveContainer width="100%" height={200}>
										<LineChart data={userStats.timeline.map((t: any) => ({
											date: new Date(t.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
											events: Number(t.events || 0),
											views: Number(t.views || 0),
											likes: Number(t.likes || 0),
										}))}>
											<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
											<XAxis dataKey="date" stroke="#9ca3af" fontSize={10} />
											<YAxis stroke="#9ca3af" fontSize={10} />
											<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
											<Legend />
											<Line type="monotone" dataKey="events" stroke="#3b82f6" name="Events" strokeWidth={2} />
											<Line type="monotone" dataKey="views" stroke="#10b981" name="Views" strokeWidth={2} />
											<Line type="monotone" dataKey="likes" stroke="#ef4444" name="Likes" strokeWidth={2} />
										</LineChart>
									</ResponsiveContainer>
								</div>
							)}
							{userStats.top_pages && userStats.top_pages.length > 0 && (
								<div>
									<h3 className="text-sm font-medium text-gray-300 mb-3">Top Pages</h3>
									<div className="space-y-2">
										{userStats.top_pages.map((page: any, idx: number) => (
											<div key={idx} className="flex items-center justify-between p-2 bg-gray-800 rounded text-sm">
												<span className="text-white truncate">{page.page_path}</span>
												<div className="flex gap-4 text-gray-400 text-xs">
													<span>{Number(page.visits || 0).toLocaleString()} visits</span>
													{page.avg_duration && (
														<span>{Math.round(Number(page.avg_duration || 0))}s avg</span>
													)}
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
