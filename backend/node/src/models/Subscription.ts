import { Schema, Document, Model, Types } from 'mongoose'
import mongoose from '../db/mongo'

export interface ISubscription {
	follower: Types.ObjectId
	following: Types.ObjectId
	createdAt?: Date
}

export interface ISubscriptionDocument extends ISubscription, Document {}

const SubscriptionSchema = new Schema<ISubscriptionDocument>(
	{
		follower: {
			type: Schema.Types.ObjectId,
			ref: 'User',
			required: true,
			// индексы создаются через SubscriptionSchema.index() ниже
		},
		following: {
			type: Schema.Types.ObjectId,
			ref: 'User',
			required: true,
			// индексы создаются через SubscriptionSchema.index() ниже
		},
	},
	{
		timestamps: { createdAt: true, updatedAt: false },
	}
)

// Гарантируем уникальность пары подписчик → автор
SubscriptionSchema.index({ follower: 1, following: 1 }, { unique: true })
// Индексы для быстрых выборок списков
SubscriptionSchema.index({ following: 1, createdAt: -1 })
SubscriptionSchema.index({ follower: 1, createdAt: -1 })

const Subscription =
	(mongoose.models.Subscription as Model<ISubscriptionDocument>) ||
	mongoose.model('Subscription', SubscriptionSchema)

export default Subscription


