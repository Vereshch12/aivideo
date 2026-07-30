import { Model, Schema, Document, Types } from 'mongoose';
import mongoose from '../db/mongo';

export interface IProduct {
	advertiserId: Types.ObjectId; // ID рекламодателя (пользователя)
	brandName: string; // Название бренда (например, "Nike")
	productName: string; // Название продукта (например, "Air Max sneakers")
	logoDescription: string; // Описание логотипа словами (например, "checkmark logo, swoosh symbol")
	visualDescription: string; // Визуальное описание для генерации (цвета, форма, стиль)
	keywords?: string[]; // Триггеры/ключевые слова для матчинга с промптом пользователя
	category?: string; // Категория продукта (например, "footwear", "clothing", "electronics")
	languages?: string[]; // Языки, на которых вставлять рекламу в видео (en, ru, es, fr, de)
	brandLogoUrl?: string; // URL загруженного логотипа бренда
	productImageUrl?: string; // URL загруженного фото продукта
	isActive: boolean; // Активен ли продукт для встраивания
	priority?: number; // Приоритет (меньше = выше приоритет)
	lastUsedAt?: Date; // Время последнего использования (для ротации)
	usageCount?: number; // Счетчик использований (для ротации)
	createdAt?: Date;
	updatedAt?: Date;
}

export interface IProductDocument extends IProduct, Document {}

const ProductSchema = new Schema<IProductDocument>({
	advertiserId: {
		type: Schema.Types.ObjectId,
		ref: 'User',
		required: true,
		index: true,
	},
	brandName: {
		type: String,
		required: true,
		trim: true,
		maxlength: 100,
	},
	productName: {
		type: String,
		required: true,
		trim: true,
		maxlength: 200,
	},
	logoDescription: {
		type: String,
		required: true,
		trim: true,
		maxlength: 500,
	},
	visualDescription: {
		type: String,
		required: true,
		trim: true,
		maxlength: 1000,
	},
	keywords: {
		type: [String],
		default: [],
		index: true,
	},
	category: {
		type: String,
		trim: true,
		maxlength: 100,
		index: true,
	},
	languages: {
		type: [String],
		default: [],
		index: true,
	},
	brandLogoUrl: {
		type: String,
		trim: true,
		default: '',
	},
	productImageUrl: {
		type: String,
		trim: true,
		default: '',
	},
	isActive: {
		type: Boolean,
		default: true,
		index: true,
	},
	priority: {
		type: Number,
		default: 0,
		min: 0,
		index: true,
	},
	lastUsedAt: {
		type: Date,
		default: null,
		index: true,
	},
	usageCount: {
		type: Number,
		default: 0,
		min: 0,
	},
}, {
	timestamps: true,
});

// Индексы для быстрого поиска
ProductSchema.index({ advertiserId: 1, isActive: 1 });
ProductSchema.index({ isActive: 1, priority: 1 });
ProductSchema.index({ keywords: 1, isActive: 1 });
ProductSchema.index({ category: 1, isActive: 1 });
ProductSchema.index({ lastUsedAt: 1 });

// OPTIMIZATION: Composite indexes for efficient product matching queries (supports 10000+ products)
// These indexes optimize the most common query patterns used in product matching
ProductSchema.index({ isActive: 1, category: 1, priority: 1, lastUsedAt: 1 });
ProductSchema.index({ isActive: 1, priority: 1, lastUsedAt: 1, usageCount: 1 });
ProductSchema.index({ brandName: 1, isActive: 1 }); // For brand name searches
ProductSchema.index({ productName: 1, isActive: 1 }); // For product name searches

const Product = (mongoose.models.Product as Model<IProductDocument>) || mongoose.model('Product', ProductSchema);
export default Product;

