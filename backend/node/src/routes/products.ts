/**
 * API endpoints для управления продуктами рекламодателей
 */
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { AuthenticatedRequest, authenticateToken } from '../middleware/auth';
import { asyncHandler, requireAuth, successResponse } from '../shared/middleware/route.helpers';
import { HTTP_STATUS } from '../shared/constants';
import Product from '../models/Product';
import { Types } from 'mongoose';
import { getPostsByProduct, updatePostProduct, deletePostProduct } from '../services/postProductService';
import { ValidationError } from '../shared/errors/app.error';

const router = express.Router();

const productsUploadPath = path.join(process.cwd(), 'uploads', 'products');
if (!fs.existsSync(productsUploadPath)) {
	fs.mkdirSync(productsUploadPath, { recursive: true });
}

const productUpload = multer({
	storage: multer.diskStorage({
		destination: (_req, _file, cb) => cb(null, productsUploadPath),
		filename: (req, file, cb) => {
			const userId = (req as AuthenticatedRequest).user?.userId;
			const ext = path.extname(file.originalname) || '.jpg';
			cb(null, `product_${userId}_${Date.now()}${ext}`);
		},
	}),
	limits: { fileSize: 5 * 1024 * 1024 },
	fileFilter: (_req, file, cb) => {
		const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
		if (allowed.includes(file.mimetype)) cb(null, true);
		else cb(new ValidationError('Only JPG, PNG, WebP allowed'));
	},
});

// GET /api/products - получить все активные продукты (для всех пользователей)
router.get(
	'/',
	asyncHandler(async (req, res) => {
		const { activeOnly } = req.query;
		const query: any = {};
		
		if (activeOnly === 'true') {
			query.isActive = true;
		}
		
		const products = await Product.find(query)
			.sort({ priority: 1, createdAt: -1 })
			.populate('advertiserId', 'username')
			.lean();
		
		// Convert _id to id string for frontend
		const productsWithId = products.map((p: any) => {
			const { _id, advertiserId, ...rest } = p;
			return {
				...rest,
				id: _id.toString(),
				advertiserId: advertiserId?._id ? advertiserId._id.toString() : advertiserId?.toString() || advertiserId,
			};
		});
		
		successResponse(res, { products: productsWithId });
	})
);

// GET /api/products/my - получить продукты текущего пользователя
router.get(
	'/my',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = req.user?.userId;
		if (!userId) {
			return res.status(401).json({ success: false, error: 'Unauthorized' });
		}
		
		const products = await Product.find({ advertiserId: new Types.ObjectId(userId) })
			.sort({ createdAt: -1 })
			.lean();
		
		// Convert _id to id string for frontend
		const productsWithId = products.map((p: any) => {
			const { _id, ...rest } = p;
			return {
				...rest,
				id: _id.toString(),
			};
		});
		
		successResponse(res, { products: productsWithId });
	})
);

// POST /api/products/upload - загрузка логотипа или фото продукта (до /:id)
router.post(
	'/upload',
	authenticateToken,
	productUpload.single('file'),
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		requireAuth(req);
		if (!req.file) {
			throw new ValidationError('No file uploaded');
		}
		const url = `/api/products/files/${req.file.filename}`;
		successResponse(res, { url });
	})
);

// GET /api/products/:id - получить конкретный продукт
router.get(
	'/:id',
	asyncHandler(async (req, res) => {
		const { id } = req.params;
		const productId = String(id);
		
		if (!Types.ObjectId.isValid(productId)) {
			return res.status(400).json({ success: false, error: 'Invalid product ID' });
		}
		
		const product = await Product.findById(productId)
			.populate('advertiserId', 'username')
			.lean();
		
		if (!product) {
			return res.status(404).json({ success: false, error: 'Product not found' });
		}
		
		// Convert _id to id string for frontend
		const productObj = product as any;
		const { _id, advertiserId, ...rest } = productObj;
		const productWithId = {
			...rest,
			id: _id.toString(),
			advertiserId: advertiserId?._id ? advertiserId._id.toString() : advertiserId?.toString() || advertiserId,
		};
		
		successResponse(res, { product: productWithId });
	})
);

