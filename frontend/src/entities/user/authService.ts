import { apiClient } from "@/shared/api";
import { ApiResponse } from "@/shared/types";
import { User } from "./types";

export interface ReferralBonusInfo {
	amount: number;
	referrerUsername: string | null;
}

export interface AuthResponse {
	success: boolean;
	user?: User;
	referralBonus?: ReferralBonusInfo;
	error?: string;
}

export class AuthService {
	async register(
		username: string,
		email: string,
		password: string,
		referralCode?: string
	): Promise<AuthResponse> {
		try {
			const response = await apiClient.post<ApiResponse<{ user: User; referralBonus?: ReferralBonusInfo }>>(
				'/api/auth/register',
				{
					username,
					email,
					password,
					...(referralCode && referralCode.trim() ? { referralCode: referralCode.trim() } : {}),
				}
			);

			if (response.success && response.data?.user) {
				apiClient.notifyAuthenticated();
				return {
					success: true,
					user: response.data.user,
					referralBonus: response.data.referralBonus,
				};
			}

			return {
				success: false,
				error: response.error || 'Registration failed. Please try again.',
			};
		} catch (error: any) {
			console.error('Registration error:', error);
			return {
				success: false,
				error:
					error?.response?.data?.error ||
					'Registration failed. Please try again.',
			};
		}
	}

	async login(email: string, password: string): Promise<AuthResponse & { banned?: boolean; bannedUntil?: string | null; isPermanent?: boolean; banReason?: string }> {
		try {
			const response = await apiClient.post<ApiResponse<{ user: User }>>(
				'/api/auth/login',
				{
					email,
					password,
				}
			);

			if (response.success && response.data?.user) {
				apiClient.notifyAuthenticated();
				return {
					success: true,
					user: response.data.user,
				};
			}

			return {
				success: false,
				error: response.error || 'Login failed. Please check your credentials.',
			};
		} catch (error: any) {
			console.error('Login error:', error);
			
			// Проверяем, является ли ошибка бана
			const errorData = error?.response?.data;
			if (errorData?.banned) {
				return {
					success: false,
					error: errorData.error || 'Account banned',
					banned: true,
					bannedUntil: errorData.bannedUntil || null,
					isPermanent: errorData.isPermanent || false,
					banReason: errorData.banReason || 'No reason provided',
				};
			}

			return {
				success: false,
				error:
					error?.response?.data?.error ||
					'Login failed. Please check your credentials.',
			};
		}
	}

	async logout(): Promise<void> {
		try {
			await apiClient.post('/api/auth/logout', {});
		} catch (error) {
			console.error('Logout error:', error);
		}
	}

	async getCurrentUser(): Promise<User | null> {
		try {
			const res = await apiClient.get<ApiResponse<{ user: User }>>(
				'/api/auth/me'
			);
			return res.success && res.data?.user ? res.data.user : null;
		} catch (error: any) {
			// Если пользователь забанен, выбрасываем специальную ошибку
			const errorData = error?.response?.data;
			if (errorData?.banned) {
				throw {
					type: 'banned',
					banned: true,
					bannedUntil: errorData.bannedUntil || null,
					isPermanent: errorData.isPermanent || false,
					banReason: errorData.banReason || 'No reason provided',
				};
			}
			return null;
		}
	}

	async isAuthenticated(): Promise<boolean> {
		return this.getCurrentUser().then(Boolean);
	}

	async generateReferralCode(): Promise<AuthResponse> {
		try {
			const response = await apiClient.post<ApiResponse<{ referralCode: string; user: User }>>(
				'/api/auth/referral-code',
				{}
			);

			if (response.success && response.data?.referralCode && response.data?.user) {
				return {
					success: true,
					user: response.data.user,
				};
			}

			return {
				success: false,
				error: response.error || 'Failed to generate referral code',
			};
		} catch (error: any) {
			console.error('Generate referral code error:', error);
			return {
				success: false,
				error:
					error?.response?.data?.error ||
					'Failed to generate referral code',
			};
		}
	}
}

export const authService = new AuthService();
