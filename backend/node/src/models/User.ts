import { Model, Schema, Document, Types } from 'mongoose';
import mongoose from '../db/mongo';


export interface IUser {
	username: string
	email: string
	passwordHash: string
	pointsBalance?: number
	reputation?: number
	isActive?: boolean
	bio?: string
	avatarUrl?: string
	// Notification settings
	notifications?: {
		email?: {
			enabled?: boolean
			newFollowers?: boolean
			newLikes?: boolean
			newComments?: boolean
			pointsReceived?: boolean
			pointsTransferred?: boolean
			newSubscriptions?: boolean
		}
		inApp?: {
			enabled?: boolean
			likes?: boolean
			comments?: boolean
			followers?: boolean
			transfers?: boolean
			subscriptions?: boolean
		}
	}
	// Privacy settings
	privacy?: {
		accountType?: 'public' | 'private'
		showPoints?: boolean
		showEmail?: boolean
		showJoinDate?: boolean
		showPostStats?: boolean
		allowUsernameSearch?: boolean
		showReputation?: boolean
	}
	// Additional settings
	settings?: {
		language?: string
		theme?: string
		autoplayVideos?: boolean
		defaultVideoQuality?: string
		autoSavePosts?: boolean
		showWarnings?: boolean
	}
	referralCode?: string
	referredBy?: string
	referralBonus?: number // Бонус, который этот пользователь дает приглашенным (по умолчанию 15)
	referralEarningsThisMonth?: number // Заработанные реферальные поинты в текущем месяце
	referralMonthResetDate?: Date // Дата сброса месячного лимита (1 число месяца или день регистрации + месяц)
	referralBalanceAtReset?: number // Баланс на момент сброса лимита (для вычисления 25% лимита)
	// Ban fields
	bannedUntil?: Date | null // Дата окончания бана (undefined/null = не забанен, дата >= 2099 = постоянный бан)
	banReason?: string // Причина бана
	bannedBy?: string // ID администратора, который забанил
	createdAt?: Date
	updatedAt?: Date
}

export interface IUserDocument extends IUser, Document {}

const UserSchema = new Schema<IUserDocument>({
  username: {
    type: String,
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 50,
    // index создается через UserSchema.index() ниже
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 200,
    // index создается через UserSchema.index() ниже
  },
  passwordHash: {
    type: String,
    required: true
  },
  pointsBalance: {
    type: Number,
    default: 0,
    min: 0
  },
  reputation: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  },
  bio: {
    type: String,
    maxlength: 500,
    default: ''
  },
  avatarUrl: {
    type: String,
    default: ''
  },
  notifications: {
    email: {
      enabled: { type: Boolean, default: true },
      newFollowers: { type: Boolean, default: true },
      newLikes: { type: Boolean, default: true },
      newComments: { type: Boolean, default: true },
      pointsReceived: { type: Boolean, default: true },
      pointsTransferred: { type: Boolean, default: true },
      newSubscriptions: { type: Boolean, default: true }
    },
    inApp: {
      enabled: { type: Boolean, default: true },
      likes: { type: Boolean, default: true },
      comments: { type: Boolean, default: true },
      followers: { type: Boolean, default: true },
      transfers: { type: Boolean, default: true },
      subscriptions: { type: Boolean, default: true }
    }
  },
  privacy: {
    accountType: { type: String, enum: ['public', 'private'], default: 'public' },
    showPoints: { type: Boolean, default: true },
    showEmail: { type: Boolean, default: false },
    showJoinDate: { type: Boolean, default: true },
    showPostStats: { type: Boolean, default: true },
    allowUsernameSearch: { type: Boolean, default: true },
    showReputation: { type: Boolean, default: true }
  },
  settings: {
    language: { type: String, default: 'en' },
    theme: { type: String, default: 'auto' },
    autoplayVideos: { type: Boolean, default: true },
    defaultVideoQuality: { type: String, default: 'auto' },
    autoSavePosts: { type: Boolean, default: false },
    showWarnings: { type: Boolean, default: true }
  },
  referralCode: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
    uppercase: true,
    minlength: 6,
    maxlength: 20
  },
  referredBy: {
    type: Types.ObjectId,
    ref: 'User',
    default: null
  },
  referralBonus: {
    type: Number,
    default: 15, // Бонус по умолчанию для приглашенных пользователей
    min: 0
  },
  referralEarningsThisMonth: {
    type: Number,
    default: 0, // Заработанные реферальные поинты в текущем месяце
    min: 0
  },
  referralMonthResetDate: {
    type: Date,
    default: null // Дата сброса месячного лимита (1 число месяца или день регистрации + месяц)
  },
  referralBalanceAtReset: {
    type: Number,
    default: 0 // Баланс на момент сброса лимита (для вычисления 25% лимита)
  },
  // Ban fields
  bannedUntil: {
    type: Date,
    // Нет default - если поле undefined, пользователь не забанен
    // null тоже означает не забанен (для обратной совместимости)
    // Для постоянного бана используем дату в далеком будущем (2099-12-31)
  },
  banReason: {
    type: String,
    default: null // Причина бана
  },
  bannedBy: {
    type: String,
    default: null // ID администратора, который забанил
  }
}, {
  timestamps: true
});

// Compound uniqueness by email and username each
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ username: 1 }, { unique: true });
UserSchema.index({ referralCode: 1 }, { unique: true, sparse: true });

const User = (mongoose.models.User as Model<IUserDocument>) || mongoose.model('User', UserSchema);
export default User;


