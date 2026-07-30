/**
 * Сервис для работы с пользователями (lookup)
 */
import { PublicUserSummary } from '../types/common'
import { userRepository } from '../features/user/lib/repositories/user.repository'

export type UserLeanDoc = {
	_id: any
	username: string
	pointsBalance?: number
	reputation?: number
	createdAt?: Date
	isActive?: boolean
}

export const toPublicUserSummary = (doc: UserLeanDoc): PublicUserSummary => {
	return userRepository.toPublicUserSummary(doc)
}

/**
 * Унифицированный кэшированный маппинг пользователей по идентификаторам.
 * Возвращает словарь { userId: PublicUserSummary }.
 */
export const getPublicUsersMapByIds = async (
	userIds: Array<string | null | undefined>
): Promise<Record<string, PublicUserSummary>> => {
	return await userRepository.getPublicUsersMapByIds(userIds)
}


