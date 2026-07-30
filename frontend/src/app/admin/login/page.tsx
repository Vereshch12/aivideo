'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { LockClosedIcon } from '@heroicons/react/24/outline';

export default function AdminLoginPage() {
	const router = useRouter();
	const { t } = useTranslation();
	const [password, setPassword] = useState('');
	const [error, setError] = useState('');
	const [loading, setLoading] = useState(false);
	const apiBaseUrl = getApiBaseUrl();

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError('');
		setLoading(true);

		try {
			const response = await fetch(`${apiBaseUrl}/api/admin/login`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
				},
				credentials: 'include',
				body: JSON.stringify({ password }),
			});

			const data = await response.json();

			if (response.ok && data.success) {
				router.push('/admin');
			} else {
				setError(data.error || t('admin.login.invalidPassword'));
			}
		} catch (error: any) {
			setError(t('admin.login.connectionError'));
		} finally {
			setLoading(false);
		}
	};

	return (
		<div className="min-h-screen bg-gray-950 flex items-center justify-center px-3 sm:px-4 py-4">
			<div className="w-full max-w-md">
				<div className="bg-gray-900 rounded-lg shadow-xl p-4 sm:p-6 md:p-8 border border-gray-800">
					<div className="flex items-center justify-center mb-4 sm:mb-6">
						<div className="bg-blue-600 p-2 sm:p-3 rounded-full">
							<LockClosedIcon className="w-6 h-6 sm:w-8 sm:h-8 text-white" />
						</div>
					</div>
					<h1 className="text-xl sm:text-2xl font-bold text-white text-center mb-2">{t('admin.login.title')}</h1>
					<p className="text-gray-400 text-center mb-6 sm:mb-8 text-sm sm:text-base">{t('admin.login.enterPassword')}</p>

					<form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
						<div>
							<label htmlFor="password" className="block text-sm font-medium text-gray-300 mb-2">
								{t('admin.login.password')}
							</label>
							<input
								id="password"
								type="password"
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm sm:text-base"
								placeholder={t('admin.login.passwordPlaceholder')}
								required
								autoFocus
							/>
						</div>

						{error && (
							<div className="bg-red-900/50 border border-red-700 text-red-200 px-3 sm:px-4 py-2 sm:py-3 rounded-lg text-xs sm:text-sm">
								{error}
							</div>
						)}

						<button
							type="submit"
							disabled={loading || !password}
							className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 sm:py-3 px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm sm:text-base"
						>
							{loading ? t('admin.login.loggingIn') : t('admin.login.login')}
						</button>
					</form>
				</div>
			</div>
		</div>
	);
}

