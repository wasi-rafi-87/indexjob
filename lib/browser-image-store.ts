'use client';

import { CV_UPLOAD_MAX_BYTES, LOCAL_IMAGE_ARCHIVE_MAX_BYTES, JOB_IMAGE_UPLOAD_MAX_BYTES } from './upload-limits';

const DB_NAME = 'letsjob-media-v1';
const STORE_NAME = 'images';

const MAX_IMAGE_BYTES = LOCAL_IMAGE_ARCHIVE_MAX_BYTES;
const MIME_BY_EXTENSION: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' };

export function getImageMimeType(file: File): string {
  const supplied = file.type.toLowerCase();
  if (Object.values(MIME_BY_EXTENSION).includes(supplied)) return supplied;
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  return MIME_BY_EXTENSION[extension] || '';
}

interface StoredImageRecord {
  id: string;
  blob: Blob;
  name: string;
  contentType: string;
  createdAt: string;
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('This browser does not support persistent image storage.'));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open image storage.'));
  });
}

function makeId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

async function optimizeImage(file: File, purpose: 'logo' | 'post' | 'profile'): Promise<Blob> {
  const imageType = getImageMimeType(file);
  if (!imageType) throw new Error('Choose a PNG, JPG, WEBP, GIF or SVG image.');
  if (file.size > MAX_IMAGE_BYTES) throw new Error('Images must be 15 MB or smaller.');
  if (imageType === 'image/svg+xml' || imageType === 'image/gif' || typeof createImageBitmap === 'undefined') return file.slice(0, file.size, imageType);
  try {
    const bitmap = await createImageBitmap(file);
    const maxSide = purpose === 'post' ? 1800 : 640;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) { bitmap.close(); return file; }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const optimized = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', purpose === 'post' ? 0.82 : 0.8));
    return optimized && optimized.size < file.size ? optimized : file;
  } catch {
    return file;
  }
}


/** Compress large post screenshots for the serverless OCR request (Netlify request payloads are much smaller than browser storage). */
export async function prepareImageForOcr(file: File): Promise<File> {
  const type = getImageMimeType(file);
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(type)) {
    throw new Error('For job-post reading, choose a JPG, PNG, WEBP or GIF image.');
  }
  const maxBytes = JOB_IMAGE_UPLOAD_MAX_BYTES;
  // Gemini image input accepts JPEG, PNG and WEBP; animated GIFs are flattened to a readable first-frame JPEG.
  if (file.size <= maxBytes && type !== 'image/gif') return file.type === type ? file : new File([file], file.name, { type });
  if (typeof createImageBitmap === 'undefined') throw new Error('This browser cannot compress the screenshot for reading. Choose an image smaller than 4 MB.');
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error('This image could not be decoded. Try saving it as a JPG or PNG screenshot.'); }
  try {
    for (const maxSide of [2000, 1600, 1280, 1000]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) continue;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.86, 0.76, 0.66, 0.56]) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (blob && blob.size <= maxBytes) return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
      }
    }
  } finally { bitmap.close(); }
  throw new Error('This screenshot is still too large after compression. Crop it to the job post and try again.');
}

/** Store image bytes in IndexedDB; only the stable id is written to the app's localStorage records. */
export async function saveBrowserImage(file: File, purpose: 'logo' | 'post' | 'profile' = 'post'): Promise<string> {
  const imageType = getImageMimeType(file);
  const normalizedFile = file.type === imageType ? file : new File([file], file.name, { type: imageType });
  const blob = await optimizeImage(normalizedFile, purpose);
  const id = makeId();
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put({ id, blob, name: normalizedFile.name, contentType: blob.type || imageType, createdAt: new Date().toISOString() } satisfies StoredImageRecord);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not save this image.'));
    transaction.onabort = () => reject(transaction.error || new Error('Image save was interrupted.'));
  }).finally(() => db.close());
  return `idb://${id}`;
}

export async function loadBrowserImage(reference: string): Promise<string | null> {
  if (!reference.startsWith('idb://')) return reference || null;
  const id = reference.slice('idb://'.length);
  if (!id) return null;
  const db = await openDatabase();
  try {
    const record = await new Promise<StoredImageRecord | undefined>((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(id);
      request.onsuccess = () => resolve(request.result as StoredImageRecord | undefined);
      request.onerror = () => reject(request.error || new Error('Could not read stored image.'));
    });
    return record?.blob ? URL.createObjectURL(record.blob) : null;
  } finally {
    db.close();
  }
}

/** Persist the original CV bytes in the same browser-local IndexedDB store for later audit/download. */
export async function saveBrowserFile(file: File): Promise<string> {
  if (!file.size) throw new Error('The selected file is empty.');
  if (file.size > CV_UPLOAD_MAX_BYTES) throw new Error('CV files must be 4 MB or smaller on this deployment.');
  const id = makeId();
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put({
      id,
      blob: file.slice(0, file.size, file.type || 'application/octet-stream'),
      name: file.name,
      contentType: file.type || 'application/octet-stream',
      createdAt: new Date().toISOString()
    } satisfies StoredImageRecord);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not preserve the original CV file.'));
    transaction.onabort = () => reject(transaction.error || new Error('CV file storage was interrupted.'));
  }).finally(() => db.close());
  return `idb://${id}`;
}

/** Download a browser-local original file using its stable IndexedDB reference. */
export async function downloadBrowserFile(reference: string, fallbackName = 'cv-source-file'): Promise<void> {
  if (!reference.startsWith('idb://')) throw new Error('The stored source file reference is invalid.');
  const id = reference.slice('idb://'.length);
  if (!id) throw new Error('The stored source file reference is empty.');
  const db = await openDatabase();
  let record: StoredImageRecord | undefined;
  try {
    record = await new Promise<StoredImageRecord | undefined>((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(id);
      request.onsuccess = () => resolve(request.result as StoredImageRecord | undefined);
      request.onerror = () => reject(request.error || new Error('Could not retrieve the original CV file.'));
    });
  } finally { db.close(); }
  if (!record?.blob) throw new Error('The original file is no longer available in this browser. Re-import the CV to restore it.');
  const url = URL.createObjectURL(record.blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = record.name || fallbackName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
