'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { CurrencyDollarIcon, CheckIcon } from '@heroicons/react/24/outline';

interface User {
	id: string;
	username: string;
	email: string;
	pointsBalance: number;
	createdAt: string;
	isActive: boolean;
}

export default function AdminPointsPage() {
	const router = useRouter();
	const { t } = useTranslation();
	const [users, setUsers] = useState<User[]>([]);
	const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);
	const [hasMore, setHasMore] = useState(true);
	const [offset, setOffset] = useState(0);
	const [amount, setAmount] = useState('');
	const [message, setMessage] = useState('');
	const [showConfirmDialog, setShowConfirmDialog] = useState(false);
	const [processing, setProcessing] = useState(false);
	const [searchQuery, setSearchQuery] = useState('');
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
			{ threshold: 0.1, rootMargin: '100px' } // Добавляем отступ для более раннего срабатывания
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

	const handleConfirmAddPoints = async () => {
		if (selectedUsers.size === 0 || !amount || parseFloat(amount) <= 0) {
			return;
		}

		setProcessing(true);
		try {
			const response = await fetch(`${apiBaseUrl}/api/admin/users/points`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
				},
				credentials: 'include',
				body: JSON.stringify({
					userIds: Array.from(selectedUsers),
					amount: parseFloat(amount),
					message: message || 'Admin bonus',
				}),
			});

			if (response.ok) {
				const data = await response.json();
				// Обновляем балансы пользователей
				setUsers(users.map(user => {
					if (selectedUsers.has(user.id)) {
						return { ...user, pointsBalance: user.pointsBalance + parseFloat(amount) };
					}
					return user;
				}));
				setSelectedUsers(new Set());
				setAmount('');
				setMessage('');
				setShowConfirmDialog(false);
				alert(t('admin.points.awardSuccess'));
			} else {
				const errorData = await response.json();
				alert(t('admin.points.awardError', { error: errorData.error || t('admin.points.connectionError') }));
			}
		} catch (error) {
			alert(t('admin.points.connectionError'));
		} finally {
			setProcessing(false);
		}
	};

	return (
		<div className="max-w-7xl mx-auto space-y-3 sm:space-y-4 md:space-y-6">
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4">
				<div>
					<h1 className="text-xl sm:text-2xl font-semibold text-white">{t('admin.points.title')}</h1>
					<p className="text-gray-400 text-xs sm:text-sm mt-1">{t('admin.points.description')}</p>
				</div>
			</div>

			{/* Form */}
			<div className="bg-gray-900 rounded-lg border border-gray-800 p-3 sm:p-4 md:p-6 space-y-3 sm:space-y-4">
				<div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
					<div>
						<label className="block text-xs sm:text-sm font-medium text-gray-300 mb-2">
							{t('admin.points.pointsAmount')}
						</label>
						<input
							type="number"
							value={amount}
							onChange={(e) => setAmount(e.target.value)}
							placeholder={t('admin.points.amountPlaceholder')}
							className="w-full px-3 sm:px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm sm:text-base"
							min="1"
						/>
					</div>
					<div>
						<label className="block text-xs sm:text-sm font-medium text-gray-300 mb-2">
							{t('admin.points.transactionMessage')}
						</label>
						<input
							type="text"
							value={message}
							onChange={(e) => setMessage(e.target.value)}
							placeholder={t('admin.points.messagePlaceholder')}
							className="w-full px-3 sm:px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm sm:text-base"
						/>
					</div>
				</div>
				<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
					<div className="text-xs sm:text-sm text-gray-400">
						{t('admin.points.awardToSelected', { count: selectedUsers.size, amount: amount || 0 })}
					</div>
					<button
						onClick={() => setShowConfirmDialog(true)}
						disabled={selectedUsers.size === 0 || !amount || parseFloat(amount) <= 0}
						className="w-full sm:w-auto px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm sm:text-base"
					>
						{t('admin.points.awardPoints')}
					</button>
				</div>
			</div>

			{/* Users List */}
			<h2 className="text-lg sm:text-xl font-semibold text-white">{t('admin.points.usersList')}</h2>
			<div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
				{loading && users.length === 0 ? (
					<div className="flex items-center justify-center py-8 sm:py-12">
						<div className="animate-spin rounded-full h-6 w-6 sm:h-8 sm:w-8 border-2 border-blue-500 border-t-transparent"></div>
					</div>
				) : (
					<>
						{/* Mobile Cards View */}
						<div className="md:hidden divide-y divide-gray-800">
							<div className="p-3 border-b border-gray-700 bg-gray-800/50">
								<input
									type="checkbox"
									checked={selectedUsers.size === users.length && users.length > 0}
									onChange={handleSelectAll}
									className="w-4 h-4 text-blue-600 bg-gray-800 border-gray-700 rounded focus:ring-blue-500"
									title={t('admin.points.selectAll')}
								/>
								<span className="ml-2 text-xs text-gray-400">{t('admin.points.selectAll')}</span>
							</div>
							{users.map((user) => (
								<div key={user.id} className="p-3 hover:bg-gray-800/50">
									<div className="flex items-start gap-3">
										<input
											type="checkbox"
											checked={selectedUsers.has(user.id)}
											onChange={() => handleSelectUser(user.id)}
											className="w-4 h-4 text-blue-600 bg-gray-800 border-gray-700 rounded focus:ring-blue-500 mt-1 flex-shrink-0"
										/>
										<div className="flex-1 min-w-0">
											<div className="font-semibold text-sm text-white mb-1">{user.username}</div>
											<div className="text-xs text-gray-400 mb-1 break-words">{user.email}</div>
											<div className="flex items-center justify-between mt-2">
												<div>
													<span className="text-xs text-gray-400">{t('admin.points.balance')}: </span>
													<span className="text-sm font-medium text-gray-300">{user.pointsBalance}</span>
												</div>
												<div className="text-xs text-gray-400">
													{new Date(user.createdAt).toLocaleDateString()}
												</div>
											</div>
										</div>
									</div>
								</div>
							))}
						</div>

						{/* Desktop Table View */}
						<div className="hidden md:block overflow-x-auto">
							<table className="w-full">
								<thead className="bg-gray-800 border-b border-gray-700">
									<tr>
										<th className="px-4 py-3 text-left">
											<input
												type="checkbox"
												checked={selectedUsers.size === users.length && users.length > 0}
												onChange={handleSelectAll}
												className="w-4 h-4 text-blue-600 bg-gray-800 border-gray-700 rounded focus:ring-blue-500"
												title={t('admin.points.selectAll')}
											/>
										</th>
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.points.username')}</th>
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.points.email')}</th>
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.points.balance')}</th>
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.points.registrationDate')}</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-gray-800">
									{users.map((user) => (
										<tr key={user.id} className="hover:bg-gray-800/50">
											<td className="px-4 py-3">
												<input
													type="checkbox"
													checked={selectedUsers.has(user.id)}
													onChange={() => handleSelectUser(user.id)}
													className="w-4 h-4 text-blue-600 bg-gray-800 border-gray-700 rounded focus:ring-blue-500"
												/>
											</td>
											<td className="px-4 py-3 text-sm text-gray-300">{user.username}</td>
											<td className="px-4 py-3 text-sm text-gray-300">{user.email}</td>
											<td className="px-4 py-3 text-sm text-gray-300 font-medium">{user.pointsBalance}</td>
											<td className="px-4 py-3 text-sm text-gray-400">
												{new Date(user.createdAt).toLocaleDateString()}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>

						{users.length === 0 && !loading && (
							<div className="text-center py-8 sm:py-12 text-gray-400 text-sm sm:text-base">
								{t('admin.points.noUsers')}
							</div>
						)}

						{loadingMore && (
							<div className="flex items-center justify-center py-6">
								<div className="animate-spin rounded-full h-6 w-6 border-2 border-blue-500 border-t-transparent"></div>
							</div>
						)}

						{!searchQuery && <div ref={observerTarget} className="h-20" />}
					</>
				)}
			</div>

			{/* Confirmation Dialog */}
			{showConfirmDialog && (
				<div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-4">
					<div className="bg-gray-900 rounded-lg border border-gray-800 p-4 sm:p-6 max-w-md w-full">
						<h2 className="text-lg sm:text-xl font-semibold text-white mb-3 sm:mb-4">{t('admin.points.confirmAward')}</h2>
						<p className="text-sm sm:text-base text-gray-300 mb-4 sm:mb-6">
							{t('admin.points.confirmMessage', { amount, count: selectedUsers.size })}
						</p>
						{message && (
							<p className="text-sm sm:text-base text-gray-300 mb-4 sm:mb-6">
								{t('admin.points.messageLabel', { message })}
							</p>
						)}
						<div className="flex flex-col sm:flex-row gap-2 sm:gap-3 justify-end">
							<button
								onClick={() => setShowConfirmDialog(false)}
								disabled={processing}
								className="w-full sm:w-auto px-3 sm:px-4 py-2 bg-gray-800 text-gray-300 rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50 text-sm sm:text-base"
							>
								{t('common.cancel')}
							</button>
							<button
								onClick={handleConfirmAddPoints}
								disabled={processing}
								className="w-full sm:w-auto px-3 sm:px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 text-sm sm:text-base"
							>
								{processing ? t('admin.points.awarding') : t('common.confirm')}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

