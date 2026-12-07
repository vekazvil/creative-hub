import { feedbackEnabled, feedbackFilesOn } from '@/lib/feedback-server';

import { FeedbackLauncher } from './feedback-launcher';

/**
 * Mounted from the signed-in layout: the floating Feedback button on every page. Renders
 * nothing when FEEDBACK_ENABLED is "false", so it can be switched off without a deploy.
 */
export function FeedbackMount({ user }: { user: { name: string; email: string } }) {
  if (!feedbackEnabled()) return null;
  return <FeedbackLauncher name={user.name} email={user.email} files={feedbackFilesOn()} />;
}
