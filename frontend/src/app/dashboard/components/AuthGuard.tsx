'use client';

import { useEffect, useState, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';

interface AuthGuardProps {
	children: ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
	const router = useRouter();
	const [isAuthenticated, setIsAuthenticated] = useState(false);
	const [loading, setLoading] = useState(true);
	const apiBaseUrl = getApiBaseUrl();

	useEffect(() => {
		checkAuth();
	}, []);

	const checkAuth = async () => {
		const credentials = sessionStorage.getItem('analytics_credentials');
		if (!credentials) {
			router.push('/dashboard');
			return;
		}

		try {
			const response = await fetch(`${apiBaseUrl}/api/analytics/stats?period=7d`, {
				headers: { Authorization: `Basic ${credentials}` },
			});

			if (response.ok) {
				setIsAuthenticated(true);
			} else {
				sessionStorage.removeItem('analytics_session');
				sessionStorage.removeItem('analytics_credentials');
				router.push('/dashboard');
			}
		} catch (error) {
			sessionStorage.removeItem('analytics_session');
			sessionStorage.removeItem('analytics_credentials');
			router.push('/dashboard');
		} finally {
			setLoading(false);
		}
	};

	if (loading) {
		return (
			<div className="min-h-screen bg-gray-950 flex items-center justify-center">
				<div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent"></div>
			</div>
		);
	}

	if (!isAuthenticated) {
		return null;
	}

	return <>{children}</>;
}

