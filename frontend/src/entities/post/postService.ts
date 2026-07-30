import { apiClient } from '@/shared/api';
import { ApiResponse } from '@/shared/types';
import {
	FeedResponse,
	GeneratePostResponse,
	LikeResponse,
	Post,
	PostGenerationParameters,
	ViewResponse,
} from './types';

export class PostService {
	async generateVideo(
		prompt: string,
		llm_model: string = 'local',
		video_model?: string, // Опционально - может быть не указан при первой генерации сценария
		preferLocal: boolean = false,
		parameters: PostGenerationParameters = {},
		audioFile?: File,
		documentFile?: File
	): Promise<GeneratePostResponse> {
		try {
			// Если есть аудиофайл или документ, отправляем через FormData
			if (audioFile || documentFile) {
				const formData = new FormData();
				formData.append('prompt', prompt);
				formData.append('llm_model', llm_model);
				// Добавляем video_model только если он указан
				if (video_model) {
					formData.append('video_model', video_model);
				}
				formData.append('preferLocal', preferLocal.toString());
				formData.append('parameters', JSON.stringify(parameters));

				if (audioFile) {
					formData.append('audioFile', audioFile);
				}

				if (documentFile) {
					formData.append('documentFile', documentFile);
				}

				const response = await apiClient.post<ApiResponse<{ task: any }>>(
					'/api/generation/generate',
					formData
				);

				if (response.success && response.data?.task) {
					return {
						success: true,
						taskId: response.data.task.taskId || response.data.task.id,
						task: {
							taskId: response.data.task.taskId || response.data.task.id,
							status: response.data.task.status || 'completed',
							type: response.data.task.type,
							result: response.data.task.result,
						},
					};
				}
				return {
					success: false,
					error: response.error || 'Failed to start video generation',
				};
			} else {
			// Обычная отправка JSON
			// console.log(
			// 	'📡 [VideoService] Sending JSON request to /api/generation/generate',
			// 	{
			// 		prompt: prompt.substring(0, 50),
			// 		llm_model,
			// 		video_model: video_model || 'not specified',
			// 		preferLocal,
			// 	}
			// );

			const requestBody: any = {
				prompt,
				llm_model,
				parameters,
				preferLocal,
			};
			
			// Добавляем video_model только если он указан
			if (video_model) {
				requestBody.video_model = video_model;
			}

			const response = await apiClient.post<ApiResponse<{ task: any }>>(
				'/api/generation/generate',
				requestBody
			);

				// console.log('📥 [VideoService] Received response:', {
				// 	success: response.success,
				// 	hasData: !!response.data,
				// 	hasTask: !!response.data?.task,
				// 	taskStatus: response.data?.task?.status,
				// 	taskType: response.data?.task?.type,
				// 	hasResult: !!response.data?.task?.result,
				// 	resultKeys: response.data?.task?.result
				// 		? Object.keys(response.data.task.result)
				// 		: [],
				// 	videosCount: response.data?.task?.result?.videos?.length,
				// 	imagesCount: response.data?.task?.result?.images?.length,
				// 	savedMediaCount: response.data?.task?.result?.savedMedia?.length,
				// 	videos: response.data?.task?.result?.videos,
				// 	images: response.data?.task?.result?.images,
				// 	savedMedia: response.data?.task?.result?.savedMedia,
				// });

				if (response.success && response.data?.task) {
					return {
						success: true,
						taskId: response.data.task.taskId || response.data.task.id,
						task: {
							taskId: response.data.task.taskId || response.data.task.id,
							status: response.data.task.status || 'completed',
							type: response.data.task.type,
							result: response.data.task.result,
						},
					};
				}
				// console.error('❌ [VideoService] Response indicates failure:', {
				// 	success: response.success,
				// 	error: response.error,
				// 	hasData: !!response.data,
				// 	hasTask: !!response.data?.task,
				// });
				return {
					success: false,
					error: response.error || 'Failed to start video generation',
				};
			}
		} catch (error: any) {
			console.error('❌ [VideoService] Error generating video:', error);
			console.error('   Error details:', {
				message: error?.message,
				response: error?.response?.data,
				status: error?.response?.status,
				stack: error?.stack,
			});
			return {
				success: false,
				error:
					error?.response?.data?.error ||
					error?.message ||
					'Failed to start video generation',
			};
		}
	}

