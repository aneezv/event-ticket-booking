import { apiClient } from './api-client';

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

interface UploadEventImageResponse {
  imageUrl: string;
}

/** Validates image MIME/size client-side and uploads raw image bytes to POST /api/uploads/events. */
export async function uploadEventImage(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Please choose a PNG, JPEG, or WEBP image');
  }
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Image file must be between 1 byte and 5 MB');
  }

  const response = await apiClient.post<UploadEventImageResponse>(
    '/uploads/events',
    file,
    {
      headers: {
        'Content-Type': file.type,
      },
    },
  );
  return response.data.imageUrl;
}
