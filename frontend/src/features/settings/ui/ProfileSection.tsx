'use client';

import { useState } from 'react';
import { settingsService, UpdateProfileData } from '@/features/settings/api/settingsService';
import { Button } from '@/shared/ui/button/button';
import { Input } from '@/shared/ui/input/input';
import toast from 'react-hot-toast';

interface ProfileSectionProps {
	profile: {
		username: string;
		email: string;
		bio: string;
		avatarUrl: string;
	};
	onUpdate: (updated: Partial<ProfileSectionProps['profile']>) => void;
}

export function ProfileSection({ profile, onUpdate }: ProfileSectionProps) {
	const [formData, setFormData] = useState({
		username: profile.username,
		email: profile.email,
		bio: profile.bio || '',
		currentPassword: '',
		newPassword: '',
		confirmPassword: '',
	});
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [saving, setSaving] = useState(false);

	const validate = () => {
		const newErrors: Record<string, string> = {};

		if (formData.username.trim().length < 3) {
			newErrors.username = 'Username must be at least 3 characters';
		}
		if (formData.username.trim().length > 50) {
			newErrors.username = 'Username must be less than 50 characters';
		}

		const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
		if (!emailRegex.test(formData.email)) {
			newErrors.email = 'Invalid email format';
		}

		if (formData.bio.length > 500) {
			newErrors.bio = 'Bio must be 500 characters or less';
		}

		if (formData.newPassword) {
			if (!formData.currentPassword) {
				newErrors.currentPassword = 'Current password is required';
			}
			if (formData.newPassword.length < 6) {
				newErrors.newPassword = 'Password must be at least 6 characters';
			}
			if (formData.newPassword !== formData.confirmPassword) {
				newErrors.confirmPassword = 'Passwords do not match';
			}
		}

		setErrors(newErrors);
		return Object.keys(newErrors).length === 0;
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		
		if (!validate()) {
			return;
		}

		setSaving(true);
		try {
			const updateData: UpdateProfileData = {
				username: formData.username.trim() !== profile.username ? formData.username.trim() : undefined,
				email: formData.email.trim() !== profile.email ? formData.email.trim() : undefined,
				bio: formData.bio.trim() !== profile.bio ? formData.bio.trim() : undefined,
			};

			if (formData.newPassword) {
				updateData.currentPassword = formData.currentPassword;
				updateData.newPassword = formData.newPassword;
				updateData.confirmPassword = formData.confirmPassword;
			}

			// Удаляем undefined поля
			Object.keys(updateData).forEach(key => {
				if (updateData[key as keyof UpdateProfileData] === undefined) {
					delete updateData[key as keyof UpdateProfileData];
				}
			});

			if (Object.keys(updateData).length === 0) {
				toast.success('No changes to save');
				setSaving(false);
				return;
			}

			const result = await settingsService.updateProfile(updateData);
			onUpdate(result.profile);
			
			// Очищаем поля пароля
			setFormData(prev => ({
				...prev,
				currentPassword: '',
				newPassword: '',
				confirmPassword: '',
			}));

			toast.success('Profile updated successfully');
		} catch (error: any) {
			const errorMessage = error?.response?.data?.error || error.message || 'Failed to update profile';
			toast.error(errorMessage);
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="bg-[var(--card-bg)] rounded-2xl p-6 border border-[var(--border-color)]">
			<h2 className="text-xl font-semibold text-[var(--foreground)] mb-6">Edit Profile</h2>
			
			<form onSubmit={handleSubmit} className="space-y-4">
				<Input
					label="Username"
					value={formData.username}
					onChange={(e) => {
						setFormData(prev => ({ ...prev, username: e.target.value }));
						if (errors.username) setErrors(prev => ({ ...prev, username: '' }));
					}}
					error={errors.username}
					disabled={saving}
				/>

				<Input
					label="Email"
					type="email"
					value={formData.email}
					onChange={(e) => {
						setFormData(prev => ({ ...prev, email: e.target.value }));
						if (errors.email) setErrors(prev => ({ ...prev, email: '' }));
					}}
					error={errors.email}
					disabled={saving}
				/>

				<div>
					<label className="block text-sm font-medium text-[var(--foreground)] mb-1">
						Bio
					</label>
					<textarea
						value={formData.bio}
						onChange={(e) => {
							setFormData(prev => ({ ...prev, bio: e.target.value }));
							if (errors.bio) setErrors(prev => ({ ...prev, bio: '' }));
						}}
						rows={4}
						maxLength={500}
						disabled={saving}
						className={`w-full px-4 py-2.5 border rounded-lg bg-[var(--card-bg)] text-[var(--foreground)] placeholder:text-[var(--text-secondary)] focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors ${
							errors.bio ? 'border-red-500' : 'border-[var(--border-color)]'
						}`}
						placeholder="Tell us about yourself..."
					/>
					{errors.bio && <p className="mt-1 text-sm text-red-500">{errors.bio}</p>}
					<p className="mt-1 text-sm text-[var(--text-secondary)]">
						{formData.bio.length}/500 characters
					</p>
				</div>

				<div className="pt-4 border-t border-[var(--border-color)]">
					<h3 className="text-lg font-medium text-[var(--foreground)] mb-4">Change Password</h3>
					
					<Input
						label="Current Password"
						type="password"
						value={formData.currentPassword}
						onChange={(e) => {
							setFormData(prev => ({ ...prev, currentPassword: e.target.value }));
							if (errors.currentPassword) setErrors(prev => ({ ...prev, currentPassword: '' }));
						}}
						error={errors.currentPassword}
						disabled={saving}
					/>

					<Input
						label="New Password"
						type="password"
						value={formData.newPassword}
						onChange={(e) => {
							setFormData(prev => ({ ...prev, newPassword: e.target.value }));
							if (errors.newPassword) setErrors(prev => ({ ...prev, newPassword: '' }));
						}}
						error={errors.newPassword}
						disabled={saving}
					/>

					<Input
						label="Confirm New Password"
						type="password"
						value={formData.confirmPassword}
						onChange={(e) => {
							setFormData(prev => ({ ...prev, confirmPassword: e.target.value }));
							if (errors.confirmPassword) setErrors(prev => ({ ...prev, confirmPassword: '' }));
						}}
						error={errors.confirmPassword}
						disabled={saving}
					/>
				</div>

				<div className="flex justify-end pt-4">
					<Button type="submit" disabled={saving} isLoading={saving}>
						Save Changes
					</Button>
				</div>
			</form>
		</div>
	);
}
