import express from 'express';
import * as uploadController from '../controllers/uploadController';
import { authenticate, requireAdmin } from '../middleware/auth';

const router = express.Router();

// File uploads strictly restricted to authenticated admins
router.post('/', authenticate as any, requireAdmin as any, uploadController.handleUpload);

export default router;
