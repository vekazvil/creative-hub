'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  FEEDBACK_ACCEPT,
  FEEDBACK_MAX_FILES,
  formatBytes,
  kindOf,
  type FeedbackAttachment,
} from '@/lib/feedback';
import { submitFeedback } from '@/app/(app)/feedback/actions';
import { prepareImage, uploadFeedbackFile } from './upload';
import {
  canCaptureScreen,
  captureScreen,
  cropFrame,
  sectionIdAtCrop,
  type CapturedFrame,
  type CropRect,
} from './capture';

const fieldClass =
  'w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50';

const labelClass =
  'block text-xs font-semibold uppercase tracking-[0.04em] text-zinc-500 dark:text-zinc-400';

/** One attachment as the modal sees it: uploading, uploaded, or failed. */
type Item = {
  id: string;
  filename: string;
  size: number;
  kind: 'image' | 'video';
  previewUrl: string | null;
  progress: number;
  state: 'uploading' | 'done' | 'error';
  error?: string;
  attachment?: FeedbackAttachment;
};

export function FeedbackModal({
  defaultName,
  defaultEmail,
  files,
  onClose,
}: {
  defaultName: string;
  defaultEmail: string;
  /** Attachments need Google Drive; without it the form takes the message only. */
  files: boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [message, setMessage] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [frame, setFrame] = useState<CapturedFrame | null>(null);
  const [section, setSection] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Mirrors `items` so the add/remove paths can read the current list without
  // doing work inside a state updater.
  const itemsRef = useRef<Item[]>([]);
  // Rendered with `ssr: false`, so the browser APIs are there on first render.
  const [canCapture] = useState(canCaptureScreen);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Keep the page behind the modal still, and put it back on the way out.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const busy = submitting || sent;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy && !frame) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, frame, onClose]);

  // Object URLs for the thumbnails are ours to release.
  useEffect(
    () => () => {
      for (const item of itemsRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    },
    [],
  );

  const addFiles = useCallback(async (incoming: File[]) => {
    const room = FEEDBACK_MAX_FILES - itemsRef.current.length;
    if (room <= 0) {
      toast.error(`Up to ${FEEDBACK_MAX_FILES} files per report.`);
      return;
    }
    if (incoming.length > room) {
      toast.error(`Only ${room} more file${room === 1 ? '' : 's'} fit.`);
    }

    const accepted: { item: Item; file: File }[] = [];
    for (const file of incoming.slice(0, room)) {
      const kind = kindOf(file.type);
      if (!kind) {
        toast.error(`${file.name}: images and video only.`);
        continue;
      }
      accepted.push({
        item: {
          id: crypto.randomUUID(),
          filename: file.name,
          size: file.size,
          kind,
          previewUrl: URL.createObjectURL(file),
          progress: 0,
          state: 'uploading',
        },
        file,
      });
    }
    if (!accepted.length) return;

    itemsRef.current = [...itemsRef.current, ...accepted.map((a) => a.item)];
    setItems(itemsRef.current);

    // Upload as soon as a file is picked, so pressing Send is instant.
    for (const { item, file } of accepted) {
      void (async () => {
        try {
          const prepared = item.kind === 'image' ? await prepareImage(file) : file;
          const attachment = await uploadFeedbackFile(prepared, {
            onProgress: (fraction) =>
              setItems((prev) =>
                prev.map((i) => (i.id === item.id ? { ...i, progress: fraction } : i)),
              ),
          });
          setItems((prev) =>
            prev.map((i) =>
              i.id === item.id
                ? { ...i, state: 'done', progress: 1, attachment, size: attachment.size }
                : i,
            ),
          );
        } catch (err) {
          const detail = err instanceof Error ? err.message : 'Upload failed.';
          setItems((prev) =>
            prev.map((i) => (i.id === item.id ? { ...i, state: 'error', error: detail } : i)),
          );
          toast.error(detail);
        }
      })();
    }
  }, []);

  function removeItem(id: string) {
    const item = itemsRef.current.find((i) => i.id === id);
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  async function startCapture() {
    setCapturing(true);
    // Let the browser paint the hidden state first — otherwise the modal ends
    // up in its own screenshot.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    try {
      setFrame(await captureScreen());
    } catch (err) {
      // Dismissing the browser's share picker is a normal outcome, not an error.
      if (!(err instanceof DOMException && err.name === 'NotAllowedError')) {
        toast.error(err instanceof Error ? err.message : 'Could not capture the screen.');
      }
    } finally {
      setCapturing(false);
    }
  }

  async function applyCrop(crop: CropRect | null) {
    if (!frame) return;
    const captured = frame;
    try {
      const found = sectionIdAtCrop(crop, captured, document.getElementById('fb-crop-overlay'));
      const file = await cropFrame(captured, crop);
      setSection(found);
      setFrame(null);
      await addFiles([file]);
    } catch (err) {
      setFrame(null);
      toast.error(err instanceof Error ? err.message : 'Could not use that screenshot.');
    }
  }

  function pageLink(): string {
    if (typeof window === 'undefined') return '';
    const url = new URL(window.location.href);
    if (section) url.hash = section;
    return url.toString();
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (items.some((i) => i.state === 'uploading')) {
      toast.error('Hold on — attachments are still uploading.');
      return;
    }

    setSubmitting(true);
    const result = await submitFeedback({
      name: name.trim(),
      email: email.trim(),
      message: message.trim(),
      pageUrl: pageLink(),
      pagePath: window.location.pathname,
      context: {
        viewport: `${window.innerWidth}×${window.innerHeight}`,
        screen: `${window.screen.width}×${window.screen.height} @${window.devicePixelRatio}x`,
        userAgent: navigator.userAgent,
        language: navigator.language,
        theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
        ...(section ? { section } : {}),
      },
      attachments: items
        .filter((i) => i.state === 'done' && i.attachment)
        .map((i) => i.attachment!),
    });

    if (!result.ok) {
      setSubmitting(false);
      toast.error(result.error);
      return;
    }

    setSubmitting(false);
    setSent(true);
    window.setTimeout(onClose, 2200);
  }

  if (frame) {
    return createPortal(
      <CropOverlay frame={frame} onCancel={() => setFrame(null)} onConfirm={applyCrop} />,
      document.body,
    );
  }

  // Hidden (not unmounted) during capture so the form state survives.
  if (capturing) return null;

  const uploading = items.filter((i) => i.state === 'uploading').length;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-end justify-center p-0 sm:items-center sm:p-6 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Send feedback"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={() => !busy && onClose()}
        className="fb-fade-in absolute inset-0 cursor-default bg-zinc-900/50 backdrop-blur-[2px]"
      />

      <div className="fb-panel-in relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl dark:border-zinc-800 dark:bg-zinc-900">
        {sent ? (
          <SentState count={items.length} />
        ) : (
          <>
            <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
              <div>
                <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">Send feedback</h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Bug, idea, or something that looks wrong — we read every one.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="-mt-1 -mr-1 rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-600 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
                aria-label="Close"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form
              onSubmit={onSubmit}
              className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className={labelClass} htmlFor="fb-name">
                    Your name
                  </label>
                  <input
                    id="fb-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    maxLength={120}
                    disabled={submitting}
                    className={fieldClass}
                    placeholder="Jane Doe"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={labelClass} htmlFor="fb-email">
                    Your email
                  </label>
                  <input
                    id="fb-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    maxLength={200}
                    disabled={submitting}
                    className={fieldClass}
                    placeholder="you@company.com"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className={labelClass} htmlFor="fb-message">
                  What happened?
                </label>
                <textarea
                  id="fb-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  rows={5}
                  maxLength={5000}
                  disabled={submitting}
                  autoFocus
                  className={`${fieldClass} resize-y`}
                  placeholder="Describe what you expected and what you got instead…"
                />
              </div>

              {files && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={labelClass}>Screenshots &amp; video</span>
                    <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                      {items.length}/{FEEDBACK_MAX_FILES}
                    </span>
                  </div>

                  {/* Drop zone — the whole area opens the picker; drag-over lights it up. */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      void addFiles(Array.from(e.dataTransfer.files));
                    }}
                    aria-disabled={submitting || items.length >= FEEDBACK_MAX_FILES}
                    className={`group/drop flex flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed px-4 py-7 text-center transition-[border-color,background-color,transform] duration-200 focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none ${
                      dragOver
                        ? 'scale-[1.01] border-primary bg-primary/5'
                        : 'border-zinc-300 bg-zinc-50/60 hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950/40 dark:hover:border-zinc-600'
                    } ${submitting || items.length >= FEEDBACK_MAX_FILES ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}
                  >
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-full transition-[background-color,color,transform] duration-200 ${
                        dragOver
                          ? '-translate-y-0.5 bg-primary text-white'
                          : 'bg-white text-zinc-400 shadow-sm ring-1 ring-zinc-200 group-hover/drop:text-primary dark:bg-zinc-900 dark:ring-zinc-700'
                      }`}
                    >
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden
                      >
                        <path d="M12 16V4m0 0-4 4m4-4 4 4" />
                        <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
                      </svg>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm transition group-hover/drop:bg-primary/90">
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        aria-hidden
                      >
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                      Add files
                    </span>
                    <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                      {dragOver
                        ? 'Drop to attach'
                        : 'or drag & drop · images and video up to 50 MB'}
                    </span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={FEEDBACK_ACCEPT}
                      multiple
                      hidden
                      onChange={(e) => {
                        void addFiles(Array.from(e.target.files ?? []));
                        e.target.value = '';
                      }}
                    />
                  </div>

                  {canCapture && (
                    <button
                      type="button"
                      onClick={() => void startCapture()}
                      disabled={submitting || items.length >= FEEDBACK_MAX_FILES}
                      className="group/cap flex w-full items-center gap-3 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-left transition hover:border-primary/50 hover:bg-primary/[0.04] disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-primary/10"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-transform duration-200 group-hover/cap:scale-105">
                        <svg
                          width="17"
                          height="17"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden
                        >
                          <path d="M3 7h3l2-2h8l2 2h3v12H3z" />
                          <circle cx="12" cy="13" r="3.5" />
                        </svg>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                          Capture a section
                        </span>
                        <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">
                          Screenshot this page and drag over the part you mean
                        </span>
                      </span>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden
                        className="shrink-0 text-zinc-300 transition-transform duration-200 group-hover/cap:translate-x-0.5 group-hover/cap:text-primary dark:text-zinc-600"
                      >
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    </button>
                  )}

                  {items.length > 0 && (
                    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {items.map((item) => (
                        <AttachmentTile
                          key={item.id}
                          item={item}
                          onRemove={() => removeItem(item.id)}
                          disabled={submitting}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <p className="rounded-lg bg-zinc-50 px-3 py-2 text-[11px] leading-relaxed text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
                We also attach this page&apos;s link
                {section ? (
                  <>
                    {' '}
                    (<code className="text-zinc-600 dark:text-zinc-300">#{section}</code>)
                  </>
                ) : null}
                , your browser and screen size — so we can find it faster.
              </p>

              <div className="sticky bottom-0 -mx-5 mt-auto flex items-center justify-end gap-2 border-t border-zinc-200 bg-white px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="rounded-md px-3 py-2 text-sm font-medium text-zinc-500 transition hover:text-zinc-800 disabled:opacity-50 dark:hover:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploading > 0}
                  className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/90 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                      Sending…
                    </>
                  ) : uploading > 0 ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                      Uploading {uploading}…
                    </>
                  ) : (
                    <>
                      Send feedback
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden
                      >
                        <path d="m22 2-7 20-4-9-9-4z" />
                      </svg>
                    </>
                  )}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

function SentState({ count }: { count: number }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="fb-badge-pop flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
        <svg
          className="fb-check"
          width="34"
          height="34"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="m5 13 4 4L19 7" />
        </svg>
      </span>
      <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
        Thanks — it&apos;s on its way
      </h2>
      <p className="max-w-xs text-sm text-zinc-500 dark:text-zinc-400">
        {count > 0
          ? `Your note and ${count} file${count === 1 ? '' : 's'} landed in our inbox.`
          : 'Your note landed in our inbox.'}{' '}
        We&apos;ll reply to the email you gave us.
      </p>
    </div>
  );
}

function AttachmentTile({
  item,
  onRemove,
  disabled,
}: {
  item: Item;
  onRemove: () => void;
  disabled: boolean;
}) {
  const failed = item.state === 'error';
  return (
    <li
      className={`fb-tile-in group relative aspect-square overflow-hidden rounded-lg border bg-zinc-100 dark:bg-zinc-950 ${
        failed ? 'border-red-300 dark:border-red-900' : 'border-zinc-200 dark:border-zinc-800'
      }`}
      title={`${item.filename} · ${formatBytes(item.size)}${item.error ? ` · ${item.error}` : ''}`}
    >
      {item.kind === 'image' && item.previewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.previewUrl} alt={item.filename} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-zinc-400">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="m23 7-7 5 7 5z" />
            <rect x="1" y="5" width="15" height="14" rx="2" />
          </svg>
        </div>
      )}

      {item.state === 'uploading' && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900/45">
          <ProgressRing value={item.progress} />
        </div>
      )}
      {item.state === 'done' && (
        <span className="fb-badge-pop absolute bottom-1 left-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white shadow">
          <svg
            className="fb-check"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="m5 13 4 4L19 7" />
          </svg>
        </span>
      )}
      {failed && (
        <span className="absolute inset-x-0 bottom-0 bg-red-600/90 px-1 py-0.5 text-center text-[10px] font-medium text-white">
          Failed
        </span>
      )}

      <button
        type="button"
        onClick={onRemove}
        disabled={disabled}
        aria-label={`Remove ${item.filename}`}
        className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900/70 text-white opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 disabled:hidden"
      >
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          aria-hidden
        >
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </li>
  );
}

function ProgressRing({ value }: { value: number }) {
  const radius = 13;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg className="fb-ring -rotate-90" width="34" height="34" viewBox="0 0 34 34" aria-hidden>
      <circle
        cx="17"
        cy="17"
        r={radius}
        fill="none"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="3"
      />
      <circle
        cx="17"
        cy="17"
        r={radius}
        fill="none"
        stroke="#0a84ff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - Math.min(1, Math.max(0.04, value)))}
      />
    </svg>
  );
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Full-screen preview of the captured frame; drag to keep just one part. */
function CropOverlay({
  frame,
  onCancel,
  onConfirm,
}: {
  frame: CapturedFrame;
  onCancel: () => void;
  onConfirm: (crop: CropRect | null) => void | Promise<void>;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [rect, setRect] = useState<CropRect | null>(null);
  // Cropping a large frame takes a moment: one click only, with a spinner on the button pressed.
  // The overlay closes when it is done, so this never needs resetting.
  const [working, setWorking] = useState<'whole' | 'selection' | null>(null);

  function confirm(which: 'whole' | 'selection', crop: CropRect | null) {
    if (working) return;
    setWorking(which);
    void onConfirm(crop);
  }

  function pointAt(e: React.PointerEvent): { x: number; y: number } {
    const box = imgRef.current!.getBoundingClientRect();
    return {
      x: clamp01((e.clientX - box.left) / box.width),
      y: clamp01((e.clientY - box.top) / box.height),
    };
  }

  return (
    <div
      id="fb-crop-overlay"
      className="fb-fade-in fixed inset-0 z-[140] flex flex-col bg-zinc-950/90 p-4 print:hidden"
    >
      <div className="mx-auto mb-3 flex w-full max-w-4xl items-center justify-between gap-3">
        <p className="text-sm font-medium text-white">
          Drag over the part you mean — or send the whole screen.
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md px-3 py-1.5 text-sm font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
        >
          Cancel
        </button>
      </div>

      <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 items-center justify-center">
        <div
          className="relative touch-none select-none"
          onPointerDown={(e) => {
            const p = pointAt(e);
            start.current = p;
            setRect({ x: p.x, y: p.y, w: 0, h: 0 });
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!start.current) return;
            const p = pointAt(e);
            setRect({
              x: Math.min(start.current.x, p.x),
              y: Math.min(start.current.y, p.y),
              w: Math.abs(p.x - start.current.x),
              h: Math.abs(p.y - start.current.y),
            });
          }}
          onPointerUp={() => {
            start.current = null;
            setRect((r) => (r && r.w > 0.01 && r.h > 0.01 ? r : null));
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={frame.dataUrl}
            alt="Captured screen"
            className="max-h-[70vh] w-auto max-w-full rounded-lg border border-white/20 shadow-2xl"
            draggable={false}
          />
          {rect && (
            <div
              className="pointer-events-none absolute border-2 border-primary bg-primary/15"
              style={{
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${rect.w * 100}%`,
                height: `${rect.h * 100}%`,
              }}
            />
          )}
        </div>
      </div>

      <div className="mx-auto mt-3 flex w-full max-w-4xl items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => confirm('whole', null)}
          disabled={!!working}
          aria-busy={working === 'whole' || undefined}
          className="inline-flex items-center gap-2 rounded-md border border-white/25 px-3 py-2 text-sm font-medium text-white transition hover:bg-white/10 disabled:opacity-50"
        >
          {working === 'whole' && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Use whole screen
        </button>
        <button
          type="button"
          onClick={() => confirm('selection', rect)}
          disabled={!rect || !!working}
          aria-busy={working === 'selection' || undefined}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary/90 disabled:opacity-50"
        >
          {working === 'selection' && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Use selection
        </button>
      </div>
    </div>
  );
}
