'use client';

import { ReactNode } from 'react';
import { DashboardNav } from './components/DashboardNav';

export default function DashboardLayout({ children }: { children: ReactNode }) {
	return (
		<div className="min-h-screen bg-gray-950 text-gray-100">
			<DashboardNav />
			<main className="p-3 md:p-6">{children}</main>
		</div>
	);
}

