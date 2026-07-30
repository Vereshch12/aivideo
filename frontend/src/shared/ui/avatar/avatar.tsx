'use client';

import React, { useState } from 'react';

interface AvatarProps {
	avatarUrl?: string | null;
	username: string;
	size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
	className?: string;
}

const sizeClasses = {
	xs: 'w-6 h-6 text-xs',
	sm: 'w-8 h-8 text-sm',
	md: 'w-10 h-10 text-base',
	lg: 'w-12 h-12 text-lg',
	xl: 'w-24 h-24 text-3xl',
};

export function Avatar({ avatarUrl, username, size = 'md', className = '' }: AvatarProps) {
	const [imageError, setImageError] = useState(false);

	const getAvatarUrl = () => {
		if (!avatarUrl) return null;
		
		// Если URL уже абсолютный (начинается с http)
		if (avatarUrl.startsWith('http')) {
			// Заменяем localhost:3000 на относительный путь на продакшене
			if (typeof window !== 'undefined' && window.location.hostname !== 'localhost') {
				if (avatarUrl.includes('localhost:3000')) {
					return avatarUrl.replace(/https?:\/\/localhost:3000/, '');
				}
			}
			return avatarUrl;
		}
		
		// Используем относительный URL для production (через Nginx) или полный для development
		const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 
			(typeof window !== 'undefined' && window.location.hostname !== 'localhost'
				? '' // Относительный путь для production
				: 'http://localhost:3000'); // Только для localhost development
		return `${apiBaseUrl}${avatarUrl}`;
	};

	const avatarUrlResolved = getAvatarUrl();
	const sizeClass = sizeClasses[size];
	const initial = username?.[0]?.toUpperCase() || 'U';
	const showImage = avatarUrlResolved && !imageError;

	return (
		<div className={`${sizeClass} rounded-full bg-[var(--card-bg)] flex items-center justify-center overflow-hidden flex-shrink-0 ${className}`}>
			{showImage ? (
				<img
					src={avatarUrlResolved!}
					alt={username}
					className="w-full h-full object-cover"
					onError={() => setImageError(true)}
				/>
			) : (
				<span className="font-medium text-[var(--foreground)]">
					{initial}
				</span>
			)}
		</div>
	);
}
