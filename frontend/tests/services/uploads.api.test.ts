import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { uploadEventImage } from '../../src/services/uploads.api';
import { API_BASE_URL } from '../mocks/handlers';
import { server } from '../mocks/server';

describe('uploads.api', () => {
  it('posts raw PNG/JPEG/WEBP image bytes with Content-Type header and returns imageUrl', async () => {
    let capturedContentType: string | null = null;
    let capturedBytes: ArrayBuffer | null = null;

    server.use(
      http.post(`${API_BASE_URL}/uploads/events`, async ({ request }) => {
        capturedContentType = request.headers.get('content-type');
        capturedBytes = await request.arrayBuffer();
        return HttpResponse.json(
          { imageUrl: '/uploads/events/test-banner.png' },
          { status: 201 },
        );
      }),
    );

    const payload = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const file = new File([payload], 'banner.png', { type: 'image/png' });

    const imageUrl = await uploadEventImage(file);

    expect(imageUrl).toBe('/uploads/events/test-banner.png');
    expect(capturedContentType).toBe('image/png');
    expect(capturedBytes?.byteLength).toBe(payload.byteLength);
  });

  it('rejects unsupported image types before making a network request', async () => {
    let networkCalled = false;
    server.use(
      http.post(`${API_BASE_URL}/uploads/events`, () => {
        networkCalled = true;
        return HttpResponse.json({ imageUrl: '/uploads/events/bad.gif' });
      }),
    );

    const file = new File([new Uint8Array([1, 2, 3])], 'anim.gif', {
      type: 'image/gif',
    });

    await expect(uploadEventImage(file)).rejects.toThrow(/PNG, JPEG, or WEBP/i);
    expect(networkCalled).toBe(false);
  });

  it('rejects empty or oversized (>5 MB) files before making a network request', async () => {
    let networkCalled = false;
    server.use(
      http.post(`${API_BASE_URL}/uploads/events`, () => {
        networkCalled = true;
        return HttpResponse.json({ imageUrl: '/uploads/events/bad.png' });
      }),
    );

    const emptyFile = new File([], 'empty.png', { type: 'image/png' });
    await expect(uploadEventImage(emptyFile)).rejects.toThrow(
      /1 byte and 5 MB/i,
    );

    const oversized = new File(
      [new Uint8Array(5 * 1024 * 1024 + 1)],
      'huge.webp',
      { type: 'image/webp' },
    );
    await expect(uploadEventImage(oversized)).rejects.toThrow(
      /1 byte and 5 MB/i,
    );

    expect(networkCalled).toBe(false);
  });
});
