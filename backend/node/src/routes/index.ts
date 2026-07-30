/**
 * Главный роутер для всех API endpoints
 */
import express from 'express';
import authRouter from './auth';
import pointsRouter from './points';
import feedRouter from './feed';
import postsRouter from './posts';
import commentsRouter from './comments';
import usersRouter from './users';
import generationRouter from './generation';
import deployRouter from './deploy';
import gpuServersRouter from './gpu-servers';
import settingsRouter from './settings';
import productsRouter from './products';
import searchRouter from './search';
import analyticsRouter from './analytics';
import adminRouter from './admin';
import p2pRouter from './p2p';

const router = express.Router();

router.get('/', (req, res) => {
  res.json({ message: 'API Router' });
});

// Подключение роутеров
router.use('/auth', authRouter);
router.use('/points', pointsRouter);
router.use('/feed', feedRouter);
router.use('/posts', postsRouter);
router.use('/comments', commentsRouter);
router.use('/users', usersRouter);
router.use('/generation', generationRouter);
router.use('/deploy', deployRouter);
router.use('/gpu-servers', gpuServersRouter);
router.use('/settings', settingsRouter);
router.use('/products', productsRouter);
router.use('/search', searchRouter);
router.use('/analytics', analyticsRouter);
router.use('/admin', adminRouter);
router.use('/p2p', p2pRouter);

export default router;

