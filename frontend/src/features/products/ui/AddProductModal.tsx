'use client';

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { productService, CreateProductRequest } from '@/entities/product';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { locales, localeNames } from '@/i18n/config';
import toast from 'react-hot-toast';
import { XMarkIcon, PhotoIcon } from '@heroicons/react/24/outline';

interface AddProductModalProps {
	isOpen: boolean;
	onClose: () => void;
	onSuccess?: () => void;
}

const initialForm: CreateProductRequest = {
	brandName: '',
	productName: '',
	logoDescription: '',
	visualDescription: '',
	keywords: [],
	category: '',
	languages: [],
	brandLogoUrl: '',
	productImageUrl: '',
	isActive: true,
	priority: 0,
};

export function AddProductModal({ isOpen, onClose, onSuccess }: AddProductModalProps) {
	const [mounted, setMounted] = useState(false);
	const [loading, setLoading] = useState(false);
	const [uploadingLogo, setUploadingLogo] = useState(false);
	const [uploadingPhoto, setUploadingPhoto] = useState(false);
	const [formData, setFormData] = useState<CreateProductRequest>({ ...initialForm });
	const [keywordsInput, setKeywordsInput] = useState('');
	const logoInputRef = useRef<HTMLInputElement>(null);
	const photoInputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		setMounted(true);
		return () => setMounted(false);
	}, []);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!formData.brandName?.trim()) {
			toast.error('Brand name is required');
			return;
		}
		if (!formData.productName?.trim()) {
			toast.error('Product name is required');
			return;
		}
		if (!formData.logoDescription?.trim()) {
			toast.error('Logo description is required');
			return;
		}
		if (!formData.visualDescription?.trim()) {
			toast.error('Visual description is required');
			return;
		}
		if (!formData.keywords?.length) {
			toast.error('At least one keyword is required');
			return;
		}
		if (!formData.category?.trim()) {
			toast.error('Category is required');
			return;
		}
		if (!formData.languages?.length) {
			toast.error('Select at least one language');
			return;
		}
		if (!formData.brandLogoUrl?.trim()) {
			toast.error('Upload brand logo');
			return;
		}
		if (!formData.productImageUrl?.trim()) {
			toast.error('Upload product photo');
			return;
		}

		setLoading(true);
		try {
			await productService.createProduct(formData);
			toast.success('Product added successfully');
			onSuccess?.();
			onClose();
			setFormData({ ...initialForm });
			setKeywordsInput('');
		} catch (error: any) {
			toast.error(error.message || 'Failed to add product');
		} finally {
			setLoading(false);
		}
	};

	const handleChange = (field: keyof CreateProductRequest, value: any) => {
		setFormData(prev => ({ ...prev, [field]: value }));
	};

	const toggleLanguage = (code: string) => {
		setFormData(prev => {
			const list = prev.languages || [];
			const next = list.includes(code) ? list.filter(l => l !== code) : [...list, code];
			return { ...prev, languages: next };
		});
	};

	const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (!file) return;
		setUploadingLogo(true);
		try {
			const url = await productService.uploadProductImage(file);
			handleChange('brandLogoUrl', url);
		} catch (err: any) {
			toast.error(err.message || 'Logo upload failed');
		} finally {
			setUploadingLogo(false);
			if (logoInputRef.current) logoInputRef.current.value = '';
		}
	};

	const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (!file) return;
		setUploadingPhoto(true);
		try {
			const url = await productService.uploadProductImage(file);
			handleChange('productImageUrl', url);
		} catch (err: any) {
			toast.error(err.message || 'Photo upload failed');
		} finally {
			setUploadingPhoto(false);
			if (photoInputRef.current) photoInputRef.current.value = '';
		}
	};

	const imageUrl = (path: string) => path.startsWith('http') ? path : `${getApiBaseUrl()}${path}`;

	const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
		if (e.target === e.currentTarget) {
			onClose();
		}
	};

	if (!isOpen || !mounted) return null;

	const glassPanelStyle = {
		background: 'rgba(0, 0, 0, 0.4)',
		border: '1px solid rgba(103, 0, 230, 0.25)',
		backdropFilter: 'blur(20px) saturate(180%)',
		WebkitBackdropFilter: 'blur(20px) saturate(180%)',
		boxShadow: '0 4px 30px rgba(0, 0, 0, 0.15), 0 0 20px rgba(103, 0, 230, 0.12), inset 0 0 0 1px rgba(255, 255, 255, 0.08)',
	};

	const modalContent = (
		<div 
			className="fixed inset-0 z-[100] flex items-center justify-center p-4 py-8 animate-in fade-in duration-200"
			onClick={handleBackdropClick}
			style={{ 
				height: '100vh', 
				width: '100vw', 
				position: 'fixed', 
				top: 0, 
				left: 0, 
				right: 0, 
				bottom: 0,
				background: 'rgba(0, 0, 0, 0.5)',
				backdropFilter: 'blur(4px)',
				WebkitBackdropFilter: 'blur(4px)',
			}}
		>
			<div 
				className="relative rounded-2xl p-4 md:p-5 w-full mx-auto overflow-y-auto animate-in zoom-in-95 duration-300 max-w-[min(100vw-2rem,22rem)] md:max-w-[min(96vw,24rem)] my-auto max-h-[min(85vh,calc(100vh-4rem))]"
				style={glassPanelStyle}
				onClick={(e) => e.stopPropagation()}
			>
				<div className="absolute inset-0 pointer-events-none rounded-2xl overflow-hidden" style={{ background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.08) 0%, transparent 40%)' }} />
				<div className="relative z-10 flex items-center justify-between mb-4">
					<h2 className="text-xl font-bold text-white">Add Product</h2>
					<button
						onClick={onClose}
						className="p-2 rounded-full hover:bg-white/10 transition-colors text-white"
						aria-label="Close"
					>
						<XMarkIcon className="w-6 h-6" />
					</button>
				</div>

				<form onSubmit={handleSubmit} className="relative z-10 space-y-4">
					<div>
						<label className="block text-sm font-medium text-white mb-2">Brand Name *</label>
						<input
							type="text"
							value={formData.brandName}
							onChange={(e) => handleChange('brandName', e.target.value)}
							className="w-full px-4 py-2 bg-white/5 border border-white/20 rounded-2xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white/30"
							placeholder="e.g., Nike"
							required
						/>
					</div>

					<div>
						<label className="block text-sm font-medium text-white mb-2">Product Name *</label>
						<input
							type="text"
							value={formData.productName}
							onChange={(e) => handleChange('productName', e.target.value)}
							className="w-full px-4 py-2 bg-white/5 border border-white/20 rounded-2xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white/30"
							placeholder="e.g., Air Max sneakers"
							required
						/>
					</div>

					<div>
						<label className="block text-sm font-medium text-white mb-2">Logo Description *</label>
						<input
							type="text"
							value={formData.logoDescription}
							onChange={(e) => handleChange('logoDescription', e.target.value)}
							className="w-full px-4 py-2 bg-white/5 border border-white/20 rounded-2xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white/30"
							placeholder="e.g., checkmark logo, swoosh symbol"
							required
						/>
						<p className="text-xs text-white/60 mt-1">Describe the logo in words (for AI generation)</p>
					</div>

					<div>
						<label className="block text-sm font-medium text-white mb-2">Brand Logo *</label>
						<input ref={logoInputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp" onChange={handleLogoUpload} className="hidden" />
						<div className="flex items-center gap-3">
							{formData.brandLogoUrl ? (
								<div className="relative">
									<img src={imageUrl(formData.brandLogoUrl)} alt="Brand logo" className="w-20 h-20 object-cover rounded-2xl border border-white/20" />
									<button type="button" onClick={() => handleChange('brandLogoUrl', '')} className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center text-white text-xs">×</button>
								</div>
							) : (
								<button
									type="button"
									onClick={() => logoInputRef.current?.click()}
									disabled={uploadingLogo}
									className="w-20 h-20 rounded-2xl border border-white/20 border-dashed flex items-center justify-center bg-white/5 text-white/60 hover:bg-white/10 transition-colors disabled:opacity-50"
								>
									{uploadingLogo ? <span className="text-xs">...</span> : <PhotoIcon className="w-8 h-8" />}
								</button>
							)}
							<span className="text-sm text-white/70">Upload brand logo (JPG, PNG, WebP)</span>
						</div>
					</div>

					<div>
						<label className="block text-sm font-medium text-white mb-2">Visual Description *</label>
						<textarea
							value={formData.visualDescription}
							onChange={(e) => handleChange('visualDescription', e.target.value)}
							className="w-full px-4 py-2 bg-white/5 border border-white/20 rounded-2xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white/30 min-h-[100px]"
							placeholder="Visual details: colors, shape, style, materials (for video generation)"
							required
						/>
						<p className="text-xs text-white/60 mt-1">Describe how the product looks visually</p>
					</div>

					<div>
						<label className="block text-sm font-medium text-white mb-2">Product Photo *</label>
						<input ref={photoInputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp" onChange={handlePhotoUpload} className="hidden" />
						<div className="flex items-center gap-3">
							{formData.productImageUrl ? (
								<div className="relative">
									<img src={imageUrl(formData.productImageUrl)} alt="Product" className="w-20 h-20 object-cover rounded-2xl border border-white/20" />
									<button type="button" onClick={() => handleChange('productImageUrl', '')} className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center text-white text-xs">×</button>
								</div>
							) : (
								<button
									type="button"
									onClick={() => photoInputRef.current?.click()}
									disabled={uploadingPhoto}
									className="w-20 h-20 rounded-2xl border border-white/20 border-dashed flex items-center justify-center bg-white/5 text-white/60 hover:bg-white/10 transition-colors disabled:opacity-50"
								>
									{uploadingPhoto ? <span className="text-xs">...</span> : <PhotoIcon className="w-8 h-8" />}
								</button>
							)}
							<span className="text-sm text-white/70">Upload product photo (JPG, PNG, WebP)</span>
						</div>
					</div>

					<div>
						<label className="block text-sm font-medium text-white mb-2">Keywords / Triggers *</label>
						<input
							type="text"
							value={keywordsInput}
							onChange={(e) => {
								setKeywordsInput(e.target.value);
								const keywords = e.target.value.split(',').map(k => k.trim()).filter(k => k.length > 0);
								handleChange('keywords', keywords);
							}}
							className="w-full px-4 py-2 bg-white/5 border border-white/20 rounded-2xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white/30"
							placeholder="football, sport, play (comma-separated)"
							required
						/>
						{formData.keywords && formData.keywords.length > 0 && (
							<div className="mt-2 flex flex-wrap gap-2">
								{formData.keywords.map((keyword, idx) => (
									<span key={idx} className="px-2 py-1 text-xs rounded-xl border border-white/20 text-white/80">{keyword}</span>
								))}
							</div>
						)}
					</div>

					<div>
						<label className="block text-sm font-medium text-white mb-2">Category *</label>
						<select
							value={formData.category || ''}
							onChange={(e) => handleChange('category', e.target.value)}
							className="w-full px-4 py-2 bg-white/5 border border-white/20 rounded-2xl text-white focus:outline-none focus:ring-2 focus:ring-white/30"
							required
						>
							<option value="">Select category...</option>
							<option value="footwear">Footwear</option>
							<option value="clothing">Clothing</option>
							<option value="electronics">Electronics</option>
							<option value="food">Food & Beverages</option>
							<option value="sports">Sports Equipment</option>
							<option value="accessories">Accessories</option>
							<option value="beauty">Beauty & Cosmetics</option>
							<option value="other">Other</option>
						</select>
					</div>

					<div>
						<label className="block text-sm font-medium text-white mb-2">Languages (ad in video) *</label>
						<p className="text-xs text-white/60 mb-2">Select languages in which to insert ads</p>
						<div className="flex flex-wrap gap-2">
							{locales.map((code) => (
								<button
									key={code}
									type="button"
									onClick={() => toggleLanguage(code)}
									className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl border transition-all duration-200 shrink-0 text-sm font-medium"
									style={{
										backgroundColor: formData.languages?.includes(code) ? 'rgba(103, 0, 230, 0.25)' : 'rgba(255,255,255,0.06)',
										borderColor: formData.languages?.includes(code) ? 'rgba(103, 0, 230, 0.5)' : 'rgba(255,255,255,0.15)',
										color: formData.languages?.includes(code) ? '#fff' : 'rgba(255,255,255,0.8)',
									}}
								>
									<span className="w-4 h-4 rounded-full border border-current flex items-center justify-center shrink-0">
										{formData.languages?.includes(code) && <span className="w-2 h-2 rounded-full bg-white" />}
									</span>
									{localeNames[code]}
								</button>
							))}
						</div>
					</div>

					<div className="flex items-center gap-3">
						<label className="flex items-center gap-3 cursor-pointer">
							<span
								className="relative flex h-8 w-12 shrink-0 rounded-2xl transition-colors border border-white/20 bg-white/5"
								style={{ backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }}
								aria-hidden
							>
								<input
									type="checkbox"
									checked={formData.isActive ?? true}
									onChange={(e) => handleChange('isActive', e.target.checked)}
									className="sr-only peer"
								/>
								<span className="absolute left-1 top-1 h-6 w-6 rounded-xl bg-white/20 shadow transition-transform peer-checked:translate-x-4 peer-checked:bg-primary-500" />
							</span>
							<span className="text-sm text-white">Active (will be injected into prompts)</span>
						</label>
					</div>

					<div className="flex gap-3 pt-4">
						<button
							type="button"
							onClick={onClose}
							disabled={loading}
							className="flex-1 px-4 py-2 rounded-2xl border border-white/20 text-white/80 hover:bg-white/10 transition-colors disabled:opacity-50"
						>
							Cancel
						</button>
						<button
							type="submit"
							disabled={loading}
							className="flex-1 px-4 py-2 rounded-2xl bg-white/15 text-white border border-white/20 hover:bg-white/25 transition-colors disabled:opacity-50"
						>
							{loading ? 'Adding...' : 'Add Product'}
						</button>
					</div>
				</form>
			</div>
		</div>
	);

	return createPortal(modalContent, document.body);
}

