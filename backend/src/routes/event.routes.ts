import { Router } from 'express';
import { bookTicketsHandler } from '../controllers/booking.controller.js';
import {
  addSeatsHandler,
  createEventHandler,
  deleteEventHandler,
  getEventByIdHandler,
  listEventsHandler,
  searchEventsHandler,
  updateEventHandler,
} from '../controllers/event.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';

const eventRouter = Router();

eventRouter.get('/', authenticate, listEventsHandler);
eventRouter.get('/search', authenticate, searchEventsHandler);
eventRouter.get('/:id', authenticate, getEventByIdHandler);
eventRouter.post('/:id/book', authenticate, bookTicketsHandler);

eventRouter.post('/', authenticate, requireRole('admin'), createEventHandler);
eventRouter.put('/:id', authenticate, requireRole('admin'), updateEventHandler);
eventRouter.delete('/:id', authenticate, requireRole('admin'), deleteEventHandler);
eventRouter.post(
  '/:id/add-seats',
  authenticate,
  requireRole('admin'),
  addSeatsHandler,
);

export default eventRouter;
