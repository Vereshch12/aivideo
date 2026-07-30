'use client';

import {
	AreaChart,
	Area,
	BarChart,
	Bar,
	PieChart,
	Pie,
	Cell,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	Legend,
	ResponsiveContainer,
} from 'recharts';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

const tooltipStyle = {
	backgroundColor: '#111827',
	border: '1px solid #374151',
	borderRadius: '6px',
	color: '#f3f4f6',
};

const axisStyle = { stroke: '#9ca3af', fontSize: 12 };
const gridStyle = { stroke: '#374151' };

interface TimelineChartProps {
	data: Array<{ date: string; events: number; users: number }>;
}

export function TimelineChart({ data }: TimelineChartProps) {
	return (
		<ResponsiveContainer width="100%" height={250}>
			<AreaChart data={data}>
				<defs>
					<linearGradient id="colorEvents" x1="0" y1="0" x2="0" y2="1">
						<stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8} />
						<stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
					</linearGradient>
					<linearGradient id="colorUsers" x1="0" y1="0" x2="0" y2="1">
						<stop offset="5%" stopColor="#10b981" stopOpacity={0.8} />
						<stop offset="95%" stopColor="#10b981" stopOpacity={0} />
					</linearGradient>
				</defs>
				<CartesianGrid strokeDasharray="3 3" stroke={gridStyle.stroke} />
				<XAxis dataKey="date" stroke={axisStyle.stroke} fontSize={axisStyle.fontSize} />
				<YAxis stroke={axisStyle.stroke} fontSize={axisStyle.fontSize} />
				<Tooltip contentStyle={tooltipStyle} />
				<Legend wrapperStyle={{ color: '#f3f4f6' }} />
				<Area type="monotone" dataKey="events" stroke="#3b82f6" fillOpacity={1} fill="url(#colorEvents)" name="Events" />
				<Area type="monotone" dataKey="users" stroke="#10b981" fillOpacity={1} fill="url(#colorUsers)" name="Users" />
			</AreaChart>
		</ResponsiveContainer>
	);
}

interface TopClicksChartProps {
	data: Array<{ name: string; clicks: number; users: number }>;
}

export function TopClicksChart({ data }: TopClicksChartProps) {
	return (
		<ResponsiveContainer width="100%" height={300}>
			<BarChart data={data} layout="vertical">
				<CartesianGrid strokeDasharray="3 3" stroke={gridStyle.stroke} />
				<XAxis type="number" stroke={axisStyle.stroke} fontSize={axisStyle.fontSize} />
				<YAxis dataKey="name" type="category" width={120} stroke={axisStyle.stroke} fontSize={10} />
				<Tooltip contentStyle={tooltipStyle} />
				<Legend wrapperStyle={{ color: '#f3f4f6' }} />
				<Bar dataKey="clicks" fill="#f59e0b" name="Clicks" />
				<Bar dataKey="users" fill="#3b82f6" name="Users" />
			</BarChart>
		</ResponsiveContainer>
	);
}

interface SearchChartProps {
	data: Array<{ name: string; searches: number; users: number }>;
}

export function SearchChart({ data }: SearchChartProps) {
	return (
		<ResponsiveContainer width="100%" height={250}>
			<BarChart data={data}>
				<CartesianGrid strokeDasharray="3 3" stroke={gridStyle.stroke} />
				<XAxis dataKey="name" angle={-45} textAnchor="end" height={80} stroke={axisStyle.stroke} fontSize={10} />
				<YAxis stroke={axisStyle.stroke} fontSize={axisStyle.fontSize} />
				<Tooltip contentStyle={tooltipStyle} />
				<Bar dataKey="searches" fill="#3b82f6" name="Searches" />
			</BarChart>
		</ResponsiveContainer>
	);
}

interface PagePieChartProps {
	data: Array<{ name: string; clicks: number }>;
}

export function PagePieChart({ data }: PagePieChartProps) {
	return (
		<ResponsiveContainer width="100%" height={250}>
			<PieChart>
				<Pie
					data={data}
					cx="50%"
					cy="50%"
					labelLine={false}
					label={({ name = '', percent = 0 }) => `${name.substring(0, 10)}: ${(percent * 100).toFixed(0)}%`}
					outerRadius={80}
					fill="#8884d8"
					dataKey="clicks"
				>
					{data.map((entry, index) => (
						<Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
					))}
				</Pie>
				<Tooltip contentStyle={tooltipStyle} />
			</PieChart>
		</ResponsiveContainer>
	);
}

interface GenerationChartProps {
	data: Array<{ event_type: string; count: string; unique_users: string }>;
}

export function GenerationChart({ data }: GenerationChartProps) {
	const chartData = data.map((item) => ({
		name: (item.event_type || '').replace(/_/g, ' ').substring(0, 15),
		count: Number(item.count),
		users: Number(item.unique_users),
	}));

	return (
		<ResponsiveContainer width="100%" height={180}>
			<BarChart data={chartData}>
				<CartesianGrid strokeDasharray="3 3" stroke={gridStyle.stroke} />
				<XAxis dataKey="name" stroke={axisStyle.stroke} fontSize={10} />
				<YAxis stroke={axisStyle.stroke} fontSize={axisStyle.fontSize} />
				<Tooltip contentStyle={tooltipStyle} />
				<Bar dataKey="count" fill="#8b5cf6" />
			</BarChart>
		</ResponsiveContainer>
	);
}
