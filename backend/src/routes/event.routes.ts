import { Router } from 'express';
import {
  getEventByIdHandler,
  listEventsHandler,
  searchEventsHandler,
} from '../controllers/event.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const eventRouter = Router();

eventRouter.get('/', authenticate, listEventsHandler);
eventRouter.get('/search', authenticate, searchEventsHandler);
eventRouter.get('/:id', authenticate, getEventByIdHandler);

export default eventRouter;
