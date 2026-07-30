'use client';

import { useState } from 'react';
import { settingsService } from '@/features/settings/api/settingsService';
import { Button } from '@/shared/ui/button/button';
import toast from 'react-hot-toast';

interface PrivacySectionProps {
	privacy: {
		accountType: 'public' | 'private';
		showPoints: boolean;
		showEmail: boolean;
		showJoinDate: boolean;
		showPostStats: boolean;
		allowUsernameSearch: boolean;
		showReputation: boolean;
	};
	onUpdate: (updated: Partial<PrivacySectionProps['privacy']>) => void;
}

export function PrivacySection({ privacy, onUpdate }: PrivacySectionProps) {
	const [localPrivacy, setLocalPrivacy] = useState(privacy);
	const [saving, setSaving] = useState(false);

	const handleToggle = (field: keyof typeof localPrivacy) => {
		if (field === 'accountType') {
			setLocalPrivacy(prev => ({
				...prev,
				accountType: prev.accountType === 'public' ? 'private' : 'public',
			}));
		} else {
			setLocalPrivacy(prev => ({
				...prev,
				[field]: !prev[field],
			}));
		}
	};

	const handleSave = async () => {
		setSaving(true);
		try {
			await settingsService.updatePrivacy(localPrivacy);
			onUpdate(localPrivacy);
			toast.success('Privacy settings updated');
		} catch (error: any) {
			toast.error(error.message || 'Failed to update privacy settings');
		} finally {
			setSaving(false);
		}
	};

	const ToggleSwitch = ({ checked, onChange }: { checked: boolean; onChange: () => void }) => (
		<button
			type="button"
			onClick={onChange}
			className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
				checked ? 'bg-primary-600' : 'bg-gray-300'
			}`}
		>
			<span
				className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
					checked ? 'translate-x-6' : 'translate-x-1'
				}`}
			/>
		</button>
	);

	return (
		<div className="bg-[var(--card-bg)] rounded-2xl p-6 border border-[var(--border-color)]">
			<h2 className="text-xl font-semibold text-[var(--foreground)] mb-6">Privacy</h2>
			
			<div className="space-y-6">
				<div className="flex items-center justify-between">
					<div>
						<h3 className="text-lg font-medium text-[var(--foreground)]">Account Type</h3>
						<p className="text-sm text-[var(--text-secondary)]">
							{localPrivacy.accountType === 'public' 
								? 'Anyone can see your profile and posts' 
								: 'Only approved followers can see your profile and posts'}
						</p>
						<p className="text-xs text-purple-500 font-medium mt-1">Coming soon</p>
					</div>
					<div className="flex gap-2">
						<button
							type="button"
							onClick={() => handleToggle('accountType')}
							className={`px-4 py-2 rounded-lg transition-colors ${
								localPrivacy.accountType === 'public'
									? 'bg-primary-600 text-white'
									: 'bg-[var(--card-bg)] text-[var(--foreground)] border border-[var(--border-color)]'
							}`}
						>
							Public
						</button>
						<button
							type="button"
							onClick={() => handleToggle('accountType')}
							className={`px-4 py-2 rounded-lg transition-colors ${
								localPrivacy.accountType === 'private'
									? 'bg-primary-600 text-white'
									: 'bg-[var(--card-bg)] text-[var(--foreground)] border border-[var(--border-color)]'
							}`}
						>
							Private
						</button>
					</div>
				</div>

				<div className="space-y-4 pt-4 border-t border-[var(--border-color)]">
					<PrivacyItem
						label="Show Points Balance on Profile"
						description="Display your points balance on your public profile"
						checked={localPrivacy.showPoints}
						onChange={() => handleToggle('showPoints')}
						comingSoon
					/>
					<PrivacyItem
						label="Show Email on Profile"
						description="Display your email address on your public profile"
						checked={localPrivacy.showEmail}
						onChange={() => handleToggle('showEmail')}
						comingSoon
					/>
					<PrivacyItem
						label="Show Join Date"
						description="Display when you joined the platform"
						checked={localPrivacy.showJoinDate}
						onChange={() => handleToggle('showJoinDate')}
						comingSoon
					/>
					<PrivacyItem
						label="Show Post Statistics"
						description="Display post count and statistics on your profile"
						checked={localPrivacy.showPostStats}
						onChange={() => handleToggle('showPostStats')}
						comingSoon
					/>
					<PrivacyItem
						label="Allow Username Search"
						description="Allow others to find you by searching your username"
						checked={localPrivacy.allowUsernameSearch}
						onChange={() => handleToggle('allowUsernameSearch')}
						comingSoon
					/>
					<PrivacyItem
						label="Show Reputation"
						description="Display your reputation score on your profile"
						checked={localPrivacy.showReputation}
						onChange={() => handleToggle('showReputation')}
						comingSoon
					/>
				</div>
			</div>

			<div className="flex justify-end pt-6 border-t border-[var(--border-color)] mt-6">
				<Button onClick={handleSave} disabled={saving} isLoading={saving}>
					Save Changes
				</Button>
			</div>
		</div>
	);
}

function PrivacyItem({ label, description, checked, onChange, comingSoon }: { 
	label: string; 
	description: string; 
	checked: boolean; 
	onChange: () => void;
	comingSoon?: boolean;
}) {
	return (
		<div className="flex items-center justify-between">
			<div className="flex-1">
				<p className="text-[var(--foreground)] font-medium">{label}</p>
				<p className="text-sm text-[var(--text-secondary)]">{description}</p>
				{comingSoon && (
					<p className="text-xs text-purple-500 font-medium mt-1">Coming soon</p>
				)}
			</div>
			<button
				type="button"
				onClick={onChange}
				className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ml-4 ${
					checked ? 'bg-primary-600' : 'bg-gray-300'
				}`}
			>
				<span
					className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
						checked ? 'translate-x-6' : 'translate-x-1'
					}`}
				/>
			</button>
		</div>
	);
}
