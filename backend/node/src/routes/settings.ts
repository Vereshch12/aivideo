/**
 * API endpoints для настроек пользователя
 */
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { AuthenticatedRequest, authenticateToken } from '../middleware/auth';
import {
	getUserSettings,
	updateProfile,
	updateNotifications,
	updatePrivacy,
	updateAdditionalSettings,
	updateAvatarUrl,
} from '../services/settingsService';
import { asyncHandler, requireAuth, successResponse } from '../shared/middleware/route.helpers';
import { ValidationError } from '../shared/errors/app.error';

const router = express.Router();

// Создаем папку для аватаров если не существует
const avatarsPath = path.join(process.cwd(), 'uploads', 'avatars');
if (!fs.existsSync(avatarsPath)) {
	fs.mkdirSync(avatarsPath, { recursive: true });
}

// Настройка multer для загрузки аватаров
const upload = multer({
	storage: multer.diskStorage({
		destination: (req, file, cb) => {
			cb(null, avatarsPath);
		},
		filename: (req, file, cb) => {
			const userId = (req as AuthenticatedRequest).user?.userId;
			const ext = path.extname(file.originalname);
			const filename = `${userId}_${Date.now()}${ext}`;
			cb(null, filename);
		},
	}),
	limits: {
		fileSize: 5 * 1024 * 1024, // 5MB
	},
	fileFilter: (req, file, cb) => {
		const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
		if (allowedMimes.includes(file.mimetype)) {
			cb(null, true);
		} else {
			cb(new ValidationError('Only JPG, PNG, and WebP images are allowed'));
		}
	},
});

// GET /api/settings - получение всех настроек
router.get('/', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const settings = await getUserSettings(userId);
	successResponse(res, settings);
}));

// PUT /api/settings/profile - обновление профиля
router.put('/profile', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const { username, email, currentPassword, newPassword, confirmPassword, bio } = req.body;
	
	const profile = await updateProfile(userId, {
		username,
		email,
		currentPassword,
		newPassword,
		confirmPassword,
		bio,
	});
	
	successResponse(res, { profile });
}));

// PUT /api/settings/notifications - обновление настроек уведомлений
router.put('/notifications', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const { email, inApp } = req.body;
	
	const notifications = await updateNotifications(userId, { email, inApp });
	
	successResponse(res, { notifications });
}));

// PUT /api/settings/privacy - обновление настроек приватности
router.put('/privacy', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const { accountType, showPoints, showEmail, showJoinDate, showPostStats, allowUsernameSearch, showReputation } = req.body;
	
	const privacy = await updatePrivacy(userId, {
		accountType,
		showPoints,
		showEmail,
		showJoinDate,
		showPostStats,
		allowUsernameSearch,
		showReputation,
	});
	
	successResponse(res, { privacy });
}));

// PUT /api/settings/additional - обновление дополнительных настроек
router.put('/additional', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const { language, theme, autoplayVideos, defaultVideoQuality, autoSavePosts, showWarnings } = req.body;
	
	const settings = await updateAdditionalSettings(userId, {
		language,
		theme,
		autoplayVideos,
		defaultVideoQuality,
		autoSavePosts,
		showWarnings,
	});
	
	successResponse(res, { settings });
}));

// POST /api/settings/avatar - загрузка аватара
router.post(
	'/avatar',
	authenticateToken,
	upload.single('avatar'),
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		
		if (!req.file) {
			throw new ValidationError('No file uploaded');
		}

		// Удаляем старый аватар если есть
		const user = await import('../models/User').then(m => m.default.findById(userId));
		if (user?.avatarUrl) {
			const oldAvatarPath = path.join(avatarsPath, path.basename(user.avatarUrl));
			if (fs.existsSync(oldAvatarPath)) {
				fs.unlinkSync(oldAvatarPath);
			}
		}

		// Сохраняем новый аватар
		const avatarUrl = `/api/avatars/${req.file.filename}`;
		await updateAvatarUrl(userId, avatarUrl);

		successResponse(res, { avatarUrl });
	})
);

// DELETE /api/settings/avatar - удаление аватара
router.delete('/avatar', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	
	const user = await import('../models/User').then(m => m.default.findById(userId));
	if (user?.avatarUrl) {
		const oldAvatarPath = path.join(avatarsPath, path.basename(user.avatarUrl));
		if (fs.existsSync(oldAvatarPath)) {
			fs.unlinkSync(oldAvatarPath);
		}
	}

	await updateAvatarUrl(userId, '');
	successResponse(res, { avatarUrl: '' });
}));

export default router;
