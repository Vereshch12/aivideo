import { create } from 'zustand';
import { apiClient } from '@/shared/api';
import { authService, ReferralBonusInfo } from '@/entities/user';
import { User } from '@/entities/user';

interface AuthState {
	user: User | null;
	isAuthenticated: boolean;
	loading: boolean;
	error: string | null;
	banned?: boolean;
	bannedUntil?: string | null;
	isPermanent?: boolean;
	banReason?: string;
	initialize: () => Promise<void>;
	login: (email: string, password: string) => Promise<boolean>;
	register: (
		username: string,
		email: string,
		password: string,
		referralCode?: string
	) => Promise<{ success: boolean; referralBonus?: ReferralBonusInfo }>;
	logout: () => Promise<void>;
	refreshUser: () => Promise<void>;
	handleTokenRefresh: () => Promise<boolean>;
}

// Флаг для предотвращения повторных вызовов initialize
let isInitializing = false;

export const useAuthStore = create<AuthState>((set, get) => ({
	user: null,
	isAuthenticated: false,
	loading: true,
	error: null,

	initialize: async () => {
		// Предотвращаем повторные вызовы
		if (isInitializing) {
			return;
		}
		isInitializing = true;

		set({ loading: true, error: null });
		try {
			const user = await authService.getCurrentUser();
			if (user) {
				// Если пользователь успешно получен, значит он не забанен - сбрасываем все флаги бана
				set({ 
					user, 
					isAuthenticated: true, 
					loading: false, 
					error: null, 
					banned: false,
					bannedUntil: undefined,
					isPermanent: false,
					banReason: undefined,
				});
				return;
			}
			const refreshed = await get().handleTokenRefresh();
			if (refreshed) {
				const userAfter = await authService.getCurrentUser();
				if (userAfter) {
					set({
						user: userAfter,
						isAuthenticated: true,
						loading: false,
						error: null,
						banned: false,
						bannedUntil: undefined,
						isPermanent: false,
						banReason: undefined,
					});
					return;
				}
			}
			set({
				user: null,
				isAuthenticated: false,
				loading: false,
				error: null,
				banned: false,
				bannedUntil: undefined,
				isPermanent: false,
				banReason: undefined,
			});
		} catch (error: any) {
			// Проверяем, является ли ошибка бана
			if (error?.type === 'banned') {
				set({
					user: null,
					isAuthenticated: false,
					loading: false,
					error: 'Account banned',
					banned: true,
					bannedUntil: error.bannedUntil || null,
					isPermanent: error.isPermanent || false,
					banReason: error.banReason || 'No reason provided',
				});
				return;
			}
			console.error('Error initializing auth:', error);
			set({
				user: null,
				isAuthenticated: false,
				loading: false,
				error: 'Failed to initialize authentication',
				banned: false,
				bannedUntil: undefined,
				isPermanent: false,
				banReason: undefined,
			});
		} finally {
			isInitializing = false;
		}
	},

	login: async (email: string, password: string) => {
		set({ loading: true, error: null, banned: false });
		try {
			const response = await authService.login(email, password);
			if (response.success && response.user) {
				apiClient.notifyAuthenticated();
				set({
					user: response.user,
					isAuthenticated: true,
					loading: false,
					error: null,
					banned: false,
				});
				return true;
			} else if (response.banned) {
				set({
					user: null,
					isAuthenticated: false,
					loading: false,
					error: response.error || 'Account banned',
					banned: true,
					bannedUntil: response.bannedUntil || null,
					isPermanent: response.isPermanent || false,
					banReason: response.banReason || 'No reason provided',
				});
				return false;
			} else {
				set({
					error: response.error || 'Login failed',
					loading: false,
					banned: false,
				});
				return false;
			}
		} catch (error) {
			const errorMessage =
				error instanceof Error ? error.message : 'Unknown error';
			set({
				error: errorMessage,
				loading: false,
				banned: false,
			});
			return false;
		}
	},

	register: async (
		username: string,
		email: string,
		password: string,
		referralCode?: string
	) => {
		set({ loading: true, error: null });
		try {
			const response = await authService.register(
				username,
				email,
				password,
				referralCode
			);
			if (response.success && response.user) {
				apiClient.notifyAuthenticated();
				
				// Устанавливаем баланс СРАЗУ из ответа (до вызова loadBalance в Providers)
				const { usePointsStore } = await import('@/features/points/model/usePointsStore');
				// Используем welcomeBonus из ответа или вычисляем (для обратной совместимости)
				// УБЕЖДАЕМСЯ что все значения - числа!
				const rawWelcomeBonus = (response as any).welcomeBonus ?? response.referralBonus?.amount ?? response.user.pointsBalance ?? 10;
				const welcomeBonus = typeof rawWelcomeBonus === 'number' ? rawWelcomeBonus : parseFloat(String(rawWelcomeBonus)) || 10;
				
				const rawUserBalance = response.user.pointsBalance ?? welcomeBonus;
				const userBalance = typeof rawUserBalance === 'number' ? rawUserBalance : parseFloat(String(rawUserBalance)) || welcomeBonus;
				
				// Убеждаемся что баланс правильный (не 0, не NaN, не Infinity)
				const finalBalance = (Number.isFinite(userBalance) && userBalance > 0) ? userBalance : welcomeBonus;
				
				// Устанавливаем баланс синхронно и синхронно обновляем кеш
				usePointsStore.setState({ 
					balance: finalBalance,
					loading: false 
				});
				
				// Обновляем внутренний кеш времени загрузки баланса, чтобы не перезаписывать
				const { updateBalanceCacheTime } = await import('@/features/points/model/usePointsStore');
				updateBalanceCacheTime();
				
				// НЕ отправляем событие welcomeBonusAwarded здесь - оно будет отправлено из LoginForm
				// чтобы не было двойного начисления
				
				set({
					user: response.user,
					isAuthenticated: true,
					loading: false,
					error: null,
				});
				return { 
					success: true, 
					referralBonus: response.referralBonus,
					welcomeBonus: welcomeBonus // Возвращаем сумму для показа уведомления
				};
			} else {
				set({
					error: response.error || 'Registration failed',
					loading: false,
				});
				return { success: false };
			}
		} catch (error) {
			const errorMessage =
				error instanceof Error ? error.message : 'Unknown error';
			set({
				error: errorMessage,
				loading: false,
			});
			return { success: false };
		}
	},

	logout: async () => {
		try {
			await authService.logout();
			set({
				user: null,
				isAuthenticated: false,
				error: null,
			});
			// Не делаем автоматический редирект - пользователь остается на текущей странице
			// Если страница требует авторизации, редирект сделает соответствующий компонент
		} catch (error) {
			console.error('Error logging out:', error);
			set({
				user: null,
				isAuthenticated: false,
				error: null,
			});
		}
	},

	refreshUser: async () => {
		set({ loading: true, error: null });
		try {
			const user = await authService.getCurrentUser();
			if (user) {
				// Если пользователь успешно получен, значит он не забанен
				set({
					user,
					isAuthenticated: true,
					loading: false,
					error: null,
					banned: false,
					bannedUntil: undefined,
					isPermanent: false,
					banReason: undefined,
				});
			} else {
				set({
					user: null,
					isAuthenticated: false,
					loading: false,
					error: null,
					banned: false,
				});
			}
		} catch (error: any) {
			// Проверяем, является ли ошибка бана
			if (error?.type === 'banned') {
				set({
					user: null,
					isAuthenticated: false,
					loading: false,
					error: 'Account banned',
					banned: true,
					bannedUntil: error.bannedUntil || null,
					isPermanent: error.isPermanent || false,
					banReason: error.banReason || 'No reason provided',
				});
			} else {
				console.error('Error refreshing user:', error);
				set({
					loading: false,
					error: 'Failed to refresh user data',
					banned: false,
				});
			}
		}
	},

	handleTokenRefresh: async () => {
		try {
			// Refresh endpoint возвращает { success: true, user: ... } напрямую, без data
			const response = await apiClient.post<{
				success: boolean;
				user?: User;
				error?: string;
			}>('/api/auth/refresh', {});

			if (response.success && response.user) {
				set({
					user: response.user,
					isAuthenticated: true,
					error: null,
				});
				return true;
			} else {
				await get().logout();
				return false;
			}
		} catch (error: any) {
			// Не логируем 401 ошибки для неавторизованных пользователей - это нормально
			if (error?.response?.status !== 401) {
				console.error('Token refresh failed:', error);
			}
			await get().logout();
			return false;
		}
	},
}));
