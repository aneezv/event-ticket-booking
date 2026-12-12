import { Request, Response } from 'express';
import { saveEventImage } from '../services/upload.service.js';

export const uploadEventImageHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const payload = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const result = await saveEventImage(payload);
  res.status(201).json(result);
};
