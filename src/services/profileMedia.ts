import { getSupabase } from './supabaseClient';

const BUCKET = 'profile-media';
const signedUrls = new Map<string, { url: string; expires: number }>();
export const PROFILE_MEDIA_REFRESH_MS = 50 * 60 * 1000;
export const PROFILE_IMAGE_MAX_BYTES = 20 * 1024 * 1024;
export const PROFILE_IMAGE_MAX_PIXELS = 40_000_000;

export interface ProfileImageCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const PROFILE_IMAGE_UNREADABLE = 'This browser can’t open that image. Try a JPG, PNG or WebP.';

const IMAGE_EXTENSION = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;

/** Some systems report no type for WebP/AVIF/HEIC files, so a known extension counts too; decoding is the real check. */
function looksLikeImage(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return (!file.type || file.type === 'application/octet-stream') && IMAGE_EXTENSION.test(file.name);
}

export function profileImageFileError(file: File): string | null {
  if (!looksLikeImage(file)) return 'Choose an image file.';
  if (file.size > PROFILE_IMAGE_MAX_BYTES) return 'Choose an image smaller than 20 MB.';
  return null;
}

const ownedPaths = (userId: string) => [`${userId}/avatar.webp`, `${userId}/cover.webp`];

function ownedPath(userId: string, path: string): string {
  if (!ownedPaths(userId).includes(path)) throw new Error('Invalid profile media path');
  return path;
}

export async function getProfileMediaUrl(userId: string, path: string): Promise<string> {
  ownedPath(userId, path);
  const cached = signedUrls.get(path);
  if (cached && cached.expires > Date.now()) return cached.url;
  const supabase = await getSupabase();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error) throw error;
  signedUrls.set(path, { url: data.signedUrl, expires: Date.now() + PROFILE_MEDIA_REFRESH_MS });
  return data.signedUrl;
}

/**
 * Links for many saved photos in one request, reusing each one until it is due (a new link is a new address, so the
 * photo would download again and show initials meanwhile). A file that can't be read is left out.
 */
export async function getProfileMediaUrls(paths: string[]): Promise<Map<string, string>> {
  const now = Date.now();
  const due = paths.filter(path => !((signedUrls.get(path)?.expires ?? 0) > now));
  if (due.length) {
    const supabase = await getSupabase();
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(due, 3600);
    for (const item of data ?? []) if (item.path && item.signedUrl && !item.error) signedUrls.set(item.path, { url: item.signedUrl, expires: now + PROFILE_MEDIA_REFRESH_MS });
  }
  return new Map(paths.flatMap(path => { const cached = signedUrls.get(path); return cached && cached.expires > now ? [[path, cached.url]] : []; }));
}

const WEBP_QUALITY = 0.85;

/** Safari can't encode WebP from a canvas (it hands back PNG), so it falls back to a small WASM encoder loaded only then. */
async function encodeWebp(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D): Promise<Blob> {
  const native = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', WEBP_QUALITY));
  if (native?.type === 'image/webp') return native;
  try {
    const { default: encode } = await import('@jsquash/webp/encode');
    const data = await encode(context.getImageData(0, 0, canvas.width, canvas.height), { quality: WEBP_QUALITY * 100 });
    return new Blob([data], { type: 'image/webp' });
  } catch {
    throw new Error('This browser could not prepare that image. Try another browser.');
  }
}

/** Crop and encode locally so the source image and its metadata are never uploaded. */
export async function prepareProfileImage(file: File, kind: 'avatar' | 'cover', crop?: ProfileImageCrop): Promise<Blob> {
  const fileError = profileImageFileError(file);
  if (fileError) throw new Error(fileError);
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    try { await image.decode(); } catch { throw new Error(PROFILE_IMAGE_UNREADABLE); }
    if (image.naturalWidth * image.naturalHeight > PROFILE_IMAGE_MAX_PIXELS) {
      throw new Error('That image is too large to edit. Choose one with fewer pixels.');
    }
    const canvas = document.createElement('canvas');
    const square = kind === 'avatar';
    const defaultCrop = square
      ? { x: (image.naturalWidth - Math.min(image.naturalWidth, image.naturalHeight)) / 2, y: (image.naturalHeight - Math.min(image.naturalWidth, image.naturalHeight)) / 2, width: Math.min(image.naturalWidth, image.naturalHeight), height: Math.min(image.naturalWidth, image.naturalHeight) }
      : { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight };
    const sourceCrop = crop ?? defaultCrop;
    const cropWidth = Math.max(1, Math.min(image.naturalWidth, sourceCrop.width));
    const cropHeight = Math.max(1, Math.min(image.naturalHeight, sourceCrop.height));
    const cropX = Math.max(0, Math.min(image.naturalWidth - cropWidth, sourceCrop.x));
    const cropY = Math.max(0, Math.min(image.naturalHeight - cropHeight, sourceCrop.y));
    // Covers fit inside 1600 × 900, so a tall crop can't make a huge file (the bucket takes 2 MB at most).
    const scale = Math.min(1, 1600 / cropWidth, 900 / cropHeight);
    canvas.width = square ? 256 : Math.max(1, Math.round(cropWidth * scale));
    canvas.height = square ? 256 : Math.max(1, Math.round(cropHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image editing is unavailable.');
    context.drawImage(image, cropX, cropY, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    return await encodeWebp(canvas, context);
  } finally {
    URL.revokeObjectURL(source);
  }
}

export async function uploadProfileMedia(userId: string, kind: 'avatar' | 'cover', blob: Blob): Promise<string> {
  const path = `${userId}/${kind}.webp`;
  const supabase = await getSupabase();
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { upsert: true, contentType: 'image/webp', cacheControl: '0' });
  if (error) throw error;
  signedUrls.delete(path);
  return path;
}
/** Account deletion: SQL cannot delete Storage files, so the owner removes both before the account goes. */
export async function removeAllProfileMedia(userId: string): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase.storage.from(BUCKET).remove(ownedPaths(userId));
  if (error) throw error;
  signedUrls.clear();
}

export async function removeProfileMedia(userId: string, path: string): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase.storage.from(BUCKET).remove([ownedPath(userId, path)]);
  if (error) throw error;
  signedUrls.delete(path);
}
