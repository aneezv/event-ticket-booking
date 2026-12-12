import { Router } from 'express';
import {
  cancelBookingHandler,
  getMyBookingsHandler,
} from '../controllers/booking.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const bookingRouter = Router();

bookingRouter.get('/me', authenticate, getMyBookingsHandler);
bookingRouter.post('/:id/cancel', authenticate, cancelBookingHandler);

export default bookingRouter;
