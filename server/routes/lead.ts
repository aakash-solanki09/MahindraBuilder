import express from 'express';
import * as leadController from '../controllers/leadController';
import { authenticate, requireAdmin } from '../middleware/auth';

const router = express.Router();

router.post('/', leadController.createLead);
router.patch('/:id/additional-details', leadController.updateLeadAdditionalDetails);
router.get('/', authenticate as any, requireAdmin as any, leadController.getAllLeads);

export default router;
