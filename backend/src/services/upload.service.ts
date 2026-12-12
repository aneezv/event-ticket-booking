import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BadRequestError } from '../errors/app-error.js';

export const MAX_EVENT_IMAGE_BYTES = 5 * 1024 * 1024;

const DEFAULT_EVENTS_UPLOAD_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../uploads/events',
);

const detectImageExtension = (
  buffer: Buffer,
): '.png' | '.jpg' | '.webp' | null => {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return '.png';
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return '.jpg';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
};

export async function saveEventImage(
  buffer: Buffer,
  targetDir: string = DEFAULT_EVENTS_UPLOAD_DIR,
): Promise<{ imageUrl: string }> {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new BadRequestError('Image file payload is required');
  }
  if (buffer.length > MAX_EVENT_IMAGE_BYTES) {
    throw new BadRequestError('Image file exceeds 5 MB limit');
  }

  const ext = detectImageExtension(buffer);
  if (!ext) {
    throw new BadRequestError(
      'Unsupported image format. Upload a PNG, JPEG, or WEBP image',
    );
  }

  await fs.mkdir(targetDir, { recursive: true });
  const filename = `${crypto.randomUUID()}${ext}`;
  await fs.writeFile(path.join(targetDir, filename), buffer);

  return { imageUrl: `/uploads/events/${filename}` };
}
