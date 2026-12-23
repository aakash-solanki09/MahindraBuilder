import express from 'express';
import * as otpController from '../controllers/otpController';
import { authenticate, requireAdmin } from '../middleware/auth';

const router = express.Router();

router.post('/send-otp', otpController.sendOtp);
router.post('/verify-otp', otpController.verifyOtp);
// Diagnostics restricted strictly to authenticated admins
router.get('/diagnose', authenticate as any, requireAdmin as any, otpController.diagnoseSms);

export default router;
