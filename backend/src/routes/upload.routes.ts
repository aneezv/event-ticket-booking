import express, { Router } from 'express';
import { uploadEventImageHandler } from '../controllers/upload.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';

const uploadRouter = Router();

uploadRouter.post(
  '/events',
  authenticate,
  requireRole('admin'),
  express.raw({
    type: ['image/png', 'image/jpeg', 'image/webp'],
    limit: '5mb',
  }),
  uploadEventImageHandler,
);

export default uploadRouter;
