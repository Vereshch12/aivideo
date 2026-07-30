export interface Comment {
	id: string;
	videoId: string;
	userId: string;
	text: string;
	createdAt: string;
	updatedAt: string;
	user?: {
		id: string;
		username: string;
		avatarUrl?: string;
	};
}

export interface CommentsResponse {
  success: boolean;
  comments: Comment[];
  error?: string;
}

export interface CommentResponse {
  success: boolean;
  comment: Comment;
  error?: string;
}