	async getTaskStatus(taskId: string, retries = 2) {
		let lastError: any;
		for (let attempt = 0; attempt <= retries; attempt++) {
			try {
				const response = await apiClient.get<ApiResponse<{ status: any }>>(
					`/api/generation/task/${taskId}`,
					retries
				);
				if (response.success && response.data) {
					return response.data.status;
				}
				throw new Error(response.error || 'Failed to get task status');
			} catch (error: any) {
				lastError = error;
				// Для 503 и 504 ошибок делаем retry с задержкой
				// 504 Gateway Timeout - это временная ошибка Nginx, нужно повторить
				if ((error?.response?.status === 503 || error?.response?.status === 504) && attempt < retries) {
					const delay = Math.min(500 * Math.pow(2, attempt), 2000); // Exponential backoff, max 2s
					await new Promise(resolve => setTimeout(resolve, delay));
					continue;
				}
				// Для ошибок Server Action - это известная проблема Next.js, пробрасываем как обычную ошибку
				if (error?.message?.includes('Server Action') || error?.message?.includes('workers')) {
					// Пробрасываем, но с пометкой что это известная проблема
					console.warn('Server Action error (known Next.js issue in production)');
				}
				// Для других ошибок пробрасываем сразу
				if (attempt === retries) {
					throw error;
				}
			}
		}
		throw lastError;
	}

