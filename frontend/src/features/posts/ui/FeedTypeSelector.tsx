'use client';

import { FeedType } from '../types';
import { useHorizontalSwipe } from '@/shared/hooks/useHorizontalSwipe';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface FeedTypeSelectorProps {
	currentType: FeedType;
	onTypeChange: (type: FeedType) => void;
}

export function FeedTypeSelector({ currentType, onTypeChange }: FeedTypeSelectorProps) {
	const types: { value: FeedType; label: string }[] = [
		{ value: 'media', label: 'Media' },
		{ value: 'scenarios', label: 'Scenarios' },
		{ value: 'prompts', label: 'Prompts' },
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
			className="w-full flex justify-center border-b border-[var(--border-color)] bg-[var(--background)] sticky top-0 z-40 md:sticky md:top-0"
			onTouchStart={handleTouchStart}
			onTouchMove={handleTouchMove}
			onTouchEnd={handleTouchEnd}
			onPointerDown={handlePointerStart}
			onPointerMove={handlePointerMove}
			onPointerUp={handlePointerEnd}
			style={{ touchAction: 'pan-x pan-y' }}
		>
			<div className="flex w-full max-w-md md:max-w-lg">
				{types.map((type) => (
					<button
						key={type.value}
						onClick={() => onTypeChange(type.value)}
						className={`
							flex-1 py-3 px-4 text-sm md:text-base font-medium transition-all duration-200
							relative
							${currentType === type.value
								? 'text-[var(--primary-500)]'
								: 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
							}
						`}
					>
						{type.label}
						{currentType === type.value && (
							<div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--primary-500)] transition-all duration-200" />
						)}
					</button>
				))}
			</div>
		</div>
	);
}

