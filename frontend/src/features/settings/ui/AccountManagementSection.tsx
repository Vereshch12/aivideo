'use client';

import { useState } from 'react';
import { Button } from '@/shared/ui/button/button';
import toast from 'react-hot-toast';
import { 
	ArrowDownTrayIcon, 
	TrashIcon, 
	ClockIcon, 
	DevicePhoneMobileIcon 
} from '@heroicons/react/24/outline';

export function AccountManagementSection() {
	const [exporting, setExporting] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

	const handleExportData = async () => {
		setExporting(true);
		try {
			// Заглушка для экспорта данных
			await new Promise(resolve => setTimeout(resolve, 1000));
			toast.success('Data export feature coming soon');
		} catch (error: any) {
			toast.error('Failed to export data');
		} finally {
			setExporting(false);
		}
	};

	const handleDeleteAccount = async () => {
		setDeleting(true);
		try {
			// Заглушка для удаления аккаунта
			await new Promise(resolve => setTimeout(resolve, 1000));
			toast.error('Account deletion feature coming soon');
			setShowDeleteConfirm(false);
		} catch (error: any) {
			toast.error('Failed to delete account');
		} finally {
			setDeleting(false);
		}
	};

	return (
		<div className="bg-[var(--card-bg)] rounded-2xl p-6 border border-[var(--border-color)]">
			<h2 className="text-xl font-semibold text-[var(--foreground)] mb-6">Account Management</h2>
			
			<div className="space-y-4">
				<AccountActionItem
					icon={<ArrowDownTrayIcon className="w-5 h-5" />}
					title="Export Data"
					description="Download a copy of your account data"
					buttonText="Export"
					onClick={handleExportData}
					loading={exporting}
					comingSoon
				/>

				<AccountActionItem
					icon={<ClockIcon className="w-5 h-5" />}
					title="Activity History"
					description="View your account activity and login history"
					buttonText="View History"
					onClick={() => toast.success('Activity history coming soon')}
					comingSoon
				/>

				<AccountActionItem
					icon={<DevicePhoneMobileIcon className="w-5 h-5" />}
					title="Connected Devices"
					description="Manage devices that have access to your account"
					buttonText="Manage Devices"
					onClick={() => toast.success('Device management coming soon')}
					comingSoon
				/>

				<div className="pt-4 border-t border-[var(--border-color)]">
					{!showDeleteConfirm ? (
						<AccountActionItem
							icon={<TrashIcon className="w-5 h-5 text-red-500" />}
							title="Delete Account"
							description="Permanently delete your account and all associated data"
							buttonText="Delete Account"
							onClick={() => setShowDeleteConfirm(true)}
							variant="danger"
							comingSoon
						/>
					) : (
						<div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
							<h3 className="text-lg font-semibold text-red-600 dark:text-red-400 mb-2">
								Are you sure?
							</h3>
							<p className="text-sm text-red-700 dark:text-red-300 mb-4">
								This action cannot be undone. All your data, posts, and account information will be permanently deleted.
							</p>
							<div className="flex gap-3">
								<Button
									variant="outline"
									onClick={() => setShowDeleteConfirm(false)}
									disabled={deleting}
								>
									Cancel
								</Button>
								<Button
									variant="primary"
									onClick={handleDeleteAccount}
									disabled={deleting}
									isLoading={deleting}
									className="bg-red-600 hover:bg-red-700"
								>
									Yes, Delete My Account
								</Button>
							</div>
						</div>
					)}
				</div>
			</div>
		</div>
	);
}

function AccountActionItem({
	icon,
	title,
	description,
	buttonText,
	onClick,
	loading = false,
	variant = 'default',
	comingSoon = false,
}: {
	icon: React.ReactNode;
	title: string;
	description: string;
	buttonText: string;
	onClick: () => void;
	loading?: boolean;
	variant?: 'default' | 'danger';
	comingSoon?: boolean;
}) {
	return (
		<div className="flex items-center justify-between p-4 bg-[var(--background)] rounded-lg border border-[var(--border-color)]">
			<div className="flex items-center gap-4 flex-1">
				<div className={`p-2 rounded-lg ${
					variant === 'danger' 
						? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400' 
						: 'bg-[var(--card-bg)] text-[var(--foreground)]'
				}`}>
					{icon}
				</div>
				<div className="flex-1">
					<h3 className="font-medium text-[var(--foreground)]">{title}</h3>
					<p className="text-sm text-[var(--text-secondary)]">{description}</p>
					{comingSoon && (
						<p className="text-xs text-purple-500 mt-1 font-medium">Coming soon</p>
					)}
				</div>
			</div>
			<Button
				variant={variant === 'danger' ? 'outline' : 'outline'}
				onClick={onClick}
				disabled={loading || comingSoon}
				isLoading={loading}
				className={variant === 'danger' ? 'border-red-500 text-red-500 hover:bg-red-50' : ''}
			>
				{buttonText}
			</Button>
		</div>
	);
}
