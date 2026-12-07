/** Shared types and limits for in-app feedback (floating button → form). Safe in the browser. */

/** Larger files go straight from the browser to Drive; smaller ones pass through our server. */
export const FEEDBACK_DIRECT_BYTES = 4 * 1024 * 1024;
export const FEEDBACK_MAX_FILE_BYTES = 50 * 1024 * 1024;
export const FEEDBACK_MAX_FILES = 5;
export const FEEDBACK_MAX_MESSAGE = 5000;

export const FEEDBACK_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
export const FEEDBACK_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
export const FEEDBACK_TYPES = [...FEEDBACK_IMAGE_TYPES, ...FEEDBACK_VIDEO_TYPES];
export const FEEDBACK_ACCEPT = FEEDBACK_TYPES.join(',');

export interface FeedbackAttachment {
  /** The file in the feedback folder on Google Drive. */
  fileId: string;
  filename: string;
  contentType: string;
  size: number;
  kind: 'image' | 'video';
}

export interface FeedbackContext {
  viewport?: string;
  screen?: string;
  userAgent?: string;
  language?: string;
  theme?: string;
  role?: string;
  /** Nearest element with an id under the screenshot crop, when one was found. */
  section?: string;
  /** The deployment the report came from. */
  deployment?: string;
}

export type FeedbackStatus = 'new' | 'in_progress' | 'done';

export const FEEDBACK_STATUS_LABEL: Record<FeedbackStatus, string> = {
  new: 'New',
  in_progress: 'In progress',
  done: 'Done',
};

export interface FeedbackRow {
  id: string;
  createdAt: string;
  name: string;
  email: string;
  message: string;
  pageUrl: string | null;
  pagePath: string | null;
  context: FeedbackContext;
  attachments: FeedbackAttachment[];
  status: FeedbackStatus;
  emailError: string | null;
}

export function kindOf(contentType: string): 'image' | 'video' | null {
  if (contentType.startsWith('image/')) return 'image';
  if (contentType.startsWith('video/')) return 'video';
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
