import mongoose from '../db/mongo';

const { Schema, Types } = mongoose;

const P2PDealSchema = new Schema({
  type: {
    type: String,
    enum: ['buy', 'sell'],
    required: true,
    index: true
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  quantity: {
    type: Number,
    required: true,
    min: 0.0000001
  },
  paymentMethod: {
    type: String,
    required: true,
    trim: true
  },
  additionalInfo: {
    type: String,
    default: null
  },
  sellerId: {
    type: Types.ObjectId,
    ref: 'User',
    default: null,
    index: true
  },
  status: {
    type: String,
    enum: ['trading', 'in_progress', 'completed', 'cancelled'],
    default: 'trading',
    index: true
  },
  buyerId: {
    type: Types.ObjectId,
    ref: 'User',
    default: null
  },
  actualAmount: {
    type: Number,
    default: null
  },
  actualQuantity: {
    type: Number,
    default: null
  }
}, {
  timestamps: true
});

P2PDealSchema.index({ sellerId: 1, createdAt: -1 });
P2PDealSchema.index({ buyerId: 1, createdAt: -1 });
P2PDealSchema.index({ type: 1, status: 1, createdAt: -1 });

const P2PDeal = mongoose.models.P2PDeal || mongoose.model('P2PDeal', P2PDealSchema);
export default P2PDeal;
