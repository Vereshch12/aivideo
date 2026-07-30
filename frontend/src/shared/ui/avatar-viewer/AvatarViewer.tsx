'use client';

import React, { useEffect, useState } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';

interface AvatarViewerProps {
	isOpen: boolean;
	onClose: () => void;
	avatarUrl?: string | null;
	username: string;
}

export function AvatarViewer({ isOpen, onClose, avatarUrl, username }: AvatarViewerProps) {
	const [imageError, setImageError] = useState(false);

	useEffect(() => {
		if (isOpen) {
			document.body.style.overflow = 'hidden';
			setImageError(false);
		} else {
			document.body.style.overflow = '';
		}
		return () => {
			document.body.style.overflow = '';
		};
	}, [isOpen]);

	// Закрытие по ESC
	useEffect(() => {
		if (!isOpen) return;

		const handleEscape = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				onClose();
			}
		};

		document.addEventListener('keydown', handleEscape);
		return () => {
			document.removeEventListener('keydown', handleEscape);
		};
	}, [isOpen, onClose]);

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
	const initial = username?.[0]?.toUpperCase() || 'U';
	const showImage = avatarUrlResolved && !imageError;

	if (!isOpen) return null;

	return (
		<div
			className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md animate-in fade-in duration-200"
			onClick={onClose}
		>
			<div
				className="relative max-w-xs md:max-w-md w-full mx-4 flex flex-col items-center animate-in zoom-in-95 duration-200"
				onClick={(e) => e.stopPropagation()}
			>
				{/* Кнопка закрытия */}
				<button
					onClick={onClose}
					className="absolute -top-10 right-0 md:-top-12 text-white hover:text-gray-300 transition-colors z-10 p-2 rounded-full hover:bg-white/10"
					aria-label="Close"
				>
					<XMarkIcon className="w-5 h-5 md:w-6 md:h-6" />
				</button>

				{/* Аватар в квадрате - показываем полное изображение без обрезки */}
				<div className="relative w-full max-w-[250px] md:max-w-[300px] aspect-square bg-[var(--card-bg)] rounded-lg shadow-2xl border-2 border-white/20 flex items-center justify-center p-2">
					{showImage ? (
						<img
							src={avatarUrlResolved!}
							alt={username}
							className="max-w-full max-h-full w-auto h-auto object-contain"
							onError={() => setImageError(true)}
						/>
					) : (
						<div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary-600/20 to-primary-800/20 rounded-lg">
							<span className="text-5xl md:text-6xl font-bold text-white/80">
								{initial}
							</span>
						</div>
					)}
				</div>

				{/* Имя пользователя под аватаром */}
				<div className="mt-3 md:mt-4 text-center">
					<h2 className="text-lg md:text-xl font-bold text-white">{username}</h2>
					<p className="text-gray-300 mt-1 text-sm md:text-base">@{username}</p>
				</div>
			</div>
		</div>
	);
}
