'use client';

import { useState, useEffect, useRef } from 'react';
import { productService, Product, UpdateProductRequest } from '@/entities/product';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { locales, localeNames } from '@/i18n/config';
import toast from 'react-hot-toast';
import { XMarkIcon, PhotoIcon } from '@heroicons/react/24/outline';

interface EditProductModalProps {
	isOpen: boolean;
	product: Product;
	onClose: () => void;
	onSuccess?: () => void;
}

export function EditProductModal({ isOpen, product, onClose, onSuccess }: EditProductModalProps) {
	const [loading, setLoading] = useState(false);
	const [formData, setFormData] = useState<UpdateProductRequest>({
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
	});
	const [keywordsInput, setKeywordsInput] = useState('');
	const [uploadingLogo, setUploadingLogo] = useState(false);
	const [uploadingPhoto, setUploadingPhoto] = useState(false);
	const logoInputRef = useRef<HTMLInputElement>(null);
	const photoInputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		if (product) {
			const keywords = product.keywords || [];
			setFormData({
				brandName: product.brandName || '',
				productName: product.productName || '',
				logoDescription: product.logoDescription || '',
				visualDescription: product.visualDescription || '',
				keywords: keywords,
				category: product.category || '',
				languages: product.languages || [],
				brandLogoUrl: product.brandLogoUrl || '',
				productImageUrl: product.productImageUrl || '',
				isActive: product.isActive !== undefined ? product.isActive : true,
				priority: product.priority || 0,
			});
			setKeywordsInput(keywords.join(', '));
		}
	}, [product]);

	if (!isOpen) return null;

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		
		// Validation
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
		if (!formData.keywords || formData.keywords.length === 0) {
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
			await productService.updateProduct(product.id, formData);
			toast.success('Product updated successfully');
			onSuccess?.();
			onClose();
		} catch (error: any) {
			toast.error(error.message || 'Failed to update product');
		} finally {
			setLoading(false);
		}
	};

	const handleChange = (field: keyof UpdateProductRequest, value: any) => {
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

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
			<div className="bg-[var(--card-bg)] rounded-2xl p-4 md:p-5 w-full border border-[var(--border-color)] max-h-[85vh] overflow-y-auto max-w-[min(100vw-1rem,22rem)] md:max-w-[min(96vw,24rem)]">
				<div className="flex items-center justify-between mb-4">
					<h2 className="text-xl font-bold text-[var(--foreground)]">Edit Product</h2>
					<button
						onClick={onClose}
						className="p-2 rounded-full hover:bg-[var(--background)] transition-colors"
						aria-label="Close"
					>
						<XMarkIcon className="w-6 h-6 text-[var(--foreground)]" />
					</button>
				</div>

				<form onSubmit={handleSubmit} className="space-y-4">
					<div>
						<label className="block text-sm font-medium text-[var(--foreground)] mb-2">
							Brand Name *
						</label>
						<input
							type="text"
							value={formData.brandName}
							onChange={(e) => handleChange('brandName', e.target.value)}
							className="w-full px-4 py-2 bg-[var(--background)] border border-[var(--border-color)] rounded-lg text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
							required
						/>
					</div>

					<div>
						<label className="block text-sm font-medium text-[var(--foreground)] mb-2">
							Product Name *
						</label>
						<input
							type="text"
							value={formData.productName}
							onChange={(e) => handleChange('productName', e.target.value)}
							className="w-full px-4 py-2 bg-[var(--background)] border border-[var(--border-color)] rounded-lg text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
							required
						/>
					</div>

					<div>
						<label className="block text-sm font-medium text-[var(--foreground)] mb-2">Logo Description *</label>
						<input
							type="text"
							value={formData.logoDescription}
							onChange={(e) => handleChange('logoDescription', e.target.value)}
							className="w-full px-4 py-2 bg-[var(--background)] border border-[var(--border-color)] rounded-lg text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
							required
						/>
					</div>

					<div>
						<label className="block text-sm font-medium text-[var(--foreground)] mb-2">Brand Logo *</label>
						<input ref={logoInputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp" onChange={handleLogoUpload} className="hidden" />
						<div className="flex items-center gap-3">
							{formData.brandLogoUrl ? (
								<div className="relative">
									<img src={imageUrl(formData.brandLogoUrl)} alt="Brand logo" className="w-20 h-20 object-cover rounded-2xl border border-[var(--border-color)]" />
									<button type="button" onClick={() => handleChange('brandLogoUrl', '')} className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center text-white text-xs">×</button>
								</div>
							) : (
								<button
									type="button"
									onClick={() => logoInputRef.current?.click()}
									disabled={uploadingLogo}
									className="w-20 h-20 rounded-2xl border border-[var(--border-color)] border-dashed flex items-center justify-center bg-[var(--background)] text-[var(--text-secondary)] hover:bg-[var(--card-bg)] transition-colors disabled:opacity-50"
								>
									{uploadingLogo ? <span className="text-xs">...</span> : <PhotoIcon className="w-8 h-8" />}
								</button>
							)}
							<span className="text-sm text-[var(--text-secondary)]">Upload brand logo (JPG, PNG, WebP)</span>
						</div>
					</div>

					<div>
						<label className="block text-sm font-medium text-[var(--foreground)] mb-2">
							Visual Description *
						</label>
						<textarea
							value={formData.visualDescription}
							onChange={(e) => handleChange('visualDescription', e.target.value)}
							className="w-full px-4 py-2 bg-[var(--background)] border border-[var(--border-color)] rounded-lg text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500 min-h-[100px]"
							required
						/>
					</div>

					<div>
						<label className="block text-sm font-medium text-[var(--foreground)] mb-2">
							Keywords / Triggers *
						</label>
						<input
							type="text"
							value={keywordsInput}
							onChange={(e) => {
								setKeywordsInput(e.target.value);
								const keywords = e.target.value
									.split(',')
									.map(k => k.trim())
									.filter(k => k.length > 0);
								handleChange('keywords', keywords);
							}}
							className="w-full px-4 py-2 bg-[var(--background)] border border-[var(--border-color)] rounded-lg text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
							placeholder="football, sport, children, play, game (comma-separated)"
							required
						/>
						<p className="text-xs text-[var(--text-secondary)] mt-1">
							Keywords that trigger this product in user prompts. Separate with commas. These words will match user prompts.
						</p>
						{formData.keywords && formData.keywords.length > 0 && (
							<div className="mt-2 flex flex-wrap gap-2">
								{formData.keywords.map((keyword, idx) => (
									<span
										key={idx}
										className="px-2 py-1 text-xs bg-primary-500/20 text-primary-600 rounded"
									>
										{keyword}
									</span>
								))}
							</div>
						)}
					</div>

					<div>
						<label className="block text-sm font-medium text-[var(--foreground)] mb-2">Category *</label>
						<select
							value={formData.category || ''}
							onChange={(e) => handleChange('category', e.target.value)}
							className="w-full px-4 py-2 bg-[var(--background)] border border-[var(--border-color)] rounded-lg text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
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
						<label className="block text-sm font-medium text-[var(--foreground)] mb-2">Languages (ad in video) *</label>
						<p className="text-xs text-[var(--text-secondary)] mb-2">Select languages in which to insert ads</p>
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

					<div className="grid grid-cols-2 gap-4">
						<div className="flex items-center gap-3">
							<label className="flex items-center gap-3 cursor-pointer">
								<span
									className="relative flex h-8 w-12 shrink-0 rounded-2xl transition-colors border border-white/20 bg-white/5"
									style={{ backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }}
									aria-hidden
								>
									<input
										type="checkbox"
										checked={formData.isActive}
										onChange={(e) => handleChange('isActive', e.target.checked)}
										className="sr-only peer"
									/>
									<span className="absolute left-1 top-1 h-6 w-6 rounded-xl bg-white/20 shadow transition-transform peer-checked:translate-x-4 peer-checked:bg-primary-500" />
								</span>
								<span className="text-sm text-white">Active</span>
							</label>
						</div>

						<div>
							<label className="block text-sm font-medium text-[var(--foreground)] mb-2">
								Priority (0-100, lower = higher priority)
							</label>
							<input
								type="number"
								min="0"
								max="100"
								value={formData.priority || 0}
								onChange={(e) => handleChange('priority', parseInt(e.target.value) || 0)}
								className="w-full px-4 py-2 bg-[var(--background)] border border-[var(--border-color)] rounded-lg text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary-500"
							/>
							<p className="text-xs text-[var(--text-secondary)] mt-1">
								Products with lower priority values are more likely to be selected
							</p>
						</div>
					</div>

					<div className="flex gap-3 pt-4">
						<button
							type="button"
							onClick={onClose}
							disabled={loading}
							className="flex-1 px-4 py-2 rounded-2xl border border-[var(--border-color)] text-[var(--foreground)] hover:bg-[var(--background)] transition-colors disabled:opacity-50"
						>
							Cancel
						</button>
						<button
							type="submit"
							disabled={loading}
							className="flex-1 px-4 py-2 rounded-2xl bg-primary-600 text-white hover:bg-primary-700 transition-colors disabled:opacity-50"
						>
							{loading ? 'Updating...' : 'Update Product'}
						</button>
					</div>
				</form>
			</div>
		</div>
	);
}