// POST /api/products - создать новый продукт
router.post(
	'/',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = req.user?.userId;
		if (!userId) {
			return res.status(401).json({ success: false, error: 'Unauthorized' });
		}
		
		const {
			brandName,
			productName,
			logoDescription,
			visualDescription,
			keywords,
			category,
			languages,
			brandLogoUrl,
			productImageUrl,
			isActive,
			priority,
		} = req.body;
		
		// Валидация обязательных полей
		if (!brandName?.trim() || !productName?.trim() || !logoDescription?.trim() || !visualDescription?.trim()) {
			return res.status(400).json({
				success: false,
				error: 'Missing required fields: brandName, productName, logoDescription, visualDescription',
			});
		}
		
		const processedKeywords = keywords
			? (Array.isArray(keywords) ? keywords : (typeof keywords === 'string' ? keywords.split(',') : []))
				.map((k: string) => k.trim())
				.filter((k: string) => k.length > 0)
			: [];
		
		const processedLanguages = Array.isArray(languages)
			? languages.filter((l: string) => ['en', 'ru', 'es', 'fr', 'de'].includes(String(l)))
			: [];
		
		const product = new Product({
			advertiserId: new Types.ObjectId(userId),
			brandName: brandName.trim(),
			productName: productName.trim(),
			logoDescription: logoDescription.trim(),
			visualDescription: visualDescription.trim(),
			keywords: processedKeywords,
			category: category?.trim() || '',
			languages: processedLanguages,
			brandLogoUrl: brandLogoUrl?.trim() || '',
			productImageUrl: productImageUrl?.trim() || '',
			isActive: isActive !== undefined ? isActive : true,
			priority: priority !== undefined ? priority : 0,
		});
		
		await product.save();
		
		// Convert _id to id string for frontend
		const productObj = product.toObject();
		const { _id, ...rest } = productObj as any;
		const productWithId = {
			...rest,
			id: _id.toString(),
		};
		
		successResponse(res, { product: productWithId }, HTTP_STATUS.CREATED);
	})
);

// PUT /api/products/:id - обновить продукт
router.put(
	'/:id',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = req.user?.userId;
		const { id } = req.params;
		const productId = String(id);
		
		if (!userId) {
			return res.status(401).json({ success: false, error: 'Unauthorized' });
		}
		
		if (!Types.ObjectId.isValid(productId)) {
			return res.status(400).json({ success: false, error: 'Invalid product ID' });
		}
		
		const product = await Product.findById(productId);
		
		if (!product) {
			return res.status(404).json({ success: false, error: 'Product not found' });
		}
		
		// Проверяем, что пользователь является владельцем продукта
		if (product.advertiserId.toString() !== userId) {
			return res.status(403).json({ success: false, error: 'Forbidden: You can only update your own products' });
		}
		
		const {
			brandName,
			productName,
			logoDescription,
			visualDescription,
			keywords,
			category,
			languages,
			brandLogoUrl,
			productImageUrl,
			isActive,
			priority,
		} = req.body;
		
		if (brandName !== undefined) product.brandName = brandName.trim();
		if (productName !== undefined) product.productName = productName.trim();
		if (logoDescription !== undefined) product.logoDescription = logoDescription.trim();
		if (visualDescription !== undefined) product.visualDescription = visualDescription.trim();
		if (keywords !== undefined) {
			const processedKeywords = Array.isArray(keywords)
				? keywords.map((k: string) => k.trim()).filter((k: string) => k.length > 0)
				: (typeof keywords === 'string' ? keywords.split(',') : []).map((k: string) => k.trim()).filter((k: string) => k.length > 0);
			product.keywords = processedKeywords;
		}
		if (category !== undefined) product.category = category.trim();
		if (languages !== undefined) {
			product.languages = Array.isArray(languages) ? languages.filter((l: string) => ['en', 'ru', 'es', 'fr', 'de'].includes(String(l))) : [];
		}
		if (brandLogoUrl !== undefined) product.brandLogoUrl = brandLogoUrl?.trim() || '';
		if (productImageUrl !== undefined) product.productImageUrl = productImageUrl?.trim() || '';
		if (isActive !== undefined) product.isActive = isActive;
		if (priority !== undefined) product.priority = priority;
		
		await product.save();
		
		// Convert _id to id string for frontend
		const productObj = product.toObject();
		const { _id, ...rest } = productObj as any;
		const productWithId = {
			...rest,
			id: _id.toString(),
		};
		
		successResponse(res, { product: productWithId });
	})
);

// DELETE /api/products/:id - удалить продукт
router.delete(
	'/:id',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = req.user?.userId;
		const { id } = req.params;
		const productId = String(id);
		
		if (!userId) {
			return res.status(401).json({ success: false, error: 'Unauthorized' });
		}
		
		if (!Types.ObjectId.isValid(productId)) {
			return res.status(400).json({ success: false, error: 'Invalid product ID' });
		}
		
		const product = await Product.findById(productId);
		
		if (!product) {
			return res.status(404).json({ success: false, error: 'Product not found' });
		}
		
		// Проверяем, что пользователь является владельцем продукта
		if (product.advertiserId.toString() !== userId) {
			return res.status(403).json({ success: false, error: 'Forbidden: You can only delete your own products' });
		}
		
		await product.deleteOne();
		
		successResponse(res, { message: 'Product deleted successfully' });
	})
);

