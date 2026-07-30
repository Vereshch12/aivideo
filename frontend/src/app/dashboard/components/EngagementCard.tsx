interface EngagementCardProps {
	title: string;
	value: number;
	icon: React.ReactNode;
	color: 'blue' | 'red' | 'purple';
}

export function EngagementCard({ title, value, icon, color }: EngagementCardProps) {
	const colorClasses = {
		blue: 'bg-blue-600/20 text-blue-400',
		red: 'bg-red-600/20 text-red-400',
		purple: 'bg-purple-600/20 text-purple-400',
	};

	return (
		<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
			<div className={`w-10 h-10 rounded ${colorClasses[color]} flex items-center justify-center mb-3`}>{icon}</div>
			<div className="text-2xl font-bold text-white mb-1">{value.toLocaleString()}</div>
			<div className="text-gray-400 text-sm">{title}</div>
		</div>
	);
}
