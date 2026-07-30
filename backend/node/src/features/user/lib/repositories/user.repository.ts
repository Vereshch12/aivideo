/**
 * Репозиторий для работы с пользователями (MongoDB)
 */

import { Types } from 'mongoose'
import User, { IUserDocument } from '../../../../models/User'
import { PublicUserSummary } from '../../../../types/common'

export interface UserLeanDoc {
	_id: any
	username: string
	pointsBalance?: number
	reputation?: number
	createdAt?: Date
	isActive?: boolean
	avatarUrl?: string
}

export interface IUserRepository {
	findById(id: string): Promise<IUserDocument | null>
	findByEmail(email: string): Promise<IUserDocument | null>
	findByUsername(username: string): Promise<IUserDocument | null>
	findByIds(ids: string[]): Promise<IUserDocument[]>
	searchByUsername(query: string, limit: number): Promise<UserLeanDoc[]>
	create(data: { username: string; email: string; passwordHash: string }): Promise<IUserDocument>
	updatePointsBalance(userId: string, amount: number): Promise<boolean>
	toPublicUserSummary(doc: UserLeanDoc): PublicUserSummary
	getPublicUsersMapByIds(userIds: Array<string | null | undefined>): Promise<Record<string, PublicUserSummary>>
}

class UserRepository implements IUserRepository {
	async findById(id: string): Promise<IUserDocument | null> {
		return await User.findById(id).exec()
	}

	async findByEmail(email: string): Promise<IUserDocument | null> {
		return await User.findOne({ email: email.toLowerCase() }).exec()
	}

	async findByUsername(username: string): Promise<IUserDocument | null> {
		return await User.findOne({ username: username.trim() }).exec()
	}

	async findByIds(ids: string[]): Promise<IUserDocument[]> {
		if (ids.length === 0) return []
		return await User.find({ _id: { $in: ids } }).exec()
	}

	async searchByUsername(query: string, limit: number): Promise<UserLeanDoc[]> {
		const trimmed = (query || '').trim()
		if (!trimmed) return []

		const regex = new RegExp('^' + trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')

		const users = await User.find({ username: regex })
			.select('username pointsBalance reputation createdAt avatarUrl')
			.sort({ username: 1 })
			.limit(limit)
			.lean()

		return users as UserLeanDoc[]
	}

	async create(data: { username: string; email: string; passwordHash: string }): Promise<IUserDocument> {
		const user = new User({
			username: data.username.trim(),
			email: data.email.toLowerCase().trim(),
			passwordHash: data.passwordHash,
		})
		return await user.save()
	}

	async updatePointsBalance(userId: string, amount: number): Promise<boolean> {
		const result = await User.updateOne(
			{ _id: userId },
			{ $inc: { pointsBalance: amount } }
		).exec()
		return result.modifiedCount > 0
	}

	toPublicUserSummary(doc: UserLeanDoc): PublicUserSummary {
		const rawId = doc?._id
		const id =
			typeof rawId === 'string'
				? rawId
				: rawId && typeof (rawId as Types.ObjectId).toString === 'function'
					? (rawId as Types.ObjectId).toString()
					: String(rawId ?? '')

		return {
			id,
			username: doc.username,
			pointsBalance: doc.pointsBalance ?? undefined,
			reputation: doc.reputation ?? undefined,
			createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
			avatarUrl: doc.avatarUrl ?? undefined,
		}
	}

	async getPublicUsersMapByIds(userIds: Array<string | null | undefined>): Promise<Record<string, PublicUserSummary>> {
		const normalizedIds = Array.from(
			new Set(
				userIds
					.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
					.map(id => id.trim())
			)
		)

		if (normalizedIds.length === 0) {
			return {}
		}

		// Разделяем ID на валидные ObjectId и невалидные (например, "anonymous_user")
		const validObjectIds: string[] = []
		const invalidIds: string[] = []

		for (const id of normalizedIds) {
			if (Types.ObjectId.isValid(id)) {
				validObjectIds.push(id)
			} else {
				invalidIds.push(id)
			}
		}

		const result: Record<string, PublicUserSummary> = {}

		// Запрашиваем только валидные ObjectId из MongoDB
		if (validObjectIds.length > 0) {
			const rawUsers = await User.find({ _id: { $in: validObjectIds } })
				.select('username pointsBalance reputation createdAt avatarUrl')
				.lean()

			const usersArray = Array.isArray(rawUsers) ? rawUsers : []
			for (const rawUser of usersArray) {
				const summary = this.toPublicUserSummary(rawUser as UserLeanDoc)
				if (summary.id) {
					result[summary.id] = summary
				}
			}
		}

		// Для невалидных ID создаем дефолтные объекты пользователей
		for (const invalidId of invalidIds) {
			// Для "anonymous_user" создаем специальный объект
			if (invalidId === 'anonymous_user') {
				result[invalidId] = {
					id: invalidId,
					username: 'Anonymous',
					pointsBalance: undefined,
					reputation: undefined,
					createdAt: undefined,
				}
			} else {
				// Для других невалидных ID создаем дефолтный объект
				result[invalidId] = {
					id: invalidId,
					username: 'Unknown User',
					pointsBalance: undefined,
					reputation: undefined,
					createdAt: undefined,
				}
			}
		}

		return result
	}
}

export const userRepository = new UserRepository()

