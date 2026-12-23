import express from 'express';
import * as pageController from '../controllers/pageController';
import { authenticate, requireAdmin } from '../middleware/auth';

const router = express.Router();

// Public route ONLY for published live pages
router.get('/published', pageController.getPublishedPage);

// Protected admin routes (including slug preview so unpublished drafts are never public)
router.get('/slug/:slug', authenticate as any, requireAdmin as any, pageController.getPageBySlug);
router.get('/', authenticate as any, requireAdmin as any, pageController.getAllPages);
router.get('/:id', authenticate as any, requireAdmin as any, pageController.getPageById);
router.post('/', authenticate as any, requireAdmin as any, pageController.createOrUpdatePage);
router.delete('/:id', authenticate as any, requireAdmin as any, pageController.deletePage);

export default router;
