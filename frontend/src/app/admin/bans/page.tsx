'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { NoSymbolIcon, LockOpenIcon } from '@heroicons/react/24/outline';

interface User {
	id: string;
	username: string;
	email: string;
	pointsBalance: number;
	createdAt: string;
	isActive: boolean;
	bannedUntil?: string | null;
	banReason?: string | null;
	isBanned?: boolean;
}

export default function AdminBansPage() {
	const router = useRouter();
	const { t } = useTranslation();
	const [users, setUsers] = useState<User[]>([]);
	const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);
	const [hasMore, setHasMore] = useState(true);
	const [offset, setOffset] = useState(0);
	const [banDays, setBanDays] = useState('');
	const [isPermanent, setIsPermanent] = useState(false);
	const [banReason, setBanReason] = useState('');
	const [showBanDialog, setShowBanDialog] = useState(false);
	const [showUnbanDialog, setShowUnbanDialog] = useState(false);
	const [banProcessing, setBanProcessing] = useState(false);
	const [searchQuery, setSearchQuery] = useState('');
	const [listType, setListType] = useState<'all' | 'active' | 'banned'>('all');
	const apiBaseUrl = getApiBaseUrl();
	const observerTarget = useRef<HTMLDivElement>(null);

	const loadUsers = useCallback(async (reset = false) => {
		if (reset) {
			setUsers([]);
			setOffset(0);
			setHasMore(true);
		}

		const currentOffset = reset ? 0 : offset;
		setLoadingMore(true);

		try {
			const url = searchQuery
				? `${apiBaseUrl}/api/admin/users?limit=20&offset=${currentOffset}&search=${encodeURIComponent(searchQuery)}`
				: `${apiBaseUrl}/api/admin/users?limit=20&offset=${currentOffset}`;
			
			const response = await fetch(url, {
				credentials: 'include',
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
				router.push('/admin/login');
			}
		} catch (error) {
			console.error('Failed to load users:', error);
		} finally {
			setLoading(false);
			setLoadingMore(false);
		}
	}, [offset, searchQuery, apiBaseUrl, router]);

	useEffect(() => {
		setLoading(true);
		loadUsers(true);
	}, [searchQuery]);

	// Infinite scroll
	useEffect(() => {
		const observer = new IntersectionObserver(
			entries => {
				if (entries[0].isIntersecting && hasMore && !loadingMore && !searchQuery) {
					loadUsers(false);
				}
			},
			{ threshold: 0.1, rootMargin: '100px' }
		);

		const currentTarget = observerTarget.current;
		if (currentTarget) {
			observer.observe(currentTarget);
		}

		return () => {
			if (currentTarget) {
				observer.unobserve(currentTarget);
			}
		};
	}, [hasMore, loadingMore, searchQuery, loadUsers]);

	const handleSelectUser = (userId: string) => {
		setSelectedUsers(prev => {
			const newSet = new Set(prev);
			if (newSet.has(userId)) {
				newSet.delete(userId);
			} else {
				newSet.add(userId);
			}
			return newSet;
		});
	};

	const handleSelectAll = () => {
		if (selectedUsers.size === users.length) {
			setSelectedUsers(new Set());
		} else {
			setSelectedUsers(new Set(users.map(u => u.id)));
		}
	};

	const handleBan = async () => {
		if (selectedUsers.size === 0 || (!isPermanent && (!banDays || parseInt(banDays) <= 0))) {
			return;
		}

		setBanProcessing(true);
		try {
			const response = await fetch(`${apiBaseUrl}/api/admin/users/ban`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
				},
				credentials: 'include',
				body: JSON.stringify({
					userIds: Array.from(selectedUsers),
					banDays: isPermanent ? null : parseInt(banDays),
					isPermanent,
					reason: banReason || 'No reason provided',
				}),
			});

			if (response.ok) {
				setSelectedUsers(new Set());
				setBanDays('');
				setIsPermanent(false);
				setBanReason('');
				setShowBanDialog(false);
				alert(t('admin.bans.banSuccess'));
				loadUsers(true);
			} else {
				const errorData = await response.json();
				alert(t('admin.bans.banError', { error: errorData.error || t('admin.bans.connectionError') }));
			}
		} catch (error) {
			alert(t('admin.bans.connectionError'));
		} finally {
			setBanProcessing(false);
		}
	};

	const handleUnban = async () => {
		if (selectedUsers.size === 0) {
			return;
		}

		setBanProcessing(true);
		try {
			const response = await fetch(`${apiBaseUrl}/api/admin/users/unban`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
				},
				credentials: 'include',
				body: JSON.stringify({
					userIds: Array.from(selectedUsers),
				}),
			});

			if (response.ok) {
				setSelectedUsers(new Set());
				setShowUnbanDialog(false);
				alert(t('admin.bans.unbanSuccess'));
				loadUsers(true);
			} else {
				const errorData = await response.json();
				alert(t('admin.bans.unbanError', { error: errorData.error || t('admin.bans.connectionError') }));
			}
		} catch (error) {
			alert(t('admin.bans.connectionError'));
		} finally {
			setBanProcessing(false);
		}
	};

	const getSelectedBannedUsers = () => {
		return users.filter(u => selectedUsers.has(u.id) && u.isBanned);
	};

	const getSelectedUnbannedUsers = () => {
		return users.filter(u => selectedUsers.has(u.id) && !u.isBanned);
	};

	// Вычисляем статус бана для каждого пользователя на фронтенде (на случай если бэкенд не вернул isBanned)
	const usersWithBanStatus = users.map(u => {
		if (u.isBanned !== undefined) {
			return u; // Бэкенд уже вернул isBanned
		}
		// Вычисляем на фронтенде, если бэкенд не вернул
		// Логика: bannedUntil === null → постоянный бан
		// bannedUntil !== null && bannedUntil !== undefined && bannedUntil > now → временный бан, который еще активен
		// bannedUntil === undefined → не забанен
		const now = new Date();
		const bannedUntil = u.bannedUntil;
		let isBanned = false;
		
		if (bannedUntil !== undefined) {
			if (bannedUntil === null) {
				// Постоянный бан
				isBanned = true;
			} else {
				// Временный бан - проверяем, не истек ли он
				const banDate = new Date(bannedUntil);
				isBanned = banDate > now;
			}
		}
		
		return { ...u, isBanned };
	});

	const bannedUsers = usersWithBanStatus.filter(u => {
		// Проверяем isBanned или вычисляем на основе bannedUntil
		if (u.isBanned !== undefined) {
			return u.isBanned;
		}
		const now = new Date();
		const bannedUntil = u.bannedUntil;
		
		if (bannedUntil !== undefined) {
			if (bannedUntil === null) {
				// Постоянный бан
				return true;
			} else {
				// Временный бан
				const banDate = new Date(bannedUntil);
				return banDate > now;
			}
		}
		return false; // Не забанен
	});
	
	const activeUsers = usersWithBanStatus.filter(u => {
		if (u.isBanned !== undefined) {
			return !u.isBanned;
		}
		const now = new Date();
		const bannedUntil = u.bannedUntil;
		
		if (bannedUntil !== undefined) {
			if (bannedUntil === null) {
				// Постоянный бан
				return false;
			} else {
				// Временный бан
				const banDate = new Date(bannedUntil);
				return banDate <= now; // Истек
			}
		}
		return true; // Не забанен
	});

	// Фильтруем пользователей в зависимости от выбранного типа списка
	const getFilteredUsers = () => {
		switch (listType) {
			case 'banned':
				return bannedUsers;
			case 'active':
				return activeUsers;
			default:
				return usersWithBanStatus;
		}
	};

	const filteredUsers = getFilteredUsers();

	return (
		<div className="max-w-7xl mx-auto space-y-3 sm:space-y-4 md:space-y-6">
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4">
				<div>
					<h1 className="text-xl sm:text-2xl font-semibold text-white">{t('admin.bans.title')}</h1>
					<p className="text-gray-400 text-xs sm:text-sm mt-1">{t('admin.bans.description')}</p>
				</div>
			</div>

			{/* Search */}
			<div className="bg-gray-900 rounded-lg border border-gray-800 p-3 sm:p-4">
				<input
					type="text"
					value={searchQuery}
					onChange={(e) => setSearchQuery(e.target.value)}
					placeholder={t('admin.bans.searchPlaceholder')}
					className="w-full px-3 sm:px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-red-500 text-sm sm:text-base"
				/>
			</div>

			{/* Ban Form - скрыта для списка заблокированных */}
			{listType !== 'banned' && (
				<div className="bg-gray-900 rounded-lg border border-gray-800 p-3 sm:p-4 md:p-6 space-y-3 sm:space-y-4">
					<h3 className="text-base sm:text-lg font-semibold text-white">{t('admin.bans.banUser')}</h3>
					<div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
						<div>
						<label className="block text-xs sm:text-sm font-medium text-gray-300 mb-2">
							{t('admin.bans.banDays')}
						</label>
						<input
							type="number"
							value={banDays}
							onChange={(e) => setBanDays(e.target.value)}
							placeholder={t('admin.bans.banDaysPlaceholder')}
							className="w-full px-3 sm:px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-red-500 text-sm sm:text-base"
							min="1"
							disabled={isPermanent}
						/>
						</div>
						<div className="flex items-end">
						<label className="flex items-center gap-2 text-xs sm:text-sm text-gray-300 cursor-pointer">
							<input
								type="checkbox"
								checked={isPermanent}
								onChange={(e) => setIsPermanent(e.target.checked)}
								className="w-4 h-4 text-red-600 bg-gray-800 border-gray-700 rounded focus:ring-red-500"
							/>
							{t('admin.bans.isPermanent')}
						</label>
						</div>
						<div>
						<label className="block text-xs sm:text-sm font-medium text-gray-300 mb-2">
							{t('admin.bans.banReason')}
						</label>
						<input
							type="text"
							value={banReason}
							onChange={(e) => setBanReason(e.target.value)}
							placeholder={t('admin.bans.banReasonPlaceholder')}
							className="w-full px-3 sm:px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-red-500 text-sm sm:text-base"
						/>
						</div>
					</div>
					<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
						<div className="text-xs sm:text-sm text-gray-400">
						{listType === 'active' ? (
							<span>{t('admin.bans.activeCount', { count: activeUsers.length })}</span>
						) : (
							<>
								{getSelectedUnbannedUsers().length > 0 && (
									<span>{t('admin.bans.banSelected', { count: getSelectedUnbannedUsers().length })}</span>
								)}
								{getSelectedBannedUsers().length > 0 && (
									<span className="ml-2">{t('admin.bans.unbanSelected', { count: getSelectedBannedUsers().length })}</span>
								)}
							</>
						)}
						</div>
						<div className="flex gap-2">
							{listType === 'all' && (
								<button
									onClick={() => setShowUnbanDialog(true)}
									disabled={getSelectedBannedUsers().length === 0}
									className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm sm:text-base"
								>
									<LockOpenIcon className="w-4 h-4 inline mr-2" />
									{t('admin.bans.unbanUser')}
								</button>
							)}
							<button
								onClick={() => setShowBanDialog(true)}
								disabled={getSelectedUnbannedUsers().length === 0 || (!isPermanent && (!banDays || parseInt(banDays) <= 0))}
								className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm sm:text-base"
							>
								<NoSymbolIcon className="w-4 h-4 inline mr-2" />
								{t('admin.bans.banUser')}
							</button>
						</div>
					</div>
				</div>
			)}

			{/* List Type Selector */}
			<div className="flex gap-2 bg-gray-900 rounded-lg border border-gray-800 p-2">
				<button
					onClick={() => {
						setListType('all');
						setSelectedUsers(new Set());
					}}
					className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
						listType === 'all'
							? 'bg-blue-600 text-white'
							: 'bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700'
					}`}
				>
					{t('admin.bans.allUsers')}
				</button>
				<button
					onClick={() => {
						setListType('active');
						setSelectedUsers(new Set());
					}}
					className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
						listType === 'active'
							? 'bg-green-600 text-white'
							: 'bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700'
					}`}
				>
					{t('admin.bans.activeUsers')}
				</button>
				<button
					onClick={() => {
						setListType('banned');
						setSelectedUsers(new Set());
					}}
					className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
						listType === 'banned'
							? 'bg-red-600 text-white'
							: 'bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700'
					}`}
				>
					{t('admin.bans.bannedUsers')}
				</button>
			</div>

			{/* Users List */}
			<h2 className="text-lg sm:text-xl font-semibold text-white">{t('admin.bans.usersList')}</h2>
			<div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
				{loading && filteredUsers.length === 0 ? (
					<div className="flex items-center justify-center py-8 sm:py-12">
						<div className="animate-spin rounded-full h-6 w-6 sm:h-8 sm:w-8 border-2 border-red-500 border-t-transparent"></div>
					</div>
				) : (
					<>
						{/* Mobile Cards View */}
						<div className="md:hidden divide-y divide-gray-800">
							{listType !== 'banned' && (
								<div className="p-3 border-b border-gray-700 bg-gray-800/50">
									<input
										type="checkbox"
										checked={selectedUsers.size === filteredUsers.length && filteredUsers.length > 0}
										onChange={handleSelectAll}
										className="w-4 h-4 text-red-600 bg-gray-800 border-gray-700 rounded focus:ring-red-500"
										title={t('admin.bans.selectAll')}
									/>
									<span className="ml-2 text-xs text-gray-400">{t('admin.bans.selectAll')}</span>
								</div>
							)}
							{filteredUsers.map((user) => (
								<div key={user.id} className="p-3 hover:bg-gray-800/50">
									<div className="flex items-start gap-3">
										{listType !== 'banned' && (
											<input
												type="checkbox"
												checked={selectedUsers.has(user.id)}
												onChange={() => handleSelectUser(user.id)}
												className="w-4 h-4 text-red-600 bg-gray-800 border-gray-700 rounded focus:ring-red-500 mt-1 flex-shrink-0"
											/>
										)}
										<div className="flex-1 min-w-0">
											<div className="flex items-center gap-2 mb-1">
												<div className="font-semibold text-sm text-white">{user.username}</div>
												{user.isBanned && (
													<span className="px-2 py-0.5 bg-red-900/50 border border-red-700 rounded text-xs text-red-300">
														{user.bannedUntil === null ? t('admin.bans.permanent') : t('admin.bans.banned')}
													</span>
												)}
											</div>
											<div className="text-xs text-gray-400 mb-1 break-words">{user.email}</div>
											{user.isBanned && user.bannedUntil && (
												<div className="text-xs text-red-400 mb-1">
													{t('admin.bans.bannedUntil')}: {new Date(user.bannedUntil).toLocaleString()}
												</div>
											)}
											{user.isBanned && user.banReason && (
												<div className="text-xs text-gray-500 mb-1">
													{t('admin.bans.reason')}: {user.banReason}
												</div>
											)}
											<div className="flex items-center justify-between mt-2">
												<div>
													<span className="text-xs text-gray-400">{t('admin.bans.balance')}: </span>
													<span className="text-sm font-medium text-gray-300">{user.pointsBalance}</span>
												</div>
												<div className="text-xs text-gray-400">
													{new Date(user.createdAt).toLocaleDateString()}
												</div>
											</div>
										</div>
										{listType === 'banned' && (
											<button
												onClick={async () => {
													if (confirm(t('admin.bans.confirmUnbanMessage', { count: 1 }))) {
														setBanProcessing(true);
														try {
															const response = await fetch(`${apiBaseUrl}/api/admin/users/unban`, {
																method: 'POST',
																headers: { 'Content-Type': 'application/json' },
																credentials: 'include',
																body: JSON.stringify({ userIds: [user.id] }),
															});
															if (response.ok) {
																alert(t('admin.bans.unbanSuccess'));
																loadUsers(true);
															} else {
																const errorData = await response.json();
																alert(t('admin.bans.unbanError', { error: errorData.error || t('admin.bans.connectionError') }));
															}
														} catch (error) {
															alert(t('admin.bans.connectionError'));
														} finally {
															setBanProcessing(false);
														}
													}
												}}
												disabled={banProcessing}
												className="px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-xs flex-shrink-0"
											>
												<LockOpenIcon className="w-4 h-4 inline mr-1" />
												{t('admin.bans.unbanUser')}
											</button>
										)}
									</div>
								</div>
							))}
						</div>

						{/* Desktop Table View */}
						<div className="hidden md:block overflow-x-auto">
							<table className="w-full">
								<thead className="bg-gray-800 border-b border-gray-700">
									<tr>
										{listType !== 'banned' && (
											<th className="px-4 py-3 text-left">
												<input
													type="checkbox"
													checked={selectedUsers.size === filteredUsers.length && filteredUsers.length > 0}
													onChange={handleSelectAll}
													className="w-4 h-4 text-red-600 bg-gray-800 border-gray-700 rounded focus:ring-red-500"
													title={t('admin.bans.selectAll')}
												/>
											</th>
										)}
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.bans.username')}</th>
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.bans.email')}</th>
										{listType === 'banned' && (
											<>
												<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.bans.status')}</th>
												<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.bans.bannedUntil')}</th>
												<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.bans.reason')}</th>
											</>
										)}
										{listType !== 'banned' && (
											<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.bans.status')}</th>
										)}
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.bans.balance')}</th>
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.bans.registrationDate')}</th>
										{listType === 'banned' && (
											<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.bans.actions')}</th>
										)}
									</tr>
								</thead>
								<tbody className="divide-y divide-gray-800">
									{filteredUsers.map((user) => (
										<tr key={user.id} className="hover:bg-gray-800/50">
											{listType !== 'banned' && (
												<td className="px-4 py-3">
													<input
														type="checkbox"
														checked={selectedUsers.has(user.id)}
														onChange={() => handleSelectUser(user.id)}
														className="w-4 h-4 text-red-600 bg-gray-800 border-gray-700 rounded focus:ring-red-500"
													/>
												</td>
											)}
											<td className="px-4 py-3 text-sm text-gray-300">{user.username}</td>
											<td className="px-4 py-3 text-sm text-gray-300">{user.email}</td>
											{listType === 'banned' ? (
												<>
													<td className="px-4 py-3 text-sm">
														<span className="px-2 py-1 bg-red-900/50 border border-red-700 rounded text-xs text-red-300">
															{user.bannedUntil === null ? t('admin.bans.permanent') : t('admin.bans.banned')}
														</span>
													</td>
													<td className="px-4 py-3 text-sm text-gray-300">
														{user.bannedUntil ? new Date(user.bannedUntil).toLocaleString() : t('admin.bans.permanent')}
													</td>
													<td className="px-4 py-3 text-sm text-gray-400">{user.banReason || '-'}</td>
													<td className="px-4 py-3 text-sm">
														<button
															onClick={async () => {
																if (confirm(t('admin.bans.confirmUnbanMessage', { count: 1 }))) {
																	setBanProcessing(true);
																	try {
																		const response = await fetch(`${apiBaseUrl}/api/admin/users/unban`, {
																			method: 'POST',
																			headers: { 'Content-Type': 'application/json' },
																			credentials: 'include',
																			body: JSON.stringify({ userIds: [user.id] }),
																		});
																		if (response.ok) {
																			alert(t('admin.bans.unbanSuccess'));
																			loadUsers(true);
																		} else {
																			const errorData = await response.json();
																			alert(t('admin.bans.unbanError', { error: errorData.error || t('admin.bans.connectionError') }));
																		}
																	} catch (error) {
																		alert(t('admin.bans.connectionError'));
																	} finally {
																		setBanProcessing(false);
																	}
																}
															}}
															disabled={banProcessing}
															className="px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-xs"
														>
															<LockOpenIcon className="w-4 h-4 inline mr-1" />
															{t('admin.bans.unbanUser')}
														</button>
													</td>
												</>
											) : (
												<td className="px-4 py-3 text-sm">
													{user.isBanned ? (
														<div>
															<span className="px-2 py-1 bg-red-900/50 border border-red-700 rounded text-xs text-red-300">
																{user.bannedUntil === null ? t('admin.bans.permanent') : t('admin.bans.banned')}
															</span>
															{user.bannedUntil && (
																<div className="text-xs text-red-400 mt-1">
																	{t('admin.bans.bannedUntil')}: {new Date(user.bannedUntil).toLocaleDateString()}
																</div>
															)}
															{user.banReason && (
																<div className="text-xs text-gray-500 mt-1">
																	{t('admin.bans.reason')}: {user.banReason}
																</div>
															)}
														</div>
													) : (
														<span className="text-gray-500 text-xs">{t('admin.bans.active')}</span>
													)}
												</td>
											)}
											<td className="px-4 py-3 text-sm text-gray-300 font-medium">{user.pointsBalance}</td>
											<td className="px-4 py-3 text-sm text-gray-400">
												{new Date(user.createdAt).toLocaleDateString()}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>

						{filteredUsers.length === 0 && !loading && (
							<div className="text-center py-8 sm:py-12 text-gray-400 text-sm sm:text-base">
								{t('admin.bans.noUsers')}
							</div>
						)}

						{loadingMore && (
							<div className="flex items-center justify-center py-6">
								<div className="animate-spin rounded-full h-6 w-6 border-2 border-red-500 border-t-transparent"></div>
							</div>
						)}

						{!searchQuery && listType === 'all' && <div ref={observerTarget} className="h-20" />}
					</>
				)}
			</div>

			{/* Ban Confirmation Dialog */}
			{showBanDialog && (
				<div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-4">
					<div className="bg-gray-900 rounded-lg border border-gray-800 p-4 sm:p-6 max-w-md w-full">
						<h2 className="text-lg sm:text-xl font-semibold text-white mb-3 sm:mb-4">{t('admin.bans.confirmBan')}</h2>
						<p className="text-sm sm:text-base text-gray-300 mb-4 sm:mb-6">
							{t('admin.bans.confirmBanMessage', { count: getSelectedUnbannedUsers().length })}
						</p>
						{banReason && (
							<p className="text-sm text-gray-400 mb-4">
								{t('admin.bans.messageLabel', { message: banReason })}
							</p>
						)}
						<div className="flex gap-2 sm:gap-3 justify-end">
							<button
								onClick={() => setShowBanDialog(false)}
								disabled={banProcessing}
								className="px-3 sm:px-4 py-2 bg-gray-800 text-gray-300 rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50 text-sm sm:text-base"
							>
								{t('common.cancel')}
							</button>
							<button
								onClick={handleBan}
								disabled={banProcessing}
								className="px-3 sm:px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 text-sm sm:text-base"
							>
								{banProcessing ? t('common.loading') : t('admin.bans.banUser')}
							</button>
						</div>
					</div>
				</div>
			)}

			{/* Unban Confirmation Dialog */}
			{showUnbanDialog && (
				<div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-4">
					<div className="bg-gray-900 rounded-lg border border-gray-800 p-4 sm:p-6 max-w-md w-full">
						<h2 className="text-lg sm:text-xl font-semibold text-white mb-3 sm:mb-4">{t('admin.bans.confirmUnban')}</h2>
						<p className="text-sm sm:text-base text-gray-300 mb-4 sm:mb-6">
							{t('admin.bans.confirmUnbanMessage', { count: getSelectedBannedUsers().length })}
						</p>
						<div className="flex gap-2 sm:gap-3 justify-end">
							<button
								onClick={() => setShowUnbanDialog(false)}
								disabled={banProcessing}
								className="px-3 sm:px-4 py-2 bg-gray-800 text-gray-300 rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50 text-sm sm:text-base"
							>
								{t('common.cancel')}
							</button>
							<button
								onClick={handleUnban}
								disabled={banProcessing}
								className="px-3 sm:px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 text-sm sm:text-base"
							>
								{banProcessing ? t('common.loading') : t('admin.bans.unbanUser')}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

