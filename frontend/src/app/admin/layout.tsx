'use client';

import { ReactNode, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { 
	ShieldCheckIcon, 
	TrashIcon, 
	CurrencyDollarIcon, 
	SparklesIcon,
	ArrowRightOnRectangleIcon,
	Bars3Icon,
	XMarkIcon,
	NoSymbolIcon
} from '@heroicons/react/24/outline';

export default function AdminLayout({ children }: { children: ReactNode }) {
	const router = useRouter();
	const pathname = usePathname();
	const { t } = useTranslation();
	const [isAuthenticated, setIsAuthenticated] = useState(false);
	const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
	const apiBaseUrl = getApiBaseUrl();

	// Если это страница логина, не применяем layout
	const isLoginPage = pathname === '/admin/login';

	useEffect(() => {
		// На странице логина не проверяем авторизацию
		if (isLoginPage) {
			return;
		}

		// Проверяем авторизацию
		const checkAuth = async () => {
			try {
				const response = await fetch(`${apiBaseUrl}/api/admin/users?limit=1`, {
					credentials: 'include',
				});
				if (response.ok) {
					setIsAuthenticated(true);
				} else if (response.status === 401) {
					router.push('/admin/login');
				}
			} catch (error) {
				router.push('/admin/login');
			}
		};
		checkAuth();
	}, [apiBaseUrl, router, isLoginPage]);

	// Если это страница логина, не применяем layout
	if (isLoginPage) {
		return <>{children}</>;
	}

	const handleLogout = async () => {
		try {
			await fetch(`${apiBaseUrl}/api/admin/logout`, {
				method: 'POST',
				credentials: 'include',
			});
			router.push('/admin/login');
		} catch (error) {
			router.push('/admin/login');
		}
	};

	const navItems = [
		{ path: '/admin', label: t('admin.nav.moderation'), icon: TrashIcon },
		{ path: '/admin/points', label: t('admin.nav.pointsManagement'), icon: CurrencyDollarIcon },
		{ path: '/admin/bans', label: t('admin.nav.userManagement'), icon: NoSymbolIcon },
		{ path: '/admin/generation', label: t('admin.nav.autoGeneration'), icon: SparklesIcon },
	];

	if (!isAuthenticated) {
		return <div className="min-h-screen bg-gray-950 flex items-center justify-center">
			<div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent"></div>
		</div>;
	}

	return (
		<div className="min-h-screen bg-gray-950 text-gray-100">
			<nav className="border-b border-gray-800 bg-gray-900 sticky top-0 z-50">
				<div className="max-w-7xl mx-auto px-4">
					<div className="flex items-center justify-between h-16">
					<div className="flex items-center gap-2 sm:gap-3">
						<ShieldCheckIcon className="w-5 h-5 sm:w-6 sm:h-6 text-blue-500" />
						<h1 className="text-lg sm:text-xl font-semibold text-white">{t('admin.title')}</h1>
					</div>
						
						{/* Desktop Menu */}
						<div className="hidden md:flex gap-1">
							{navItems.map((item) => {
								const Icon = item.icon;
								const isActive = pathname === item.path;
								return (
									<button
										key={item.path}
										onClick={() => router.push(item.path)}
										className={`flex items-center gap-2 px-2 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
											isActive
												? 'bg-gray-800 text-white'
												: 'text-gray-400 hover:text-white hover:bg-gray-800'
										}`}
									>
										<Icon className="w-4 h-4" />
										<span>{item.label}</span>
									</button>
								);
							})}
						</div>

						<div className="hidden md:flex items-center gap-2">
							<button
								onClick={handleLogout}
								className="flex items-center gap-2 px-2 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-medium text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
							>
								<ArrowRightOnRectangleIcon className="w-4 h-4" />
								<span>{t('admin.nav.logout')}</span>
							</button>
						</div>

						{/* Mobile Menu Button */}
						<button
							onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
							className="md:hidden p-2 text-gray-400 hover:text-white"
						>
							{isMobileMenuOpen ? <XMarkIcon className="w-6 h-6" /> : <Bars3Icon className="w-6 h-6" />}
						</button>
					</div>

					{/* Mobile Menu */}
					{isMobileMenuOpen && (
						<div className="md:hidden border-t border-gray-800 py-2">
							<div className="flex flex-col gap-1">
								{navItems.map((item) => {
									const Icon = item.icon;
									const isActive = pathname === item.path;
									return (
										<button
											key={item.path}
											onClick={() => {
												router.push(item.path);
												setIsMobileMenuOpen(false);
											}}
											className={`flex items-center gap-3 px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg text-sm font-medium transition-colors ${
												isActive
													? 'bg-gray-800 text-white'
													: 'text-gray-400 hover:text-white hover:bg-gray-800'
											}`}
										>
											<Icon className="w-5 h-5" />
											<span>{item.label}</span>
										</button>
									);
								})}
								<button
									onClick={handleLogout}
									className="flex items-center gap-3 px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg text-sm font-medium text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
								>
									<ArrowRightOnRectangleIcon className="w-5 h-5" />
									<span>{t('admin.nav.logout')}</span>
								</button>
							</div>
						</div>
					)}
				</div>
			</nav>
			<main className="p-2 sm:p-3 md:p-4 lg:p-6">{children}</main>
		</div>
	);
}

