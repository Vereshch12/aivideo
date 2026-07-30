'use client';

import { useState } from 'react';
import { settingsService } from '@/features/settings/api/settingsService';
import { Button } from '@/shared/ui/button/button';
import toast from 'react-hot-toast';

interface NotificationsSectionProps {
	notifications: {
		email: {
			enabled: boolean;
			newFollowers: boolean;
			newLikes: boolean;
			newComments: boolean;
			pointsReceived: boolean;
			pointsTransferred: boolean;
			newSubscriptions: boolean;
		};
		inApp: {
			enabled: boolean;
			likes: boolean;
			comments: boolean;
			followers: boolean;
			transfers: boolean;
			subscriptions: boolean;
		};
	};
	onUpdate: (updated: Partial<NotificationsSectionProps['notifications']>) => void;
}

export function NotificationsSection({ notifications, onUpdate }: NotificationsSectionProps) {
	const [localNotifications, setLocalNotifications] = useState(notifications);
	const [saving, setSaving] = useState(false);

	const handleToggle = (section: 'email' | 'inApp', field: string) => {
		setLocalNotifications(prev => {
			if (section === 'email') {
				const emailData = prev.email;
				const fieldKey = field as keyof typeof emailData;
				return {
					...prev,
					email: {
						...emailData,
						[fieldKey]: !emailData[fieldKey],
					},
				};
			} else {
				const inAppData = prev.inApp;
				const fieldKey = field as keyof typeof inAppData;
				return {
					...prev,
					inApp: {
						...inAppData,
						[fieldKey]: !inAppData[fieldKey],
					},
				};
			}
		});
	};

	const handleSave = async () => {
		setSaving(true);
		try {
			await settingsService.updateNotifications({
				email: localNotifications.email,
				inApp: localNotifications.inApp,
			});
			onUpdate(localNotifications);
			toast.success('Notification settings updated');
		} catch (error: any) {
			toast.error(error.message || 'Failed to update notifications');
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
			<h2 className="text-xl font-semibold text-[var(--foreground)] mb-6">Notifications</h2>
			
			<div className="space-y-8">
				{/* Email Notifications */}
				<div>
					<div className="flex items-center justify-between mb-4">
						<div>
							<h3 className="text-lg font-medium text-[var(--foreground)]">Email Notifications</h3>
							<p className="text-sm text-[var(--text-secondary)]">Receive notifications via email</p>
							<p className="text-xs text-purple-500 font-medium mt-1">Coming soon</p>
						</div>
						<ToggleSwitch
							checked={localNotifications.email.enabled}
							onChange={() => handleToggle('email', 'enabled')}
						/>
					</div>
					
					{localNotifications.email.enabled && (
						<div className="space-y-3 pl-4 border-l-2 border-[var(--border-color)]">
							<NotificationItem
								label="New Followers"
								checked={localNotifications.email.newFollowers}
								onChange={() => handleToggle('email', 'newFollowers')}
							/>
							<NotificationItem
								label="New Likes on Posts"
								checked={localNotifications.email.newLikes}
								onChange={() => handleToggle('email', 'newLikes')}
							/>
							<NotificationItem
								label="New Comments"
								checked={localNotifications.email.newComments}
								onChange={() => handleToggle('email', 'newComments')}
							/>
							<NotificationItem
								label="Points Received"
								checked={localNotifications.email.pointsReceived}
								onChange={() => handleToggle('email', 'pointsReceived')}
							/>
							<NotificationItem
								label="Points Transferred"
								checked={localNotifications.email.pointsTransferred}
								onChange={() => handleToggle('email', 'pointsTransferred')}
							/>
							<NotificationItem
								label="New Subscriptions"
								checked={localNotifications.email.newSubscriptions}
								onChange={() => handleToggle('email', 'newSubscriptions')}
							/>
						</div>
					)}
				</div>

				{/* In-App Notifications */}
				<div>
					<div className="flex items-center justify-between mb-4">
						<div>
							<h3 className="text-lg font-medium text-[var(--foreground)]">In-App Notifications</h3>
							<p className="text-sm text-[var(--text-secondary)]">Show popup notifications in the app</p>
							<p className="text-xs text-purple-500 font-medium mt-1">Coming soon</p>
						</div>
						<ToggleSwitch
							checked={localNotifications.inApp.enabled}
							onChange={() => handleToggle('inApp', 'enabled')}
						/>
					</div>
					
					{localNotifications.inApp.enabled && (
						<div className="space-y-3 pl-4 border-l-2 border-[var(--border-color)]">
							<NotificationItem
								label="Likes"
								checked={localNotifications.inApp.likes}
								onChange={() => handleToggle('inApp', 'likes')}
							/>
							<NotificationItem
								label="Comments"
								checked={localNotifications.inApp.comments}
								onChange={() => handleToggle('inApp', 'comments')}
							/>
							<NotificationItem
								label="Followers"
								checked={localNotifications.inApp.followers}
								onChange={() => handleToggle('inApp', 'followers')}
							/>
							<NotificationItem
								label="Point Transfers"
								checked={localNotifications.inApp.transfers}
								onChange={() => handleToggle('inApp', 'transfers')}
							/>
							<NotificationItem
								label="Subscriptions"
								checked={localNotifications.inApp.subscriptions}
								onChange={() => handleToggle('inApp', 'subscriptions')}
							/>
						</div>
					)}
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

function NotificationItem({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
	return (
		<div className="flex items-center justify-between">
			<span className="text-[var(--foreground)]">{label}</span>
			<button
				type="button"
				onClick={onChange}
				className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
					checked ? 'bg-primary-600' : 'bg-gray-300'
				}`}
			>
				<span
					className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
						checked ? 'translate-x-5' : 'translate-x-1'
					}`}
				/>
			</button>
		</div>
	);
}
