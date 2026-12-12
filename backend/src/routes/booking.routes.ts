import { Router } from 'express';
import { getMyBookingsHandler } from '../controllers/booking.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const bookingRouter = Router();

bookingRouter.get('/me', authenticate, getMyBookingsHandler);

export default bookingRouter;
