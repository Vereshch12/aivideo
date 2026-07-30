import mongoose from '../db/mongo';

const { Schema, Types } = mongoose;

const RewardSchema = new Schema({
  userId: {
    type: Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  customPointsId: {
    type: Types.ObjectId,
    ref: 'CustomPoints',
    default: null
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  reason: {
    type: String,
    enum: ['view', 'generation', 'resource', 'holding'],
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'paid'],
    default: 'pending',
    index: true
  },
  paidAt: {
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

const Reward = mongoose.models.Reward || mongoose.model('Reward', RewardSchema);
export default Reward;


