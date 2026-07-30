'use client';

import { useTranslation } from '@/shared/hooks/useTranslation';
import { NoSymbolIcon } from '@heroicons/react/24/outline';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface BannedPageProps {
	bannedUntil?: string | null;
	isPermanent?: boolean;
	banReason?: string;
}

export function BannedPage({ bannedUntil, isPermanent, banReason }: BannedPageProps) {
	const { t } = useTranslation();
	const router = useRouter();
	const [timeRemaining, setTimeRemaining] = useState<string>('');

	useEffect(() => {
		if (isPermanent || !bannedUntil) {
			return;
		}

		const updateTimeRemaining = () => {
			const now = new Date();
			const banDate = new Date(bannedUntil);
			const diff = banDate.getTime() - now.getTime();

			if (diff <= 0) {
				// Бан истек, перезагружаем страницу
				window.location.reload();
				return;
			}

			const days = Math.floor(diff / (1000 * 60 * 60 * 24));
			const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
			const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
			const seconds = Math.floor((diff % (1000 * 60)) / 1000);

			if (days > 0) {
				setTimeRemaining(`${days} ${t('common.days')} ${hours} ${t('common.hours')}`);
			} else if (hours > 0) {
				setTimeRemaining(`${hours} ${t('common.hours')} ${minutes} ${t('common.minutes')}`);
			} else if (minutes > 0) {
				setTimeRemaining(`${minutes} ${t('common.minutes')} ${seconds} ${t('common.seconds')}`);
			} else {
				setTimeRemaining(`${seconds} ${t('common.seconds')}`);
			}
		};

		updateTimeRemaining();
		const interval = setInterval(updateTimeRemaining, 1000);

		return () => clearInterval(interval);
	}, [bannedUntil, isPermanent, t]);

	return (
		<div className="min-h-screen bg-gray-950 flex items-center justify-center px-4 py-8">
			<div className="max-w-md w-full bg-gray-900 rounded-lg border border-gray-800 p-6 sm:p-8 text-center">
				<div className="flex justify-center mb-6">
					<div className="bg-red-900/50 p-4 rounded-full">
						<NoSymbolIcon className="w-12 h-12 text-red-400" />
					</div>
				</div>
				
				<h1 className="text-2xl sm:text-3xl font-bold text-white mb-4">
					{t('auth.banned.title')}
				</h1>
				
				<p className="text-gray-300 mb-6 text-sm sm:text-base">
					{isPermanent 
						? t('auth.banned.permanent')
						: t('auth.banned.temporary', { date: bannedUntil ? new Date(bannedUntil).toLocaleString() : '' })
					}
				</p>

				{!isPermanent && bannedUntil && timeRemaining && (
					<div className="bg-gray-800 rounded-lg p-4 mb-6">
						<p className="text-gray-400 text-sm mb-2">{t('auth.banned.timeRemaining')}</p>
						<p className="text-xl font-semibold text-white">{timeRemaining}</p>
					</div>
				)}

				{banReason && (
					<div className="bg-gray-800 rounded-lg p-4 mb-6 text-left">
						<p className="text-gray-400 text-sm mb-2">{t('auth.banned.reason')}</p>
						<p className="text-gray-300 text-sm sm:text-base">{banReason}</p>
					</div>
				)}

				<button
					onClick={() => router.push('/login')}
					className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg transition-colors text-sm sm:text-base"
				>
					{t('common.back')}
				</button>
			</div>
		</div>
	);
}

