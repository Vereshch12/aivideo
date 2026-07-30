'use client';

import { useState } from 'react';
import { ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface PageStats {
	page_path: string;
	page_views: string;
	clicks: string;
	time_tracked: string;
	avg_duration_seconds: string;
	max_duration_seconds: string;
	min_duration_seconds: string;
	unique_users: string;
	unique_sessions: string;
	actions: Array<{
		event_type: string;
		event_category: string;
		action_count: string;
		unique_users: string;
	}>;
	top_elements: Array<{
		element_id: string;
		element_text: string;
		element_type: string;
		click_count: string;
		unique_users: string;
	}>;
}

interface PageStatsCardProps {
	page: PageStats;
	onViewDetails?: (pagePath: string) => void;
}

export function PageStatsCard({ page, onViewDetails }: PageStatsCardProps) {
	const { t } = useTranslation();
	const [isExpanded, setIsExpanded] = useState(false);

	const formatDuration = (seconds: number) => {
		if (!seconds || seconds === 0) return '0s';
		if (seconds < 60) return `${Math.round(seconds)}s`;
		if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
		return `${Math.round(seconds / 3600)}h`;
	};

	const avgDuration = Number(page.avg_duration_seconds) || 0;
	const maxDuration = Number(page.max_duration_seconds) || 0;
	const minDuration = Number(page.min_duration_seconds) || 0;

	const actionsChartData = page.actions.slice(0, 5).map((action) => ({
		name: (action.event_type || '').replace(/_/g, ' ').substring(0, 15),
		count: Number(action.action_count),
		users: Number(action.unique_users),
	}));

	const elementsChartData = page.top_elements.slice(0, 5).map((el) => ({
		name: (el.element_text || el.element_id || t('dashboard.unknown')).substring(0, 15),
		clicks: Number(el.click_count),
		users: Number(el.unique_users),
	}));

	return (
		<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
			<div className="flex items-start justify-between gap-4">
				<div className="flex-1 min-w-0">
					<h3 className="text-base font-semibold text-white mb-3 truncate">{page.page_path || '/'}</h3>
					<div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
						<div>
							<div className="text-xl font-bold text-blue-400">{Number(page.page_views).toLocaleString()}</div>
							<div className="text-xs text-gray-400 mt-0.5">{t('dashboard.pages.views')}</div>
						</div>
						<div>
							<div className="text-xl font-bold text-green-400">{Number(page.clicks).toLocaleString()}</div>
							<div className="text-xs text-gray-400 mt-0.5">{t('dashboard.pages.clicks')}</div>
						</div>
						<div>
							<div className="text-xl font-bold text-purple-400">{formatDuration(avgDuration)}</div>
							<div className="text-xs text-gray-400 mt-0.5">{t('dashboard.pages.avgTime')}</div>
						</div>
						<div>
							<div className="text-xl font-bold text-orange-400">{Number(page.unique_users).toLocaleString()}</div>
							<div className="text-xs text-gray-400 mt-0.5">{t('dashboard.pages.users')}</div>
						</div>
					</div>
				</div>
				<button
					onClick={() => setIsExpanded(!isExpanded)}
					className="p-2 hover:bg-gray-800 rounded transition-colors flex-shrink-0"
				>
					{isExpanded ? (
						<ChevronUpIcon className="w-5 h-5 text-gray-400" />
					) : (
						<ChevronDownIcon className="w-5 h-5 text-gray-400" />
					)}
				</button>
			</div>

			{isExpanded && (
				<div className="mt-4 pt-4 border-t border-gray-800 space-y-4">
					{/* Time Stats */}
					<div>
						<h4 className="text-sm font-medium text-gray-300 mb-2">{t('dashboard.pages.timeOnPage')}</h4>
						<div className="grid grid-cols-3 gap-2">
							<div className="bg-gray-800 rounded p-2">
								<div className="text-sm font-bold text-blue-400">{formatDuration(minDuration)}</div>
								<div className="text-xs text-gray-500">{t('dashboard.pages.min')}</div>
							</div>
							<div className="bg-gray-800 rounded p-2">
								<div className="text-sm font-bold text-green-400">{formatDuration(avgDuration)}</div>
								<div className="text-xs text-gray-500">{t('dashboard.pages.avg')}</div>
							</div>
							<div className="bg-gray-800 rounded p-2">
								<div className="text-sm font-bold text-purple-400">{formatDuration(maxDuration)}</div>
								<div className="text-xs text-gray-500">{t('dashboard.pages.max')}</div>
							</div>
						</div>
					</div>

					{/* Actions Chart */}
					{actionsChartData.length > 0 && (
						<div>
							<h4 className="text-sm font-medium text-gray-300 mb-2">{t('dashboard.pages.actions')}</h4>
							<ResponsiveContainer width="100%" height={150}>
								<BarChart data={actionsChartData}>
									<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
									<XAxis dataKey="name" stroke="#9ca3af" fontSize={10} />
									<YAxis stroke="#9ca3af" fontSize={10} />
									<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
									<Bar dataKey="count" fill="#3b82f6" />
								</BarChart>
							</ResponsiveContainer>
						</div>
					)}

					{/* Top Elements */}
					{elementsChartData.length > 0 && (
						<div>
							<h4 className="text-sm font-medium text-gray-300 mb-2">{t('dashboard.pages.topElements')}</h4>
							<div className="space-y-1">
								{elementsChartData.map((el, idx) => (
									<div key={idx} className="flex items-center justify-between p-2 bg-gray-800 rounded text-xs">
										<div className="flex items-center gap-2 min-w-0">
											<span className="text-gray-500">#{idx + 1}</span>
											<span className="text-white truncate">{el.name}</span>
										</div>
										<div className="text-blue-400 font-medium">{el.clicks}</div>
									</div>
								))}
							</div>
						</div>
					)}

					{onViewDetails && (
						<button
							onClick={() => onViewDetails(page.page_path)}
							className="w-full py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors text-sm font-medium"
						>
							{t('dashboard.pages.viewDetails')}
						</button>
					)}
				</div>
			)}
		</div>
	);
}
