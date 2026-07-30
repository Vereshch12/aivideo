import { Post } from "../post";

export interface User {
	id: string;
	username: string;
	email: string;
	pointsBalance: number;
	avatarUrl?: string;
	referralCode?: string | null;
	referralBonus?: number;
}

export interface PublicUserProfile {
	id: string;
	username: string;
	pointsBalance?: number;
	reputation?: number;
	joinedAt?: string;
	avatarUrl?: string;
}

export interface UserProfileResponse extends Partial<UserProfilePayload> {
	success: boolean;
	error?: string;
}

export interface UserSearchResponse {
	success: boolean;
	users?: PublicUserProfile[];
	error?: string;
}

export interface FollowResponse {
	success: boolean;
	status?: 'followed' | 'already-following' | 'unfollowed' | 'not-following';
	targetUserId?: string;
	followersCount?: number;
	error?: string;
	code?: string;
}

export interface RelationshipListResponse extends RelationshipListPayload {
	success: boolean;
	error?: string;
}

export interface RelationshipSummary {
	followersCount: number;
	followingCount: number;
	isViewerFollowing: boolean;
	isViewerFollowed: boolean;
}

export interface RelationshipListItem {
	user: PublicUserProfile;
	followedAt: string;
}

export interface RelationshipListPayload {
	total: number;
	items: RelationshipListItem[];
}

export interface UserProfileStats {
	postCount: number;
	totalViews: number;
	lastPostAt: string | null;
}

export interface UserProfilePayload {
	user: PublicUserProfile;
	stats: UserProfileStats;
	posts: Post[];
	relationships: RelationshipSummary;
}
