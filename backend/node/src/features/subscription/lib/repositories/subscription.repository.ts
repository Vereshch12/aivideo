/**
 * Репозиторий для работы с подписками (MongoDB)
 */

import { Types } from 'mongoose'
import Subscription from '../../../../models/Subscription'
import User from '../../../../models/User'

export interface SubscriptionRelation {
	follower: Types.ObjectId
	following: Types.ObjectId
	createdAt: Date
}

export interface ISubscriptionRepository {
	findByFollowerAndFollowing(followerId: string, followingId: string): Promise<SubscriptionRelation | null>
	create(followerId: string, followingId: string): Promise<void>
	delete(followerId: string, followingId: string): Promise<boolean>
	countFollowers(userId: string): Promise<number>
	countFollowing(userId: string): Promise<number>
	exists(followerId: string, followingId: string): Promise<boolean>
	getFollowers(userId: string, limit: number, offset: number): Promise<{ total: number; userIds: string[]; itemsMeta: { id: string; createdAt: Date }[] }>
	getFollowing(userId: string, limit: number, offset: number): Promise<{ total: number; userIds: string[]; itemsMeta: { id: string; createdAt: Date }[] }>
}

class SubscriptionRepository implements ISubscriptionRepository {
	private asObjectId(id: string): Types.ObjectId {
		if (!Types.ObjectId.isValid(id)) {
			throw new Error('Invalid user ID')
		}
		return new Types.ObjectId(id)
	}

	async findByFollowerAndFollowing(followerId: string, followingId: string): Promise<SubscriptionRelation | null> {
		const follower = this.asObjectId(followerId)
		const following = this.asObjectId(followingId)

		const sub = await Subscription.findOne({
			follower,
			following,
		})
			.select('_id')
			.lean()

		return sub as SubscriptionRelation | null
	}

	async create(followerId: string, followingId: string): Promise<void> {
		const follower = this.asObjectId(followerId)
		const following = this.asObjectId(followingId)

		await Subscription.create({
			follower,
			following,
		})
	}

	async delete(followerId: string, followingId: string): Promise<boolean> {
		const follower = this.asObjectId(followerId)
		const following = this.asObjectId(followingId)

		const deleted = await Subscription.findOneAndDelete({
			follower,
			following,
		})

		return !!deleted
	}

	async countFollowers(userId: string): Promise<number> {
		const following = this.asObjectId(userId)
		return await Subscription.countDocuments({ following })
	}

	async countFollowing(userId: string): Promise<number> {
		const follower = this.asObjectId(userId)
		return await Subscription.countDocuments({ follower })
	}

	async exists(followerId: string, followingId: string): Promise<boolean> {
		const follower = this.asObjectId(followerId)
		const following = this.asObjectId(followingId)

		const exists = await Subscription.exists({
			follower,
			following,
		})

		return !!exists
	}

	async getFollowers(userId: string, limit: number, offset: number): Promise<{ total: number; userIds: string[]; itemsMeta: { id: string; createdAt: Date }[] }> {
		const following = this.asObjectId(userId)

		const [total, relations] = await Promise.all([
			Subscription.countDocuments({ following }),
			Subscription.find({ following })
				.sort({ createdAt: -1 })
				.skip(offset)
				.limit(limit)
				.select('follower createdAt')
				.lean(),
		])

		const itemsMeta = relations
			.map(rel => {
				const id = rel.follower
				return id
					? {
							id: id.toString(),
							createdAt: rel.createdAt ?? new Date(),
						}
					: null
			})
			.filter((item): item is { id: string; createdAt: Date } => Boolean(item))

		return {
			total,
			userIds: itemsMeta.map(item => item.id),
			itemsMeta,
		}
	}

	async getFollowing(userId: string, limit: number, offset: number): Promise<{ total: number; userIds: string[]; itemsMeta: { id: string; createdAt: Date }[] }> {
		const follower = this.asObjectId(userId)

		const [total, relations] = await Promise.all([
			Subscription.countDocuments({ follower }),
			Subscription.find({ follower })
				.sort({ createdAt: -1 })
				.skip(offset)
				.limit(limit)
				.select('following createdAt')
				.lean(),
		])

		const itemsMeta = relations
			.map(rel => {
				const id = rel.following
				return id
					? {
							id: id.toString(),
							createdAt: rel.createdAt ?? new Date(),
						}
					: null
			})
			.filter((item): item is { id: string; createdAt: Date } => Boolean(item))

		return {
			total,
			userIds: itemsMeta.map(item => item.id),
			itemsMeta,
		}
	}
}

export const subscriptionRepository = new SubscriptionRepository()