	async getFeed(
		limit: number = 10,
		cursor?: number,
		excludePostIds?: string[],
		postType?: 'media' | 'prompt' | 'scenario'
	): Promise<FeedResponse> {
		try {
			const params = new URLSearchParams();
			params.append('limit', limit.toString());
			if (cursor) {
				params.append('cursor', cursor.toString());
			}
			if (excludePostIds && excludePostIds.length > 0) {
				excludePostIds.forEach(id => params.append('excludePostIds', id));
			}
			if (postType) {
				params.append('postType', postType);
			}

			const response = await apiClient.get<
				ApiResponse<{ posts: Post[]; nextCursor?: number; hasMore?: boolean }>
			>(`/api/feed?${params.toString()}`);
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
				error: response.error || 'Failed to load posts',
			};
		} catch (error: any) {
			console.error('Error fetching feed:', error);
			return {
				success: false,
				error: error?.response?.data?.error || 'Failed to load posts',
			};
		}
	}

	async recordView(
		postId: string,
		isRandomFeed: boolean = true
	): Promise<ViewResponse> {
		try {
			const response = await apiClient.post<
				ApiResponse<{ pointsEarned: number }>
			>('/api/feed/view', {
				postId,
				isRandomFeed,
				viewDurationSeconds: 5,
			});
			if (response.success && response.data) {
				return {
					success: true,
					pointsEarned: response.data.pointsEarned,
				};
			}
			return {
				success: false,
				error: response.error || 'Failed to record view',
			};
		} catch (error: any) {
			// Не логируем 401 ошибки для неавторизованных пользователей - это нормально
			if (error?.response?.status !== 401) {
				console.error('Error recording view:', error);
			}
			return {
				success: false,
				error: error?.response?.data?.error || 'Failed to record view',
			};
		}
	}

	async getMyPosts(limit: number = 8, cursor?: number, postType?: 'media' | 'prompt' | 'scenario'): Promise<FeedResponse> {
		try {
			const params = new URLSearchParams();
			params.append('limit', limit.toString());
			if (cursor) {
				params.append('cursor', cursor.toString());
			}
			if (postType) {
				params.append('postType', postType);
			}

			const response = await apiClient.get<
				ApiResponse<{ posts: Post[]; nextCursor?: number; hasMore?: boolean }>
			>(`/api/posts/my?${params.toString()}`);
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
				error: response.error || 'Failed to load my posts',
			};
		} catch (error: any) {
			console.error('Error fetching my posts:', error);
			return {
				success: false,
				error: error?.response?.data?.error || 'Failed to load my posts',
			};
		}
	}

	async likePost(postId: string): Promise<LikeResponse> {
		try {
			const response = await apiClient.post<
				ApiResponse<{ liked: boolean; likesCount: number }>
			>(`/api/posts/${postId}/like`, {});
			if (response.success && response.data) {
				return {
					success: true,
					liked: response.data.liked,
					likesCount: response.data.likesCount,
				};
			}
			return {
				success: false,
				likesCount: 0,
				liked: false,
				error: response.error || 'Failed to like post',
			};
		} catch (error: any) {
			console.error('Error liking post:', error);
			return {
				success: false,
				likesCount: 0,
				liked: false,
				error: error?.response?.data?.error || 'Failed to like post',
			};
		}
	}

	async unlikePost(postId: string): Promise<LikeResponse> {
		try {
			const response = await apiClient.delete<
				ApiResponse<{ liked: boolean; likesCount: number }>
			>(`/api/posts/${postId}/like`);
			if (response.success && response.data) {
				return {
					success: true,
					liked: response.data.liked,
					likesCount: response.data.likesCount,
				};
			}
			return {
				success: false,
				likesCount: 0,
				liked: false,
				error: response.error || 'Failed to unlike post',
			};
		} catch (error: any) {
			console.error('Error unliking post:', error);
			return {
				success: false,
				likesCount: 0,
				liked: false,
				error: error?.response?.data?.error || 'Failed to unlike post',
			};
		}
	}

	async estimateGenerationCost(
		llm_model: string = 'local',
		video_model?: string,
		parameters: PostGenerationParameters = {},
		prompt?: string
	): Promise<{ success: boolean; cost?: any; error?: string }> {
		try {
			const response = await apiClient.post<ApiResponse<{ cost: any }>>(
				'/api/generation/estimate-cost',
				{
					llm_model,
					video_model,
					parameters,
					prompt,
				}
			);

			if (response.success && response.data?.cost) {
				return {
					success: true,
					cost: response.data.cost,
				};
			}
			return {
				success: false,
				error: response.error || 'Failed to estimate cost',
			};
		} catch (error: any) {
			return {
				success: false,
				error: error?.response?.data?.error || error?.message || 'Failed to estimate cost',
			};
		}
	}

	async publishPrompt(prompt: string): Promise<{ success: boolean; postId?: string; error?: string }> {
		try {
			const response = await apiClient.post<ApiResponse<{ post: { id: string; createdAt: string } }>>(
				'/api/posts/prompt',
				{ prompt }
			);

			if (response.success && response.data?.post) {
				return {
					success: true,
					postId: String(response.data.post.id),
				};
			}
			return {
				success: false,
				error: response.error || 'Failed to publish prompt',
			};
		} catch (error: any) {
			return {
				success: false,
				error: error?.response?.data?.error || error?.message || 'Failed to publish prompt',
			};
		}
	}

	async publishScenario(scenario: any[], prompt?: string): Promise<{ success: boolean; postId?: string; error?: string }> {
		try {
			const response = await apiClient.post<ApiResponse<{ post: { id: string; createdAt: string } }>>(
				'/api/posts/scenario',
				{ scenario, prompt }
			);

			if (response.success && response.data?.post) {
				return {
					success: true,
					postId: String(response.data.post.id),
				};
			}
			return {
				success: false,
				error: response.error || 'Failed to publish scenario',
			};
		} catch (error: any) {
			return {
				success: false,
				error: error?.response?.data?.error || error?.message || 'Failed to publish scenario',
			};
		}
	}

	async getPostById(postId: string): Promise<{ success: boolean; post?: Post; error?: string }> {
		try {
			const response = await apiClient.get<ApiResponse<{ post: Post }>>(
				`/api/posts/${postId}`
			);
			if (response.success && response.data?.post) {
				return {
					success: true,
					post: response.data.post,
				};
			}
			return {
				success: false,
				error: response.error || 'Failed to load post',
			};
		} catch (error: any) {
			return {
				success: false,
				error: error?.response?.data?.error || error?.message || 'Failed to load post',
			};
		}
	}

	async saveGenerationSession(session: any): Promise<{ success: boolean; error?: string }> {
		try {
			// Сохраняем сессию в localStorage как fallback
			// В будущем можно добавить API endpoint для сохранения на сервере
			if (typeof window !== 'undefined') {
				const key = `generation_session_${session.mode || 'step-by-step'}`;
				localStorage.setItem(key, JSON.stringify(session));
			}
			return { success: true };
		} catch (error: any) {
			return {
				success: false,
				error: error?.message || 'Failed to save generation session',
			};
		}
	}

	async getGenerationSession(mode: 'step-by-step' | 'scenario-only' | 'video-from-scenario'): Promise<{ success: boolean; session?: any; error?: string }> {
		try {
			// Загружаем сессию из localStorage
			if (typeof window !== 'undefined') {
				const key = `generation_session_${mode}`;
				const stored = localStorage.getItem(key);
				if (stored) {
					try {
						const session = JSON.parse(stored);
						return { success: true, session };
					} catch (parseError) {
						return { success: false, error: 'Failed to parse session data' };
					}
				}
			}
			return { success: false, error: 'Session not found' };
		} catch (error: any) {
			return {
				success: false,
				error: error?.message || 'Failed to load generation session',
			};
		}
	}

	async deleteGenerationSession(sessionId: string): Promise<{ success: boolean; error?: string }> {
		try {
			// Удаляем сессию из localStorage
			if (typeof window !== 'undefined') {
				localStorage.removeItem(`generation_session_${sessionId}`);
			}
			return { success: true };
		} catch (error: any) {
			return {
				success: false,
				error: error?.message || 'Failed to delete generation session',
			};
		}
	}

	async clearGenerationSessions(mode?: 'step-by-step' | 'scenario-only' | 'video-from-scenario'): Promise<{ success: boolean; error?: string }> {
		try {
			// Очищаем сессии из localStorage
			if (typeof window !== 'undefined') {
				if (mode) {
					localStorage.removeItem(`generation_session_${mode}`);
				} else {
					// Очищаем все сессии
					const keys = Object.keys(localStorage);
					keys.forEach(key => {
						if (key.startsWith('generation_session_')) {
							localStorage.removeItem(key);
						}
					});
				}
			}
			return { success: true };
		} catch (error: any) {
			return {
				success: false,
				error: error?.message || 'Failed to clear generation sessions',
			};
		}
	}

	async deletePost(postId: string): Promise<{ success: boolean; error?: string }> {
		try {
			const response = await apiClient.delete<ApiResponse<{ message: string }>>(
				`/api/posts/${postId}`
			);
			if (response.success) {
				return {
					success: true,
				};
			}
			return {
				success: false,
				error: response.error || 'Failed to delete post',
			};
		} catch (error: any) {
			return {
				success: false,
				error: error?.response?.data?.error || error?.message || 'Failed to delete post',
			};
		}
	}

	async checkDuplicatePost(
		postType: 'media' | 'prompt' | 'scenario',
		data: {
			prompt?: string | null;
			scenario?: any[] | null;
			originalPrompt?: string | null;
			originalScenario?: any | null;
		}
	): Promise<{ success: boolean; isDuplicate?: boolean; error?: string }> {
		try {
			const response = await apiClient.post<ApiResponse<{ isDuplicate: boolean }>>(
				'/api/posts/check-duplicate',
				{
					postType,
					prompt: data.prompt || data.originalPrompt,
					scenario: data.scenario || data.originalScenario,
					originalPrompt: data.originalPrompt,
					originalScenario: data.originalScenario,
				}
			);
			if (response.success && response.data) {
				return {
					success: true,
					isDuplicate: response.data.isDuplicate,
				};
			}
			return {
				success: false,
				isDuplicate: true,
				error: response.error || 'Duplicate post detected',
			};
		} catch (error: any) {
			// Если сервер вернул 400, значит это дубликат
			if (error?.response?.status === 400) {
				return {
					success: false,
					isDuplicate: true,
					error: error?.response?.data?.error || 'Duplicate post detected',
				};
			}
			return {
				success: false,
				isDuplicate: false,
				error: error?.response?.data?.error || error?.message || 'Failed to check duplicate',
			};
		}
	}

}

export const postService = new PostService();
