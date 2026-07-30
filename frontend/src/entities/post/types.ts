export interface Post {
	id: string;
	caption: string;
	description?: string | null;
	postType?: 'media' | 'prompt' | 'scenario';
	createdAt?: string;
	likesCount?: number;
	isLiked?: boolean;
	commentsCount?: number;
	media: PostMedia[];
	user?: {
		id: string;
		username: string;
		pointsBalance?: number;
		reputation?: number;
		avatarUrl?: string;
	};
}

export interface PostMedia {
	id: string;
	type: 'video' | 'image';
	url: string;
	thumbnailUrl?: string | null;
	orderIndex: number;
	duration?: number | null;
	width?: number | null;
	height?: number | null;
	fps?: number | null;
}

// State для общей ленты (feed всех пользователей)
export interface PostState {
	posts: Post[];
	currentPostIndex: number;
	isLoading: boolean;
	isLoadingMore: boolean; // Загрузка дополнительных публикаций
	error: string | null;
	nextCursor?: number; // Курсор для следующей загрузки
	hasMore: boolean; // Есть ли еще публикации для загрузки
	loadFeed: (reset?: boolean) => Promise<void>;
	loadMoreFeed: () => Promise<void>; // Загрузка следующей порции
	recordView: (postId: string) => Promise<ViewResponse | undefined>;
	nextPost: () => void;
	prevPost: () => void;
	setCurrentPost: (index: number) => void;
}

// State для постов текущего пользователя (профиль)
export interface MyPostsState {
	posts: Post[];
	currentPostIndex: number;
	isLoading: boolean;
	isLoadingMore: boolean;
	error: string | null;
	nextCursor?: number;
	hasMore: boolean;
	loadMyPosts: (reset?: boolean, postType?: 'media' | 'prompt' | 'scenario') => Promise<void>;
	loadMoreMyPosts: (postType?: 'media' | 'prompt' | 'scenario') => Promise<void>;
	nextPost: () => void;
	prevPost: () => void;
	setCurrentPost: (index: number) => void;
}
export interface GeneratePostResponse {
	success: boolean;
	taskId?: string;
	task?: {
		taskId: string;
		status: string;
		type?: string;
		result?: {
			script?: Array<{
				scene: number;
				description: string;
				image_prompt?: string;
			}>;
			images?: string[];
			prompt?: string;
			metadata?: any;
			savedMedia?: Array<{
				mediaType: 'video' | 'image';
				mediaUrl: string;
				thumbnailUrl?: string;
				orderIndex: number;
				fileSizeBytes?: number;
				width?: number;
				height?: number;
			}>;
			caption?: string;
			description?: string;
			postId?: number;
		};
	};
	error?: string;
}

export interface LikeResponse {
	success: boolean;
	likesCount: number;
	liked: boolean;
	error?: string;
}

export interface ViewResponse {
	success: boolean;
	pointsEarned?: number;
	error?: string;
}

export interface FeedResponse {
	success: boolean;
	posts?: Post[];
	nextCursor?: number; // Курсор для следующей загрузки
	hasMore?: boolean; // Есть ли еще видео
	error?: string;
}

export interface PostGenerationParameters {
	duration?: number; // в секундах
	sceneCount?: number; // количество сцен
	scenario?: Array<{ scene: number; description: string; duration?: number }>; // готовый сценарий с длительностями
	generateVideo?: boolean; // генерировать ли видео или только сценарий
	aspectRatio?: '9:16' | '16:9' | '1:1'; // ориентация видео
	style?: 'realistic' | 'animated' | '3d' | 'drawn' | 'minimalistic';
	mood?: 'happy' | 'serious' | 'dramatic' | 'calm' | 'energetic';
	language?: string; // код языка (ru, en, zh, etc.)
	voiceGender?: 'male' | 'female';
	voiceSpeed?: 'slow' | 'normal' | 'fast';
	musicGenre?: 'electronic' | 'classical' | 'rock' | 'jazz' | 'none';
	subtitles?: boolean;
	resolution?: '720p' | '1080p' | '4k';
	fps?: 24 | 30 | 60;
	customAudioFile?: File | string; // загруженный аудиофайл или URL
	documentFile?: File | string; // загруженный документ (PDF, DOC, DOCX, TXT) с информацией для видео
}
