import mongoose from '../db/mongo'

const { Schema, Types } = mongoose

const HolderSchema = new Schema(
	{
		userId: {
			type: Types.ObjectId,
			ref: 'User',
			required: true,
			index: true,
		},
		balance: {
			type: Number,
			required: true,
			min: 0,
			default: 0,
		},
	},
	{ _id: false }
)

const CustomPointsSchema = new Schema(
	{
		issuerId: {
			type: Types.ObjectId,
			ref: 'User',
			required: true,
			index: true,
		},
		name: {
			type: String,
			required: true,
			trim: true,
			maxlength: 100,
		},
		symbol: {
			type: String,
			required: true,
			uppercase: true,
			trim: true,
			maxlength: 20,
			index: true,
		},
		totalSupply: {
			type: Number,
			required: true,
			min: 0,
		},
		metadata: {
			type: Schema.Types.Mixed,
			default: {},
		},
		verification: {
			signature: {
				type: String,
				default: '',
			},
			verified: {
				type: Boolean,
				default: false,
			},
		},
		rewardsEnabled: {
			type: Boolean,
			default: true,
		},
		holders: {
			type: [HolderSchema],
			default: [],
		},
	},
	{
		timestamps: true,
	}
)

// Ensure uniqueness of symbol per issuer
CustomPointsSchema.index({ issuerId: 1, symbol: 1 }, { unique: true })

const CustomPoints =
	mongoose.models.CustomPoints ||
	mongoose.model('CustomPoints', CustomPointsSchema)
export default CustomPoints
