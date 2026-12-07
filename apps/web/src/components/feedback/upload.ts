'use client';

import { createFeedbackUpload } from '@/app/(app)/feedback/actions';
import {
  FEEDBACK_DIRECT_BYTES,
  FEEDBACK_MAX_FILE_BYTES,
  formatBytes,
  kindOf,
  type FeedbackAttachment,
} from '@/lib/feedback';

/** Longest edge a photo is downscaled to before upload: plenty for a bug report. */
const MAX_IMAGE_EDGE = 2000;
/** Give up on the in-browser resize rather than stall the upload behind it. */
const PREPARE_TIMEOUT_MS = 8_000;
/** A 50 MB video on a slow line: generous, but finite. */
const UPLOAD_TIMEOUT_MS = 10 * 60_000;

/**
 * Shrinks an oversized photo or screenshot in the browser, so a 12 MP phone picture or a
 * retina screenshot doesn't travel as it is. GIFs pass through (a canvas would flatten the
 * animation). Any hiccup falls back to the original file.
 */
export async function prepareImage(file: File): Promise<File> {
  if (file.type === 'image/gif') return file;
  const timeout = new Promise<File>((resolve) =>
    window.setTimeout(() => resolve(file), PREPARE_TIMEOUT_MS),
  );
  return Promise.race([resizeImage(file).catch(() => file), timeout]);
}

async function resizeImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    if (longest <= MAX_IMAGE_EDGE && file.size <= FEEDBACK_DIRECT_BYTES) return file;
    const scale = Math.min(1, MAX_IMAGE_EDGE / longest);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.9),
    );
    if (!blob || blob.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, '') || 'image';
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}

/** One request with upload progress (fetch cannot report it), answered with JSON. */
function send<T>(
  method: 'POST' | 'PUT',
  url: string,
  body: XMLHttpRequestBodyInit,
  file: File,
  opts: { onProgress?: (fraction: number) => void; contentType?: string },
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.timeout = UPLOAD_TIMEOUT_MS;
    if (opts.contentType) xhr.setRequestHeader('Content-Type', opts.contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onProgress?.(e.loaded / e.total);
    };
    xhr.onload = () => {
      let data: (T & { error?: string }) | undefined;
      try {
        data = JSON.parse(xhr.responseText) as T & { error?: string };
      } catch {
        /* not JSON: keep the status code */
      }
      if (xhr.status >= 200 && xhr.status < 300 && data) {
        opts.onProgress?.(1);
        resolve(data);
        return;
      }
      reject(new Error(`${file.name}: ${data?.error ?? `upload failed (${xhr.status})`}`));
    };
    xhr.onerror = () => reject(new Error(`${file.name}: network error.`));
    xhr.ontimeout = () => reject(new Error(`${file.name}: upload timed out, try a smaller file.`));
    xhr.send(body);
  });
}

/**
 * Uploads one attachment to the feedback folder on Google Drive. Files up to 4 MB (screenshots,
 * photos) pass through our server; larger ones (video) go from the browser straight to Drive,
 * to an upload the server opened, so they never meet the request size limit.
 */
export async function uploadFeedbackFile(
  file: File,
  opts: { onProgress?: (fraction: number) => void } = {},
): Promise<FeedbackAttachment> {
  const kind = kindOf(file.type);
  if (!kind) throw new Error(`${file.name}: unsupported file type.`);
  if (file.size > FEEDBACK_MAX_FILE_BYTES)
    throw new Error(
      `${file.name} is ${formatBytes(file.size)}, the limit is ${formatBytes(FEEDBACK_MAX_FILE_BYTES)}.`,
    );

  let fileId: string;
  if (file.size <= FEEDBACK_DIRECT_BYTES) {
    const body = new FormData();
    body.set('file', file);
    fileId = (await send<{ fileId: string }>('POST', '/api/feedback/uploads', body, file, opts))
      .fileId;
  } else {
    const ticket = await createFeedbackUpload({
      filename: file.name,
      contentType: file.type,
      size: file.size,
    });
    if (!ticket.ok) throw new Error(`${file.name}: ${ticket.error}`);
    fileId = (
      await send<{ id: string }>('PUT', ticket.url, file, file, {
        ...opts,
        contentType: file.type,
      })
    ).id;
  }
  return { fileId, filename: file.name, contentType: file.type, size: file.size, kind };
}
