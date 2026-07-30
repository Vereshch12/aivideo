import { PublicUserSummary } from '../types/common'
import { getPublicUsersMapByIds } from './userLookupService'
import { userRepository } from '../features/user/lib/repositories/user.repository'
import { subscriptionRepository } from '../features/subscription/lib/repositories/subscription.repository'

export class SubscriptionError extends Error {
	public readonly code: string
	public readonly statusCode: number

	constructor(code: string, message: string, statusCode = 400) {
		super(message)
		this.code = code
		this.statusCode = statusCode
	}
}

const findUserByUsername = async (username: string) => {
	const trimmed = (username || '').trim()
	if (!trimmed) {
		throw new SubscriptionError('USERNAME_REQUIRED', 'Имя пользователя обязательно')
	}

	const user = await userRepository.findByUsername(trimmed)

	if (!user) {
		throw new SubscriptionError('USER_NOT_FOUND', 'Пользователь не найден', 404)
	}

	return {
		_id: user._id,
		username: user.username,
		isActive: user.isActive,
	}
}

export interface FollowResult {
	created: boolean
	targetUserId: string
	followersCount: number
}

export interface UnfollowResult {
	removed: boolean
	targetUserId: string
	followersCount: number
}

export interface RelationshipListItem {
	user: PublicUserSummary
	followedAt: string
}

export interface RelationshipListPayload {
	total: number
	items: RelationshipListItem[]
}

export interface RelationshipSummary {
	followersCount: number
	followingCount: number
	isViewerFollowing: boolean
	isViewerFollowed: boolean
}

export const followUserByUsername = async (
	followerId: string,
	targetUsername: string
): Promise<FollowResult> => {
	const targetUser = await findUserByUsername(targetUsername)
	const targetId = String(targetUser._id)

	if (followerId === targetId) {
		throw new SubscriptionError('SELF_FOLLOW_FORBIDDEN', 'Нельзя подписаться на себя')
	}

	const existing = await subscriptionRepository.findByFollowerAndFollowing(followerId, targetId)

	if (existing) {
		const followersCount = await subscriptionRepository.countFollowers(targetId)
		return {
			created: false,
			targetUserId: targetId,
			followersCount,
		}
	}

	await subscriptionRepository.create(followerId, targetId)

	const followersCount = await subscriptionRepository.countFollowers(targetId)

	return {
		created: true,
		targetUserId: targetId,
		followersCount,
	}
}

export const unfollowUserByUsername = async (
	followerId: string,
	targetUsername: string
): Promise<UnfollowResult> => {
	const targetUser = await findUserByUsername(targetUsername)
	const targetId = String(targetUser._id)

	const deleted = await subscriptionRepository.delete(followerId, targetId)

	const followersCount = await subscriptionRepository.countFollowers(targetId)

	return {
		removed: deleted,
		targetUserId: targetId,
		followersCount,
	}
}

const normalizeLimit = (raw?: number): number => {
	if (!raw || Number.isNaN(raw)) return 20
	return Math.min(Math.max(raw, 1), 50)
}

const normalizeOffset = (raw?: number): number => {
	if (!raw || Number.isNaN(raw)) return 0
	return Math.max(raw, 0)
}

export const getFollowersList = async (
	targetUsername: string,
	options: { limit?: number; offset?: number } = {}
): Promise<RelationshipListPayload> => {
	const targetUser = await findUserByUsername(targetUsername)
	const targetId = String(targetUser._id)

	const normalizedLimit = normalizeLimit(options.limit)
	const normalizedOffset = normalizeOffset(options.offset)

	const { total, userIds, itemsMeta } = await subscriptionRepository.getFollowers(
		targetId,
		normalizedLimit,
		normalizedOffset
	)

	const usersMap = await getPublicUsersMapByIds(userIds)

	const items: RelationshipListItem[] = itemsMeta
		.map(item => {
			const user = usersMap[item.id]
			if (!user) return null
			return {
				user,
				followedAt: item.createdAt.toISOString(),
			}
		})
		.filter((item): item is RelationshipListItem => Boolean(item))

	return { total, items }
}

export const getFollowingList = async (
	targetUsername: string,
	options: { limit?: number; offset?: number } = {}
): Promise<RelationshipListPayload> => {
	const targetUser = await findUserByUsername(targetUsername)
	const targetId = String(targetUser._id)

	const normalizedLimit = normalizeLimit(options.limit)
	const normalizedOffset = normalizeOffset(options.offset)

	const { total, userIds, itemsMeta } = await subscriptionRepository.getFollowing(
		targetId,
		normalizedLimit,
		normalizedOffset
	)

	const usersMap = await getPublicUsersMapByIds(userIds)

	const items: RelationshipListItem[] = itemsMeta
		.map(item => {
			const user = usersMap[item.id]
			if (!user) return null
			return {
				user,
				followedAt: item.createdAt.toISOString(),
			}
		})
		.filter((item): item is RelationshipListItem => Boolean(item))

	return { total, items }
}

export const getRelationshipSummary = async (
	targetUserId: string,
	viewerId?: string
): Promise<RelationshipSummary> => {
	const viewerIdValid = viewerId && viewerId !== targetUserId ? viewerId : null

	const [followersCount, followingCount, viewerFollowing, viewerFollowed] = await Promise.all([
		subscriptionRepository.countFollowers(targetUserId),
		subscriptionRepository.countFollowing(targetUserId),
		viewerIdValid
			? subscriptionRepository.exists(viewerIdValid, targetUserId)
			: Promise.resolve(false),
		viewerIdValid
			? subscriptionRepository.exists(targetUserId, viewerIdValid)
			: Promise.resolve(false),
	])

	return {
		followersCount,
		followingCount,
		isViewerFollowing: Boolean(viewerFollowing),
		isViewerFollowed: Boolean(viewerFollowed),
	}
}


