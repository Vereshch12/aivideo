import { apiClient } from '@/shared/api';
import { ApiResponse } from '@/shared/types';

export interface UserSettings {
	profile: {
		username: string;
		email: string;
		bio: string;
		avatarUrl: string;
	};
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
	privacy: {
		accountType: 'public' | 'private';
		showPoints: boolean;
		showEmail: boolean;
		showJoinDate: boolean;
		showPostStats: boolean;
		allowUsernameSearch: boolean;
		showReputation: boolean;
	};
	settings: {
		language: string;
		theme: string;
		autoplayVideos: boolean;
		defaultVideoQuality: string;
		autoSavePosts: boolean;
		showWarnings: boolean;
	};
}

export interface UpdateProfileData {
	username?: string;
	email?: string;
	currentPassword?: string;
	newPassword?: string;
	confirmPassword?: string;
	bio?: string;
}

export class SettingsService {
	async getSettings(): Promise<UserSettings> {
		const response = await apiClient.get<ApiResponse<UserSettings>>('/api/settings');
		if (response.success && response.data) {
			return response.data;
		}
		throw new Error(response.error || 'Failed to load settings');
	}

	async updateProfile(data: UpdateProfileData): Promise<{ profile: UserSettings['profile'] }> {
		const response = await apiClient.put<ApiResponse<{ profile: UserSettings['profile'] }>>(
			'/api/settings/profile',
			data
		);
		if (response.success && response.data) {
			return response.data;
		}
		throw new Error(response.error || 'Failed to update profile');
	}

	async updateNotifications(data: {
		email?: Partial<UserSettings['notifications']['email']>;
		inApp?: Partial<UserSettings['notifications']['inApp']>;
	}): Promise<{ notifications: UserSettings['notifications'] }> {
		const response = await apiClient.put<ApiResponse<{ notifications: UserSettings['notifications'] }>>(
			'/api/settings/notifications',
			data
		);
		if (response.success && response.data) {
			return response.data;
		}
		throw new Error(response.error || 'Failed to update notifications');
	}

	async updatePrivacy(data: Partial<UserSettings['privacy']>): Promise<{ privacy: UserSettings['privacy'] }> {
		const response = await apiClient.put<ApiResponse<{ privacy: UserSettings['privacy'] }>>(
			'/api/settings/privacy',
			data
		);
		if (response.success && response.data) {
			return response.data;
		}
		throw new Error(response.error || 'Failed to update privacy settings');
	}

	async updateAdditionalSettings(data: Partial<UserSettings['settings']>): Promise<{ settings: UserSettings['settings'] }> {
		const response = await apiClient.put<ApiResponse<{ settings: UserSettings['settings'] }>>(
			'/api/settings/additional',
			data
		);
		if (response.success && response.data) {
			return response.data;
		}
		throw new Error(response.error || 'Failed to update settings');
	}

	async uploadAvatar(file: File): Promise<{ avatarUrl: string }> {
		const formData = new FormData();
		formData.append('avatar', file);
		
		const response = await apiClient.post<ApiResponse<{ avatarUrl: string }>>(
			'/api/settings/avatar',
			formData
		);
		if (response.success && response.data) {
			return response.data;
		}
		throw new Error(response.error || 'Failed to upload avatar');
	}

	async removeAvatar(): Promise<void> {
		const response = await apiClient.delete<ApiResponse<void>>('/api/settings/avatar');
		if (!response.success) {
			throw new Error(response.error || 'Failed to remove avatar');
		}
	}
}

export const settingsService = new SettingsService();