// GET /api/products/:id/posts - получить посты, содержащие этот продукт
router.get(
	'/:id/posts',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		const { id } = req.params;
		const productId = String(id);
		const limitValue = Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit;
		const offsetValue = Array.isArray(req.query.offset) ? req.query.offset[0] : req.query.offset;
		const limit = parseInt(typeof limitValue === 'string' ? limitValue : '50', 10) || 50;
		const offset = parseInt(typeof offsetValue === 'string' ? offsetValue : '0', 10) || 0;
		
		if (!Types.ObjectId.isValid(productId)) {
			return res.status(400).json({ success: false, error: 'Invalid product ID' });
		}
		
		const product = await Product.findById(productId);
		if (!product) {
			return res.status(404).json({ success: false, error: 'Product not found' });
		}
		
		// Проверяем, что пользователь является владельцем продукта
		if (product.advertiserId.toString() !== userId) {
			return res.status(403).json({ success: false, error: 'Forbidden: You can only view posts for your own products' });
		}
		
		const postsData = await getPostsByProduct(productId, limit, offset);
		
		// Transform posts to frontend format
		const { transformPostForFrontend } = await import('../utils/postTransform');
		const { userRepository } = await import('../features/user/lib/repositories/user.repository');
		
		// Get user IDs from posts
		const userIds = [...new Set(postsData.map(p => p.post?.created_by_user_id).filter(Boolean))];
		const users = await userRepository.findByIds(userIds);
		const userMap: Record<string, any> = {};
		users.forEach(u => {
			if (u) {
				const userIdStr = String(u._id);
				userMap[userIdStr] = {
					id: userIdStr,
					username: u.username,
					avatarUrl: (u as any).avatarUrl || undefined,
				};
			}
		});
		
		// Transform posts
		const transformedPosts = postsData
			.filter(p => p.post) // Only include posts that exist
			.map(p => {
				try {
					return {
						postId: p.postId,
						sceneNumber: p.sceneNumber,
						isActive: p.isActive,
						relevanceScore: p.relevanceScore,
						matchedKeywords: p.matchedKeywords,
						createdAt: p.createdAt,
						post: p.post ? transformPostForFrontend(p.post, { userMap }) : null,
					};
				} catch (error: any) {
					console.error('Error transforming post:', error, { postId: p.postId, post: p.post });
					return null;
				}
			})
			.filter((p): p is NonNullable<typeof p> => p !== null && p.post !== null);
		
		successResponse(res, { posts: transformedPosts, total: transformedPosts.length });
	})
);

// PATCH /api/products/:id/posts/:postId - обновить связь продукта с постом (включить/отключить)
router.patch(
	'/:id/posts/:postId',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		const { id, postId } = req.params;
		const productId = String(id);
		const postIdStr = String(postId);
		const { isActive, sceneNumber } = req.body;
		
		if (!Types.ObjectId.isValid(productId)) {
			return res.status(400).json({ success: false, error: 'Invalid product ID' });
		}
		
		const product = await Product.findById(productId);
		if (!product) {
			return res.status(404).json({ success: false, error: 'Product not found' });
		}
		
		// Проверяем, что пользователь является владельцем продукта
		if (product.advertiserId.toString() !== userId) {
			return res.status(403).json({ success: false, error: 'Forbidden: You can only update associations for your own products' });
		}
		
		await updatePostProduct(
			parseInt(postIdStr),
			productId,
			sceneNumber !== undefined ? parseInt(sceneNumber) : null,
			{ isActive }
		);
		
		successResponse(res, { message: 'Product association updated successfully' });
	})
);

// DELETE /api/products/:id/posts/:postId - удалить связь продукта с постом
router.delete(
	'/:id/posts/:postId',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		const { id, postId } = req.params;
		const productId = String(id);
		const postIdStr = String(postId);
		const sceneNumberParam = Array.isArray(req.query.sceneNumber) ? req.query.sceneNumber[0] : req.query.sceneNumber;
		
		if (!Types.ObjectId.isValid(productId)) {
			return res.status(400).json({ success: false, error: 'Invalid product ID' });
		}
		
		const product = await Product.findById(productId);
		if (!product) {
			return res.status(404).json({ success: false, error: 'Product not found' });
		}
		
		// Проверяем, что пользователь является владельцем продукта
		if (product.advertiserId.toString() !== userId) {
			return res.status(403).json({ success: false, error: 'Forbidden: You can only delete associations for your own products' });
		}
		
		await deletePostProduct(
			parseInt(postIdStr),
			productId,
			sceneNumberParam !== undefined ? parseInt(String(sceneNumberParam)) : undefined
		);
		
		successResponse(res, { message: 'Product association deleted successfully' });
	})
);

export default router;

