/**
 * Сервис для работы с настройками пользователя
 */
import User from '../models/User';
import bcrypt from 'bcryptjs';
import { ValidationError, NotFoundError } from '../shared/errors/app.error';

export interface UpdateProfileData {
	username?: string;
	email?: string;
	currentPassword?: string;
	newPassword?: string;
	confirmPassword?: string;
	bio?: string;
}

export interface UpdateNotificationsData {
	email?: {
		enabled?: boolean;
		newFollowers?: boolean;
		newLikes?: boolean;
		newComments?: boolean;
		pointsReceived?: boolean;
		pointsTransferred?: boolean;
		newSubscriptions?: boolean;
	};
	inApp?: {
		enabled?: boolean;
		likes?: boolean;
		comments?: boolean;
		followers?: boolean;
		transfers?: boolean;
		subscriptions?: boolean;
	};
}

export interface UpdatePrivacyData {
	accountType?: 'public' | 'private';
	showPoints?: boolean;
	showEmail?: boolean;
	showJoinDate?: boolean;
	showPostStats?: boolean;
	allowUsernameSearch?: boolean;
	showReputation?: boolean;
}

export interface UpdateAdditionalSettingsData {
	language?: string;
	theme?: string;
	autoplayVideos?: boolean;
	defaultVideoQuality?: string;
	autoSavePosts?: boolean;
	showWarnings?: boolean;
}

/**
 * Получение всех настроек пользователя
 */
export const getUserSettings = async (userId: string) => {
	const user = await User.findById(userId);
	if (!user) {
		throw new NotFoundError('User not found');
	}

	return {
		profile: {
			username: user.username,
			email: user.email,
			bio: user.bio || '',
			avatarUrl: user.avatarUrl || '',
		},
		notifications: user.notifications || {
			email: {
				enabled: true,
				newFollowers: true,
				newLikes: true,
				newComments: true,
				pointsReceived: true,
				pointsTransferred: true,
				newSubscriptions: true,
			},
			inApp: {
				enabled: true,
				likes: true,
				comments: true,
				followers: true,
				transfers: true,
				subscriptions: true,
			},
		},
		privacy: user.privacy || {
			accountType: 'public',
			showPoints: true,
			showEmail: false,
			showJoinDate: true,
			showPostStats: true,
			allowUsernameSearch: true,
			showReputation: true,
		},
		settings: user.settings || {
			language: 'en',
			theme: 'auto',
			autoplayVideos: true,
			defaultVideoQuality: 'auto',
			autoSavePosts: false,
			showWarnings: true,
		},
	};
};

/**
 * Обновление профиля пользователя
 */
export const updateProfile = async (userId: string, data: UpdateProfileData) => {
	const user = await User.findById(userId);
	if (!user) {
		throw new NotFoundError('User not found');
	}

	// Валидация username
	if (data.username) {
		const trimmedUsername = data.username.trim();
		if (trimmedUsername.length < 3 || trimmedUsername.length > 50) {
			throw new ValidationError('Username must be between 3 and 50 characters');
		}
		
		// Проверка уникальности
		const existingUser = await User.findOne({ 
			username: trimmedUsername,
			_id: { $ne: userId }
		});
		if (existingUser) {
			throw new ValidationError('Username already taken');
		}
		user.username = trimmedUsername;
	}

	// Валидация email
	if (data.email) {
		const trimmedEmail = data.email.trim().toLowerCase();
		const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
		if (!emailRegex.test(trimmedEmail)) {
			throw new ValidationError('Invalid email format');
		}
		
		// Проверка уникальности
		const existingUser = await User.findOne({ 
			email: trimmedEmail,
			_id: { $ne: userId }
		});
		if (existingUser) {
			throw new ValidationError('Email already taken');
		}
		user.email = trimmedEmail;
	}

	// Валидация и обновление пароля
	if (data.newPassword) {
		if (!data.currentPassword) {
			throw new ValidationError('Current password is required to change password');
		}

		// Проверка текущего пароля
		const isPasswordValid = await bcrypt.compare(data.currentPassword, user.passwordHash);
		if (!isPasswordValid) {
			throw new ValidationError('Current password is incorrect');
		}

		// Проверка совпадения нового пароля и подтверждения
		if (data.newPassword !== data.confirmPassword) {
			throw new ValidationError('New password and confirmation do not match');
		}

		// Валидация длины пароля
		if (data.newPassword.length < 6) {
			throw new ValidationError('Password must be at least 6 characters long');
		}

		// Хэширование нового пароля
		user.passwordHash = await bcrypt.hash(data.newPassword, 10);
	}

	// Обновление bio
	if (data.bio !== undefined) {
		const trimmedBio = data.bio.trim();
		if (trimmedBio.length > 500) {
			throw new ValidationError('Bio must be 500 characters or less');
		}
		user.bio = trimmedBio;
	}

	await user.save();

	return {
		username: user.username,
		email: user.email,
		bio: user.bio || '',
		avatarUrl: user.avatarUrl || '',
	};
};

/**
 * Обновление настроек уведомлений
 */
export const updateNotifications = async (userId: string, data: UpdateNotificationsData) => {
	const user = await User.findById(userId);
	if (!user) {
		throw new NotFoundError('User not found');
	}

	if (!user.notifications) {
		user.notifications = {
			email: {},
			inApp: {},
		};
	}

	if (data.email) {
		user.notifications.email = {
			...user.notifications.email,
			...data.email,
		};
	}

	if (data.inApp) {
		user.notifications.inApp = {
			...user.notifications.inApp,
			...data.inApp,
		};
	}

	await user.save();

	return user.notifications;
};

/**
 * Обновление настроек приватности
 */
export const updatePrivacy = async (userId: string, data: UpdatePrivacyData) => {
	const user = await User.findById(userId);
	if (!user) {
		throw new NotFoundError('User not found');
	}

	if (!user.privacy) {
		user.privacy = {};
	}

	if (data.accountType && !['public', 'private'].includes(data.accountType)) {
		throw new ValidationError('Invalid account type');
	}

	user.privacy = {
		...user.privacy,
		...data,
	};

	await user.save();

	return user.privacy;
};

/**
 * Обновление дополнительных настроек
 */
export const updateAdditionalSettings = async (userId: string, data: UpdateAdditionalSettingsData) => {
	const user = await User.findById(userId);
	if (!user) {
		throw new NotFoundError('User not found');
	}

	if (!user.settings) {
		user.settings = {};
	}

	user.settings = {
		...user.settings,
		...data,
	};

	await user.save();

	return user.settings;
};

/**
 * Обновление URL аватара
 */
export const updateAvatarUrl = async (userId: string, avatarUrl: string) => {
	const user = await User.findById(userId);
	if (!user) {
		throw new NotFoundError('User not found');
	}

	user.avatarUrl = avatarUrl;
	await user.save();

	return avatarUrl;
};
