import express from 'express';
import * as authController from '../controllers/authController';
import { authenticate, requireAdmin } from '../middleware/auth';

const router = express.Router();

router.post('/login', authController.login);
// Registration is strictly restricted to authenticated admins (closed public admin creation hole!)
router.post('/register', authenticate as any, requireAdmin as any, authController.register);
router.put('/profile', authenticate as any, authController.updateProfile);

export default router;
