'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { settingsService } from '@/features/settings/api/settingsService';
import toast from 'react-hot-toast';
import { PlusIcon, CheckIcon, XMarkIcon } from '@heroicons/react/24/outline';

interface AvatarSectionProps {
	avatarUrl: string;
	onAvatarUpdate: (url: string) => void;
}

export function AvatarSection({ avatarUrl, onAvatarUpdate }: AvatarSectionProps) {
	const [uploading, setUploading] = useState(false);
	const [preview, setPreview] = useState<string | null>(null);
	const [imagePosition, setImagePosition] = useState({ x: 0, y: 0 });
	const [imageScale, setImageScale] = useState(1);
	const [isDragging, setIsDragging] = useState(false);
	const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
	const [showCropModal, setShowCropModal] = useState(false);
	const [selectedFile, setSelectedFile] = useState<File | null>(null);
	const fileInputRef = useRef<HTMLInputElement>(null);
	const previewRef = useRef<HTMLDivElement>(null);
	const containerRef = useRef<HTMLDivElement>(null);

	const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (!file) return;

		const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
		if (!validTypes.includes(file.type)) {
			toast.error('Only JPG, PNG, and WebP images are allowed');
			return;
		}

		if (file.size > 5 * 1024 * 1024) {
			toast.error('File size must be less than 5MB');
			return;
		}

		const reader = new FileReader();
		reader.onload = (e) => {
			setPreview(e.target?.result as string);
			setSelectedFile(file);
			setShowCropModal(true);
			setImagePosition({ x: 0, y: 0 });
			setImageScale(1);
		};
		reader.readAsDataURL(file);
	};

	const handleMouseDown = (e: React.MouseEvent) => {
		if (!previewRef.current) return;
		e.preventDefault();
		setIsDragging(true);
		const rect = previewRef.current.getBoundingClientRect();
		const centerX = rect.left + rect.width / 2;
		const centerY = rect.top + rect.height / 2;
		setDragStart({
			x: e.clientX - imagePosition.x - centerX,
			y: e.clientY - imagePosition.y - centerY,
		});
	};

	const handleMouseMove = useCallback((e: MouseEvent) => {
		if (!isDragging || !previewRef.current) return;
		const rect = previewRef.current.getBoundingClientRect();
		const centerX = rect.left + rect.width / 2;
		const centerY = rect.top + rect.height / 2;
		
		const newX = e.clientX - dragStart.x - centerX;
		const newY = e.clientY - dragStart.y - centerY;
		
		// Ограничиваем перемещение так, чтобы края изображения не выходили за пределы круга
		// При масштабе 1 изображение полностью заполняет круг, при увеличении можно двигать
		const CROP_SIZE = 256;
		const radius = CROP_SIZE / 2;
		const maxOffset = Math.max(0, (imageScale - 1) * radius);
		
		setImagePosition({ 
			x: Math.max(-maxOffset, Math.min(maxOffset, newX)), 
			y: Math.max(-maxOffset, Math.min(maxOffset, newY)) 
		});
	}, [isDragging, dragStart, imageScale]);

	const handleMouseUp = () => {
		setIsDragging(false);
	};

	const handleWheel = useCallback((e: WheelEvent) => {
		if (!showCropModal) return;
		e.preventDefault();
		e.stopPropagation();
		const delta = e.deltaY > 0 ? 0.9 : 1.1;
		setImageScale(prev => Math.max(0.5, Math.min(3, prev * delta)));
	}, [showCropModal]);

	useEffect(() => {
		if (isDragging) {
			document.addEventListener('mousemove', handleMouseMove);
			document.addEventListener('mouseup', handleMouseUp);
			return () => {
				document.removeEventListener('mousemove', handleMouseMove);
				document.removeEventListener('mouseup', handleMouseUp);
			};
		}
	}, [isDragging, handleMouseMove]);

	useEffect(() => {
		if (showCropModal && previewRef.current) {
			const element = previewRef.current;
			element.addEventListener('wheel', handleWheel, { passive: false });
			return () => {
				element.removeEventListener('wheel', handleWheel);
			};
		}
	}, [showCropModal, handleWheel]);

	const cropImage = async (): Promise<File> => {
		return new Promise((resolve, reject) => {
			if (!preview || !selectedFile) {
				reject(new Error('No image to crop'));
				return;
			}

			const img = new Image();
			img.crossOrigin = 'anonymous';
			img.onload = () => {
				const CROP_SIZE = 256;
				const canvas = document.createElement('canvas');
				canvas.width = CROP_SIZE;
				canvas.height = CROP_SIZE;
				const ctx = canvas.getContext('2d');
				if (!ctx) {
					reject(new Error('Could not get canvas context'));
					return;
				}

				// Изображение отображается как квадрат размером CROP_SIZE * imageScale
				// При scale=1: изображение 256x256 заполняет круг
				// При scale>1: изображение больше, можно двигать
				const displaySize = CROP_SIZE * imageScale;
				
				// При object-cover меньшая сторона исходного изображения заполняет квадрат displaySize
				const imgAspect = img.width / img.height;
				let scaleFromSourceToDisplay;
				
				if (imgAspect > 1) {
					// Широкое изображение - высота заполняет квадрат
					scaleFromSourceToDisplay = displaySize / img.height;
				} else {
					// Высокое или квадратное изображение - ширина заполняет квадрат
					scaleFromSourceToDisplay = displaySize / img.width;
				}
				
				// Размер изображения в исходных координатах, который виден в квадрате displaySize
				const visibleSourceWidth = displaySize / scaleFromSourceToDisplay;
				const visibleSourceHeight = displaySize / scaleFromSourceToDisplay;
				
				// Центр круга обрезки в координатах отображения
				const circleCenterDisplayX = CROP_SIZE / 2;
				const circleCenterDisplayY = CROP_SIZE / 2;
				
				// Центр изображения в координатах отображения (учитывая смещение)
				const imageCenterDisplayX = circleCenterDisplayX - imagePosition.x;
				const imageCenterDisplayY = circleCenterDisplayY - imagePosition.y;
				
				// Переводим центр круга в исходные координаты изображения
				// Сначала находим центр видимой области исходного изображения
				const visibleSourceCenterX = img.width / 2;
				const visibleSourceCenterY = img.height / 2;
				
				// Смещение от центра видимой области в координатах отображения
				const offsetDisplayX = imageCenterDisplayX - circleCenterDisplayX;
				const offsetDisplayY = imageCenterDisplayY - circleCenterDisplayY;
				
				// Смещение в исходных координатах
				const offsetSourceX = offsetDisplayX / scaleFromSourceToDisplay;
				const offsetSourceY = offsetDisplayY / scaleFromSourceToDisplay;
				
				// Центр области обрезки в исходных координатах
				const cropCenterSourceX = visibleSourceCenterX + offsetSourceX;
				const cropCenterSourceY = visibleSourceCenterY + offsetSourceY;
				
				// Размер области обрезки (диаметр круга) в исходных координатах
				const cropDiameterSource = CROP_SIZE / scaleFromSourceToDisplay;
				
				// Начало области обрезки в исходных координатах
				const sourceX = cropCenterSourceX - cropDiameterSource / 2;
				const sourceY = cropCenterSourceY - cropDiameterSource / 2;

				// Рисуем обрезанное изображение
				ctx.save();
				ctx.beginPath();
				ctx.arc(circleCenterDisplayX, circleCenterDisplayY, CROP_SIZE / 2, 0, 2 * Math.PI);
				ctx.clip();
				
				// Ограничиваем источник в пределах изображения
				const sx = Math.max(0, sourceX);
				const sy = Math.max(0, sourceY);
				const sw = Math.min(cropDiameterSource, img.width - sx);
				const sh = Math.min(cropDiameterSource, img.height - sy);
				
				// Вычисляем смещение для целевого прямоугольника (если источник вышел за границы)
				const offsetX = sourceX < 0 ? -sourceX / cropDiameterSource * CROP_SIZE : 0;
				const offsetY = sourceY < 0 ? -sourceY / cropDiameterSource * CROP_SIZE : 0;
				const dw = sw / cropDiameterSource * CROP_SIZE;
				const dh = sh / cropDiameterSource * CROP_SIZE;
				
				ctx.drawImage(
					img,
					sx, sy, sw, sh,
					offsetX, offsetY, dw, dh
				);
				ctx.restore();

				canvas.toBlob((blob) => {
					if (!blob) {
						reject(new Error('Failed to create blob'));
						return;
					}
					const file = new File([blob], 'avatar.png', { type: 'image/png' });
					resolve(file);
				}, 'image/png', 0.95);
			};
			img.onerror = () => reject(new Error('Failed to load image'));
			img.src = preview;
		});
	};

	const handleCropConfirm = async () => {
		if (!selectedFile) return;

		try {
			setUploading(true);
			const croppedFile = await cropImage();
			const result = await settingsService.uploadAvatar(croppedFile);
			onAvatarUpdate(result.avatarUrl);
			toast.success('Avatar updated successfully');
			setShowCropModal(false);
			setPreview(null);
			setSelectedFile(null);
			setImagePosition({ x: 0, y: 0 });
			setImageScale(1);
		} catch (error: any) {
			toast.error(error.message || 'Failed to upload avatar');
		} finally {
			setUploading(false);
			if (fileInputRef.current) {
				fileInputRef.current.value = '';
			}
		}
	};

	const handleRemoveAvatar = async (e: React.MouseEvent) => {
		e.stopPropagation();
		if (!avatarUrl) return;
		
		if (!confirm('Are you sure you want to remove your profile photo?')) {
			return;
		}

		try {
			setUploading(true);
			await settingsService.removeAvatar();
			onAvatarUpdate('');
			toast.success('Avatar removed successfully');
		} catch (error: any) {
			toast.error(error.message || 'Failed to remove avatar');
		} finally {
			setUploading(false);
		}
	};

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

	return (
		<>
			<div className="bg-[var(--card-bg)] rounded-2xl p-6 border border-[var(--border-color)]">
				<h2 className="text-xl font-semibold text-[var(--foreground)] mb-6">Profile Photo</h2>
				
				<div className="flex flex-col items-center">
					<div className="relative group">
						<div 
							ref={containerRef}
							className="relative w-32 h-32 rounded-full bg-[var(--background)] border-2 border-[var(--border-color)] flex items-center justify-center overflow-hidden cursor-pointer hover:border-primary-500 transition-colors"
							onClick={() => fileInputRef.current?.click()}
						>
							{getAvatarUrl() ? (
								<img
									src={getAvatarUrl()!}
									alt="Avatar"
									className="w-full h-full object-cover"
								/>
							) : null}
							<div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-full">
								<PlusIcon className="w-8 h-8 text-white" />
							</div>
						</div>
						{/* Крестик для удаления аватара */}
						{getAvatarUrl() && !uploading && (
							<button
								onClick={handleRemoveAvatar}
								className="absolute -top-1 -right-1 w-6 h-6 bg-red-600 rounded-full flex items-center justify-center hover:bg-red-700 transition-colors z-10 border-2 border-[var(--background)]"
								aria-label="Remove avatar"
								title="Remove avatar"
							>
								<XMarkIcon className="w-4 h-4 text-white" />
							</button>
						)}
					</div>
					<p className="mt-4 text-sm text-[var(--text-secondary)] text-center">
						Click to upload a new photo. JPG, PNG, or WebP. Max size 5MB.
					</p>

					<input
						ref={fileInputRef}
						type="file"
						accept="image/jpeg,image/jpg,image/png,image/webp"
						onChange={handleFileSelect}
						className="hidden"
					/>
				</div>
			</div>

			{/* Modal для обрезки */}
			{showCropModal && preview && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
					<div className="bg-[var(--card-bg)] rounded-2xl p-6 max-w-md w-full border border-[var(--border-color)]">
						<h3 className="text-lg font-semibold text-[var(--foreground)] mb-2">
							Adjust Photo Position
						</h3>
						<p className="text-sm text-[var(--text-secondary)] mb-6">
							Drag to move and scroll to zoom. The circular area will be your profile photo.
						</p>
						
						<div 
							ref={previewRef}
							className="relative w-64 h-64 mx-auto mb-6"
							style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
						>
							{/* Круглая маска для обрезки */}
							<div
								className="relative w-64 h-64 rounded-full overflow-hidden border-4 border-[var(--border-color)] bg-[var(--background)]"
							>
								<div
									className="absolute select-none pointer-events-none"
									style={{
										width: `${256 * imageScale}px`,
										height: `${256 * imageScale}px`,
										left: '50%',
										top: '50%',
										marginLeft: `${-128 * imageScale}px`,
										marginTop: `${-128 * imageScale}px`,
										transform: `translate(${imagePosition.x}px, ${imagePosition.y}px)`,
										transition: isDragging ? 'none' : 'transform 0.1s ease-out',
									}}
								>
									<img
										src={preview}
										alt="Preview"
										style={{
											width: '100%',
											height: '100%',
											objectFit: 'cover',
										}}
									/>
								</div>
							</div>
							<div
								className="absolute inset-0"
								onMouseDown={handleMouseDown}
								style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
							/>
						</div>

						<div className="flex gap-3">
							<button
								onClick={() => {
									setShowCropModal(false);
									setPreview(null);
									setSelectedFile(null);
									setImagePosition({ x: 0, y: 0 });
									setImageScale(1);
									if (fileInputRef.current) {
										fileInputRef.current.value = '';
									}
								}}
								disabled={uploading}
								className="flex-1 px-4 py-2.5 text-sm font-medium text-[var(--foreground)] bg-[var(--background)] border border-[var(--border-color)] rounded-lg hover:bg-[var(--card-bg)] transition-colors disabled:opacity-50"
							>
								Cancel
							</button>
							<button
								onClick={handleCropConfirm}
								disabled={uploading}
								className="flex-1 px-4 py-2.5 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
							>
								{uploading ? (
									<>
										<div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
										Uploading...
									</>
								) : (
									<>
										<CheckIcon className="w-4 h-4" />
										Confirm
									</>
								)}
							</button>
						</div>
					</div>
				</div>
			)}
		</>
	);
}
