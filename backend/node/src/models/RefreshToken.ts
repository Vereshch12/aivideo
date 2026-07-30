import mongoose from '../db/mongo';

const { Schema } = mongoose;

const RefreshTokenSchema = new Schema(
	{
		tokenHash: {
			type: String,
			required: true,
			index: true,
		},
		userId: {
			type: Schema.Types.ObjectId,
			ref: 'User',
			required: true,
			// index создается через RefreshTokenSchema.index() ниже
		},
		expiresAt: {
			type: Date,
			required: true,
		},
		createdAt: {
			type: Date,
			default: Date.now,
		},
	},
	{
		timestamps: false,
	}
);

RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
RefreshTokenSchema.index({ userId: 1 }, { unique: true }); 

const RefreshToken =
	mongoose.models.RefreshToken ||
	mongoose.model('RefreshToken', RefreshTokenSchema);

export default RefreshToken;