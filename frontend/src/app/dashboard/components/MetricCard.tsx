import { ArrowUpIcon, ArrowDownIcon } from '@heroicons/react/24/outline';

interface MetricCardProps {
	title: string;
	value: number;
	icon: React.ReactNode;
	change?: { value: number; isPositive: boolean } | null;
	color: 'blue' | 'purple' | 'green' | 'orange' | 'red';
	subtitle?: string;
	onClick?: () => void;
	isSelected?: boolean;
}

export function MetricCard({ title, value, icon, change, color, subtitle, onClick, isSelected }: MetricCardProps) {
	const colorClasses = {
		blue: 'bg-blue-600/20 text-blue-400',
		purple: 'bg-purple-600/20 text-purple-400',
		green: 'bg-green-600/20 text-green-400',
		orange: 'bg-orange-600/20 text-orange-400',
		red: 'bg-red-600/20 text-red-400',
	};

	return (
		<div
			onClick={onClick}
			className={`bg-gray-900 rounded-lg p-4 border transition-all ${onClick ? 'cursor-pointer' : ''} ${
				isSelected ? 'border-blue-500' : 'border-gray-800 hover:border-gray-700'
			}`}
		>
			<div className="flex items-center justify-between mb-3">
				<div className={`p-2 rounded ${colorClasses[color]}`}>{icon}</div>
				{change && (
					<div className={`flex items-center gap-1 text-xs ${change.isPositive ? 'text-green-400' : 'text-red-400'}`}>
						{change.isPositive ? <ArrowUpIcon className="w-4 h-4" /> : <ArrowDownIcon className="w-4 h-4" />}
						<span className="font-semibold">{change.value.toFixed(1)}%</span>
					</div>
				)}
			</div>
			<div className="text-2xl font-bold text-white mb-1">{value.toLocaleString()}</div>
			<div className="text-gray-400 text-sm">{title}</div>
			{subtitle && <div className="text-gray-500 text-xs mt-1">{subtitle}</div>}
		</div>
	);
}
