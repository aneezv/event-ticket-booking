import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BadRequestError } from '../../src/errors/app-error.js';
import {
  MAX_EVENT_IMAGE_BYTES,
  saveEventImage,
} from '../../src/services/upload.service.js';

const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
]);
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP_HEADER = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe('saveEventImage', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'prestiva-upload-'));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('writes valid PNG, JPEG, and WEBP buffers and returns /uploads/events/<file>', async () => {
    const pngResult = await saveEventImage(PNG_HEADER, tempDir);
    expect(pngResult.imageUrl).toMatch(/^\/uploads\/events\/[0-9a-f-]+\.png$/);

    const jpgResult = await saveEventImage(JPEG_HEADER, tempDir);
    expect(jpgResult.imageUrl).toMatch(/^\/uploads\/events\/[0-9a-f-]+\.jpg$/);

    const webpResult = await saveEventImage(WEBP_HEADER, tempDir);
    expect(webpResult.imageUrl).toMatch(
      /^\/uploads\/events\/[0-9a-f-]+\.webp$/,
    );

    const written = await fs.readdir(tempDir);
    expect(written).toHaveLength(3);
  });

  it('rejects empty buffers, oversized payloads, and non-image bytes with BadRequestError', async () => {
    await expect(saveEventImage(Buffer.alloc(0), tempDir)).rejects.toThrow(
      BadRequestError,
    );
    await expect(
      saveEventImage(Buffer.alloc(MAX_EVENT_IMAGE_BYTES + 1), tempDir),
    ).rejects.toThrow(BadRequestError);
    await expect(
      saveEventImage(Buffer.from('<html>not an image</html>'), tempDir),
    ).rejects.toThrow(BadRequestError);
  });
});
