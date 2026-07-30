import { apiClient } from "@/shared/api";
import { ApiResponse } from "@/shared/types";
import { UserProfileResponse, UserProfilePayload, UserSearchResponse, PublicUserProfile, FollowResponse, RelationshipListResponse } from "./types";

class UsersService {
	async getProfile(
		username: string,
		limit: number = 8
	): Promise<UserProfileResponse> {
		try {
			const response = await apiClient.get<ApiResponse<UserProfilePayload>>(
				`/api/users/${username}?limit=${limit}`
			);
			if (response.success && response.data) {
				return {
					...response.data,
					success: true,
				};
			}
			return {
				success: false,
				error: response.error || 'Failed to load user profile',
			};
		} catch (error: any) {
			console.error('Error fetching profile:', error);
			return {
				success: false,
				error: error?.response?.data?.error || 'Failed to load user profile',
			};
		}
	}

	async getProfilePosts(
		username: string,
		limit: number = 8,
		cursor?: number,
		postType?: 'media' | 'prompt' | 'scenario'
	): Promise<{ success: boolean; posts?: any[]; nextCursor?: number; hasMore?: boolean; error?: string }> {
		try {
			const params = new URLSearchParams();
			params.append('limit', limit.toString());
			if (cursor) {
				params.append('cursor', cursor.toString());
			}
			if (postType) {
				params.append('postType', postType);
			}

			const response = await apiClient.get<ApiResponse<{ posts: any[]; nextCursor?: number; hasMore?: boolean }>>(
				`/api/users/${username}?${params.toString()}`
			);
			if (response.success && response.data) {
				return {
					success: true,
					posts: response.data.posts,
					nextCursor: response.data.nextCursor,
					hasMore: response.data.hasMore,
				};
			}
			return {
				success: false,
				error: response.error || 'Failed to load profile posts',
			};
		} catch (error: any) {
			console.error('Error fetching profile posts:', error);
			return {
				success: false,
				error: error?.response?.data?.error || 'Failed to load profile posts',
			};
		}
	}

	async searchUsers(
		query: string,
		limit: number = 10
	): Promise<UserSearchResponse> {
		try {
			const encoded = encodeURIComponent(query);
			const response = await apiClient.get<
				ApiResponse<{ users: PublicUserProfile[] }>
			>(`/api/users/search?query=${encoded}&limit=${limit}`);
			if (response.success && response.data) {
				return {
					success: true,
					users: response.data.users,
				};
			}
			return {
				success: false,
				error: response.error || 'Failed to search users',
			};
		} catch (error: any) {
			console.error('Error searching users:', error);
			return {
				success: false,
				error: error?.response?.data?.error || 'Failed to search users',
			};
		}
	}

	async follow(username: string): Promise<FollowResponse> {
		try {
			const response = await apiClient.post<
				ApiResponse<{
					status: string;
					targetUserId: string;
					followersCount: number;
				}>
			>(`/api/users/${username}/follow`, {});
			if (response.success && response.data) {
				return {
					success: true,
					status: response.data.status as any,
					targetUserId: response.data.targetUserId,
					followersCount: response.data.followersCount,
				};
			}
			return {
				success: false,
				error: response.error || 'Не удалось подписаться на пользователя',
			};
		} catch (error: any) {
			console.error('Error following user:', error);
			return {
				success: false,
				error:
					error?.response?.data?.error ||
					'Не удалось подписаться на пользователя',
			};
		}
	}

	async unfollow(username: string): Promise<FollowResponse> {
		try {
			const response = await apiClient.delete<
				ApiResponse<{
					status: string;
					targetUserId: string;
					followersCount: number;
				}>
			>(`/api/users/${username}/follow`);
			if (response.success && response.data) {
				return {
					success: true,
					status: response.data.status as any,
					targetUserId: response.data.targetUserId,
					followersCount: response.data.followersCount,
				};
			}
			return {
				success: false,
				error: response.error || 'Не удалось отписаться от пользователя',
			};
		} catch (error: any) {
			console.error('Error unfollowing user:', error);
			return {
				success: false,
				error:
					error?.response?.data?.error ||
					'Не удалось отписаться от пользователя',
			};
		}
	}

	async getFollowers(
		username: string,
		params: { limit?: number; offset?: number } = {}
	): Promise<RelationshipListResponse> {
		try {
			const limit = params.limit ?? 20;
			const offset = params.offset ?? 0;
			const response = await apiClient.get<
				ApiResponse<{ total: number; items: any[] }>
			>(`/api/users/${username}/followers?limit=${limit}&offset=${offset}`);
			if (response.success && response.data) {
				return {
					success: true,
					total: response.data.total,
					items: response.data.items,
				};
			}
			return {
				success: false,
				total: 0,
				items: [],
				error: response.error || 'Не удалось загрузить подписчиков',
			};
		} catch (error: any) {
			console.error('Error fetching followers:', error);
			return {
				success: false,
				total: 0,
				items: [],
				error:
					error?.response?.data?.error || 'Не удалось загрузить подписчиков',
			};
		}
	}

	async getFollowing(
		username: string,
		params: { limit?: number; offset?: number } = {}
	): Promise<RelationshipListResponse> {
		try {
			const limit = params.limit ?? 20;
			const offset = params.offset ?? 0;
			const response = await apiClient.get<
				ApiResponse<{ total: number; items: any[] }>
			>(`/api/users/${username}/following?limit=${limit}&offset=${offset}`);
			if (response.success && response.data) {
				return {
					success: true,
					total: response.data.total,
					items: response.data.items,
				};
			}
			return {
				success: false,
				total: 0,
				items: [],
				error: response.error || 'Не удалось загрузить подписки',
			};
		} catch (error: any) {
			console.error('Error fetching followings:', error);
			return {
				success: false,
				total: 0,
				items: [],
				error: error?.response?.data?.error || 'Не удалось загрузить подписки',
			};
		}
	}
}

export const usersService = new UsersService();
