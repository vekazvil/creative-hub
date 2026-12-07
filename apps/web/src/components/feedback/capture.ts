'use client';

/**
 * Screenshot capture for the feedback modal.
 *
 * Uses the browser's own screen-capture API rather than a DOM-to-canvas
 * library: it is pixel-exact (what the reporter sees is what we get), needs no
 * dependency, and copes with canvas, PDFs and flip-book pages that DOM
 * renderers mangle. The reporter then drags a rectangle over the frame to point
 * at the part they mean.
 */

export type CapturedFrame = {
  dataUrl: string;
  width: number;
  height: number;
  /** True when the reporter shared this tab, so frame coordinates map to the page. */
  isThisTab: boolean;
};

export function canCaptureScreen(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
    typeof window !== 'undefined' &&
    window.isSecureContext
  );
}

/** One frame from the shared surface, as a PNG data URL. */
export async function captureScreen(): Promise<CapturedFrame> {
  // `preferCurrentTab` is Chromium-only and not in the DOM types yet; other
  // browsers simply show their normal picker.
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { displaySurface: 'browser' },
    audio: false,
    preferCurrentTab: true,
  } as DisplayMediaStreamOptions);

  try {
    const track = stream.getVideoTracks()[0];
    const isThisTab = track?.getSettings().displaySurface === 'browser';

    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();
    await nextFrame(video);

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not read the captured frame.');
    ctx.drawImage(video, 0, 0);
    video.srcObject = null;

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
      isThisTab,
    };
  } finally {
    // Always drop the share indicator, success or not.
    for (const track of stream.getTracks()) track.stop();
  }
}

/** Wait until the video actually has a painted frame, not just metadata. */
function nextFrame(video: HTMLVideoElement): Promise<void> {
  type WithFrameCallback = HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: () => void) => number;
  };
  const withCallback = video as WithFrameCallback;
  if (typeof withCallback.requestVideoFrameCallback === 'function') {
    return new Promise((resolve) => withCallback.requestVideoFrameCallback!(() => resolve()));
  }
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

/** Fractions of the captured frame (0–1), as dragged over the preview. */
export type CropRect = { x: number; y: number; w: number; h: number };

/** Cut the selected rectangle out of a captured frame and hand back a PNG file. */
export async function cropFrame(frame: CapturedFrame, crop: CropRect | null): Promise<File> {
  const img = new Image();
  img.src = frame.dataUrl;
  await img.decode();

  const rect = crop
    ? {
        x: Math.round(crop.x * frame.width),
        y: Math.round(crop.y * frame.height),
        w: Math.max(1, Math.round(crop.w * frame.width)),
        h: Math.max(1, Math.round(crop.h * frame.height)),
      }
    : { x: 0, y: 0, w: frame.width, h: frame.height };

  const canvas = document.createElement('canvas');
  canvas.width = rect.w;
  canvas.height = rect.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not crop the screenshot.');
  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not crop the screenshot.');

  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return new File([blob], `screenshot-${stamp}.png`, { type: 'image/png' });
}

/**
 * Best-effort deep link: the id of the nearest element under the middle of the
 * crop, so the mail can point at `…/admin/products#import-panel` instead of just
 * the page. Only meaningful when the reporter shared this very tab, and the
 * overlay has to step aside for the hit test.
 */
export function sectionIdAtCrop(
  crop: CropRect | null,
  frame: CapturedFrame,
  overlay: HTMLElement | null,
): string | null {
  if (!crop || !frame.isThisTab) return null;

  const x = (crop.x + crop.w / 2) * window.innerWidth;
  const y = (crop.y + crop.h / 2) * window.innerHeight;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

  const previous = overlay?.style.visibility ?? null;
  if (overlay) overlay.style.visibility = 'hidden';
  try {
    let el = document.elementFromPoint(x, y);
    while (el && el !== document.body) {
      if (el.id) return el.id;
      el = el.parentElement;
    }
    return null;
  } finally {
    if (overlay) overlay.style.visibility = previous ?? '';
  }
}
