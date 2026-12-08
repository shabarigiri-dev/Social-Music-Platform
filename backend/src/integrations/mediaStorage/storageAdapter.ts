import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../../config/env';
import { AppError, ValidationError } from '../../common/errors/AppError';

export interface UploadedImageResult {
  key: string;
  publicUrl: string;
}

export interface IStorageAdapter {
  saveValidatedImage(buffer: Buffer, folder: 'avatars' | 'covers'): Promise<UploadedImageResult>;
  deleteImageByUrl(publicUrl: string): Promise<void>;
}

export function detectImageExtension(buf: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buf.length < 12) return null;
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function validateImageBuffer(buffer: Buffer): 'png' | 'jpg' | 'webp' {
  if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    throw new ValidationError('Image must be between 1 byte and 2 MB');
  }
  const ext = detectImageExtension(buffer);
  if (!ext) {
    throw new ValidationError('Unsupported image format; only PNG, JPEG, and WebP are permitted');
  }
  return ext;
}

class LocalStorageAdapter implements IStorageAdapter {
  public async saveValidatedImage(buffer: Buffer, folder: 'avatars' | 'covers'): Promise<UploadedImageResult> {
    const ext = validateImageBuffer(buffer);
    const safeName = `${crypto.randomUUID()}.${ext}`;
    const targetDir = path.resolve(process.cwd(), env.LOCAL_UPLOAD_DIR, folder);
    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(path.join(targetDir, safeName), buffer);
    return {
      key: `${folder}/${safeName}`,
      publicUrl: `/uploads/${folder}/${safeName}`,
    };
  }

  public async deleteImageByUrl(publicUrl: string): Promise<void> {
    if (!publicUrl.startsWith('/uploads/')) return;
    const relative = publicUrl.replace(/^\/uploads\//, '');
    const resolved = path.resolve(process.cwd(), env.LOCAL_UPLOAD_DIR, relative);
    const rootDir = path.resolve(process.cwd(), env.LOCAL_UPLOAD_DIR);
    if (!resolved.startsWith(rootDir)) return;
    await fs.unlink(resolved).catch(() => undefined);
  }
}

/**
 * Provider-independent Cloudinary HTTPS upload adapter (AD-004c, $0 free tier, no credit card).
 */
class CloudinaryStorageAdapter implements IStorageAdapter {
  constructor(
    private readonly cloudName: string,
    private readonly apiKey: string,
    private readonly apiSecret: string,
  ) {}

  private signParams(params: Record<string, string>): string {
    const sorted = Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&');
    return crypto.createHash('sha1').update(`${sorted}${this.apiSecret}`).digest('hex');
  }

  public async saveValidatedImage(buffer: Buffer, folder: 'avatars' | 'covers'): Promise<UploadedImageResult> {
    const ext = validateImageBuffer(buffer);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const publicId = crypto.randomUUID();
    const fullFolder = `soundsync/${folder}`;
    const signature = this.signParams({
      folder: fullFolder,
      public_id: publicId,
      timestamp,
    });

    const form = new FormData();
    const mime = ext === 'png' ? 'image/png' : ext === 'jpg' ? 'image/jpeg' : 'image/webp';
    form.append('file', new Blob([new Uint8Array(buffer)], { type: mime }), `${publicId}.${ext}`);
    form.append('api_key', this.apiKey);
    form.append('timestamp', timestamp);
    form.append('folder', fullFolder);
    form.append('public_id', publicId);
    form.append('signature', signature);

    const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(this.cloudName)}/image/upload`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      throw new AppError('External image storage upload failed', 502, 'STORAGE_UPLOAD_ERROR');
    }
    const payload = (await res.json()) as { secure_url?: string; public_id?: string };
    if (!payload.secure_url) {
      throw new AppError('Image storage returned incomplete response', 502, 'STORAGE_UPLOAD_ERROR');
    }
    return {
      key: payload.public_id ?? `${fullFolder}/${publicId}`,
      publicUrl: payload.secure_url,
    };
  }

  public async deleteImageByUrl(): Promise<void> {
    // Cleanup optional via retention policy or admin purge
  }
}

/**
 * Guard adapter when running on ephemeral filesystems (e.g. Render Free) without external storage.
 */
class DisabledStorageAdapter implements IStorageAdapter {
  public async saveValidatedImage(buffer: Buffer): Promise<UploadedImageResult> {
    validateImageBuffer(buffer);
    throw new AppError(
      'Custom image uploads are disabled on ephemeral hosting until Cloudinary ($0) or S3 object storage is configured.',
      503,
      'STORAGE_UNAVAILABLE',
    );
  }

  public async deleteImageByUrl(): Promise<void> {
    return;
  }
}

export function createStorageAdapter(): IStorageAdapter {
  if (env.STORAGE_DRIVER === 'cloudinary') {
    if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
      throw new Error('CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are required when STORAGE_DRIVER=cloudinary.');
    }
    return new CloudinaryStorageAdapter(env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET);
  }
  if (env.STORAGE_DRIVER === 'disabled') {
    return new DisabledStorageAdapter();
  }
  if (env.STORAGE_DRIVER === 'managed') {
    if (env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
      return new CloudinaryStorageAdapter(env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET);
    }
    return new DisabledStorageAdapter();
  }
  return new LocalStorageAdapter();
}
