import mongoose from '../db/mongo';

const { Schema, Types } = mongoose;

const P2PMessageSchema = new Schema({
  senderId: {
    type: Types.ObjectId,
    ref: 'User',
    required: false
  },
  text: {
    type: String,
    required: true,
    trim: true
  },
  isSystem: {
    type: Boolean,
    default: false
  },
  moneyTransferred: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

const P2PChatSchema = new Schema({
  dealId: {
    type: Types.ObjectId,
    ref: 'P2PDeal',
    required: true,
    index: true
  },
  buyerId: {
    type: Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  sellerId: {
    type: Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  messages: [P2PMessageSchema],
  buyerReady: {
    type: Boolean,
    default: false
  },
  sellerReady: {
    type: Boolean,
    default: false
  },
  status: {
    type: String,
    enum: ['trading', 'blocked', 'in_progress', 'completed'],
    default: 'trading',
    index: true
  },
  moneyTransferred: {
    type: Boolean,
    default: false
  },
  lastReadByBuyer: {
    type: Date,
    default: null
  },
  lastReadBySeller: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

P2PChatSchema.index({ dealId: 1, createdAt: -1 });
P2PChatSchema.index({ buyerId: 1, createdAt: -1 });
P2PChatSchema.index({ sellerId: 1, createdAt: -1 });
P2PChatSchema.index({ dealId: 1, buyerId: 1, sellerId: 1 }, { unique: true });

const P2PChat = mongoose.models.P2PChat || mongoose.model('P2PChat', P2PChatSchema);

// Удаляем старые индексы если они существуют (асинхронно, не блокируем запуск)
const removeOldIndexes = async () => {
  try {
    if (P2PChat.collection) {
      await P2PChat.collection.dropIndex('listingId_1_buyerId_1_sellerId_1');
    }
  } catch (error) {
    // Игнорируем ошибку если индекс не существует
  }
};

// Вызываем асинхронно после подключения к БД
if (mongoose.connection.readyState === 1) {
  removeOldIndexes();
} else {
  mongoose.connection.once('connected', removeOldIndexes);
}

export default P2PChat;
