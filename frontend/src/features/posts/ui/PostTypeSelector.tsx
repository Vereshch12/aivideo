'use client';

import { FeedType } from '../types';
import { useHorizontalSwipe } from '@/shared/hooks/useHorizontalSwipe';

interface PostTypeSelectorProps {
	currentType: FeedType;
	onTypeChange: (type: FeedType) => void;
}

const glassCardStyle = {
	backgroundColor: 'rgba(255, 255, 255, 0.06)',
	border: '1px solid rgba(255, 255, 255, 0.12)',
	backdropFilter: 'blur(12px)',
	WebkitBackdropFilter: 'blur(12px)',
	boxShadow: 'none',
} as const;

export function PostTypeSelector({ currentType, onTypeChange }: PostTypeSelectorProps) {
	const types: { value: FeedType; label: string }[] = [
		{ value: 'media', label: 'Media' },
		{ value: 'prompts', label: 'Prompts' },
		{ value: 'scenarios', label: 'Scenarios' },
	];

	const currentIndex = types.findIndex(t => t.value === currentType);

	const {
		handleTouchStart,
		handleTouchMove,
		handleTouchEnd,
		handlePointerStart,
		handlePointerMove,
		handlePointerEnd,
	} = useHorizontalSwipe({
		items: types,
		currentIndex,
		onIndexChange: (index) => {
			onTypeChange(types[index].value);
		},
		threshold: 50,
		enabled: true,
	});

	return (
		<div
			className="flex gap-2 mb-4 overflow-x-auto pb-2 scrollbar-hide"
			onTouchStart={handleTouchStart}
			onTouchMove={handleTouchMove}
			onTouchEnd={handleTouchEnd}
			onPointerDown={handlePointerStart}
			onPointerMove={handlePointerMove}
			onPointerUp={handlePointerEnd}
			style={{ touchAction: 'pan-x pan-y' }}
		>
			{types.map((type) => (
				<button
					key={type.value}
					onClick={() => onTypeChange(type.value)}
					className="flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 shrink-0"
					style={{
						...glassCardStyle,
						...(currentType === type.value
							? {
									border: '1px solid rgba(103, 0, 230, 0.6)',
									background: 'rgba(103, 0, 230, 0.12)',
									boxShadow: '0 0 14px rgba(103, 0, 230, 0.5), inset 0 0 10px rgba(103, 0, 230, 0.12)',
								}
							: {}),
					}}
				>
					<span className={`text-sm font-medium ${currentType === type.value ? 'text-white' : 'text-white/80'}`}>
						{type.label}
					</span>
				</button>
			))}
		</div>
	);
}

