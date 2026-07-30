'use client';

import { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ChartBarIcon, UserIcon, FilmIcon, MagnifyingGlassIcon, DocumentTextIcon, CubeIcon, Bars3Icon, XMarkIcon, CursorArrowRaysIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@/shared/hooks/useTranslation';

type TranslateFunction = ReturnType<typeof useTranslation>['t'];

const getNavItems = (t: TranslateFunction) => [
	{ path: '/dashboard', label: t('dashboard.nav.overview'), icon: ChartBarIcon },
	{ path: '/dashboard/clicks', label: t('dashboard.nav.clicks'), icon: CursorArrowRaysIcon },
	{ path: '/dashboard/pages', label: t('dashboard.nav.pages'), icon: DocumentTextIcon },
	{ path: '/dashboard/posts', label: t('dashboard.nav.posts'), icon: FilmIcon },
	{ path: '/dashboard/products', label: t('dashboard.nav.products'), icon: CubeIcon },
	{ path: '/dashboard/users', label: t('dashboard.nav.users'), icon: UserIcon },
	{ path: '/dashboard/content', label: t('dashboard.nav.content'), icon: FilmIcon },
	{ path: '/dashboard/search', label: t('dashboard.nav.search'), icon: MagnifyingGlassIcon },
];

export function DashboardNav() {
	const { t } = useTranslation();
	const pathname = usePathname();
	const router = useRouter();
	const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
	const [, forceUpdate] = useState(0);
	const navItems = getNavItems(t);

	// Проверяем авторизацию напрямую при каждом рендере
	const isAuthenticated = typeof window !== 'undefined' && !!sessionStorage.getItem('analytics_credentials');

	// Принудительно обновляем компонент при изменении pathname или при событии auth-update
	useEffect(() => {
		const handleAuthUpdate = () => {
			forceUpdate((prev) => prev + 1);
		};

		window.addEventListener('auth-update', handleAuthUpdate);
		window.addEventListener('storage', handleAuthUpdate);

		return () => {
			window.removeEventListener('auth-update', handleAuthUpdate);
			window.removeEventListener('storage', handleAuthUpdate);
		};
	}, [pathname]);

	const handleNavClick = (path: string) => {
		const credentials = sessionStorage.getItem('analytics_credentials');
		if (!credentials) {
			router.push('/dashboard');
			return;
		}
		setIsMobileMenuOpen(false);
		router.push(path);
	};

	return (
		<nav className="border-b border-gray-800 bg-gray-900 sticky top-0 z-50">
			<div className="max-w-7xl mx-auto px-4">
				<div className="flex items-center justify-between h-16">
					<h1 className="text-xl font-semibold text-white">{t('dashboard.analytics')}</h1>
					
					{/* Desktop Menu */}
					<div className="hidden md:flex gap-1">
						{navItems.map((item) => {
							const Icon = item.icon;
							const isActive = pathname === item.path || (item.path !== '/dashboard' && pathname?.startsWith(item.path));
							return (
								<button
									key={item.path}
									onClick={() => handleNavClick(item.path)}
									disabled={!isAuthenticated}
									className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
										isActive
											? 'bg-gray-800 text-white'
											: isAuthenticated
											? 'text-gray-400 hover:text-white hover:bg-gray-800'
											: 'text-gray-600 cursor-not-allowed'
									}`}
								>
									<Icon className="w-4 h-4" />
									<span>{item.label}</span>
								</button>
							);
						})}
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
								const isActive = pathname === item.path || (item.path !== '/dashboard' && pathname?.startsWith(item.path));
								return (
									<button
										key={item.path}
										onClick={() => handleNavClick(item.path)}
										disabled={!isAuthenticated}
										className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
											isActive
												? 'bg-gray-800 text-white'
												: isAuthenticated
												? 'text-gray-400 hover:text-white hover:bg-gray-800'
												: 'text-gray-600 cursor-not-allowed'
										}`}
									>
										<Icon className="w-5 h-5" />
										<span>{item.label}</span>
									</button>
								);
							})}
						</div>
					</div>
				)}
			</div>
		</nav>
	);
}
