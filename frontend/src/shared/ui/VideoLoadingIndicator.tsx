/**
 * Индикатор загрузки видео с учетом пропускной способности сети
 */

import React from 'react';

interface VideoLoadingIndicatorProps {
	isLoading: boolean;
	networkSpeed?: number; // Mbps
	className?: string;
}

export function VideoLoadingIndicator({
	isLoading,
	networkSpeed,
	className = '',
}: VideoLoadingIndicatorProps) {
	if (!isLoading) return null;

	const isSlowNetwork = networkSpeed !== undefined && networkSpeed < 1;

	return (
		<div
			className={`absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm z-20 ${className}`}
		>
			<div className="flex items-center justify-center">
				<div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
			</div>
		</div>
	);
}
