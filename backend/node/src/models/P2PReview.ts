import mongoose from '../db/mongo';

const { Schema, Types } = mongoose;

const P2PReviewSchema = new Schema({
  dealId: {
    type: Types.ObjectId,
    ref: 'P2PDeal',
    required: true,
    index: true
  },
  reviewerId: {
    type: Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  reviewedUserId: {
    type: Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  rating: {
    type: String,
    enum: ['positive', 'negative'],
    required: true
  },
  comment: {
    type: String,
    default: null
  }
}, {
  timestamps: true
});

P2PReviewSchema.index({ dealId: 1, reviewerId: 1 }, { unique: true });
P2PReviewSchema.index({ reviewedUserId: 1, createdAt: -1 });

const P2PReview = mongoose.models.P2PReview || mongoose.model('P2PReview', P2PReviewSchema);
export default P2PReview;
