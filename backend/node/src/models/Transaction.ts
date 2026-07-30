import mongoose from '../db/mongo';

const { Schema, Types } = mongoose;

const TransactionSchema = new Schema({
  fromUserId: {
    type: Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  toUserId: {
    type: Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  type: {
    type: String,
    enum: ['transfer', 'escrow', 'escrow_release', 'reward', 'referral', 'video_generation', 'p2p_deal'],
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'completed'],
    required: true,
    default: 'pending',
    index: true
  },
  escrowId: {
    type: Types.ObjectId,
    ref: 'Transaction',
    default: null
  },
  completedAt: {
    type: Date,
    default: null
  },
  metadata: {
    type: Schema.Types.Mixed,
    default: {}
  }
}, {
  timestamps: true
});

TransactionSchema.index({ fromUserId: 1, createdAt: -1 });
TransactionSchema.index({ toUserId: 1, createdAt: -1 });

const Transaction = mongoose.models.Transaction || mongoose.model('Transaction', TransactionSchema);
export default Transaction;


