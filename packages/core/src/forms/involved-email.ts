/*
 * Emails to the person involved in context: when the request is sent, when a draft is ready
 * and when it is approved. Each goes once per request. The moments come from the team's
 * Monday status, read when someone opens their requests.
 */

export type InvolvedEmailKind = 'sent' | 'draft_ready' | 'approved';

/** Monday statuses that mean a draft waits for the requester's review. */
export const DRAFT_READY = /for feedback|requester review/i;
/** Monday statuses that mean the work is approved. */
const APPROVED = /^(approved|done|delivered)$/i;

/** Which status emails the team's current status calls for (the sent email is sent on Send). */
export function involvedEmailsDue(team: {
  statusLabel: string | null;
  phase: string | null;
}): InvolvedEmailKind[] {
  const label = team.statusLabel?.trim() ?? '';
  if (APPROVED.test(label) || team.phase === 'delivered') return ['approved'];
  if (DRAFT_READY.test(label)) return ['draft_ready'];
  return [];
}

export interface InvolvedEmailInput {
  to: { name: string | null; email: string };
  requester: string;
  title: string;
  typeName: string;
  brand: string | null;
  firstDraft: string | null;
  finalFiles: string | null;
  /** The request in Creative Hub. */
  link: string | null;
}

export function involvedEmail(
  kind: InvolvedEmailKind,
  p: InvolvedEmailInput,
): { to: string; subject: string; text: string } {
  const hello = `Hi ${p.to.name?.split(/\s+/)[0] || 'there'},`;
  const what = `${p.title} (${p.typeName}${p.brand ? `, ${p.brand}` : ''})`;
  const dates = [
    p.firstDraft && `First draft: ${p.firstDraft}`,
    p.finalFiles && `Final files: ${p.finalFiles}`,
  ]
    .filter(Boolean)
    .join('\n');
  const link = p.link ? `\n\nSee the request: ${p.link}` : '';
  const why = `\n\nYou get this because ${p.requester} named you as the person involved in this request.`;
  const body = {
    sent: {
      subject: `New creative request: ${p.title}`,
      text: `${hello}\n\n${p.requester} sent a request to the creative team: ${what}.${dates ? `\n\n${dates}` : ''}\n\nThe team may contact you when specs or files are missing.`,
    },
    draft_ready: {
      subject: `Draft ready: ${p.title}`,
      text: `${hello}\n\nA draft of ${what} is ready for review.`,
    },
    approved: {
      subject: `Approved: ${p.title}`,
      text: `${hello}\n\n${what} is approved.`,
    },
  }[kind];
  return { to: p.to.email, subject: body.subject, text: `${body.text}${link}${why}` };
}

/**
 * Emails to the reporter, the person outside Creative Hub a public link was made for: when
 * their request is sent, when a draft is ready and when it is delivered. Same moments as the
 * person involved; the words are for someone who sent the request themselves.
 */
export function reporterEmail(
  kind: InvolvedEmailKind,
  p: Omit<InvolvedEmailInput, 'requester'> & { linkOwner: string },
): { to: string; subject: string; text: string } {
  const hello = `Hi ${p.to.name?.split(/\s+/)[0] || 'there'},`;
  const what = `${p.title} (${p.typeName}${p.brand ? `, ${p.brand}` : ''})`;
  const dates = [
    p.firstDraft && `First draft: ${p.firstDraft}`,
    p.finalFiles && `Final files: ${p.finalFiles}`,
  ]
    .filter(Boolean)
    .join('\n');
  const body = {
    sent: {
      subject: `We got your request: ${p.title}`,
      text: `${hello}\n\nThanks, your request reached the creative team: ${what}.${dates ? `\n\n${dates}` : ''}\n\nThe team may contact you when specs or files are missing.`,
    },
    draft_ready: {
      subject: `Draft ready: ${p.title}`,
      text: `${hello}\n\nA draft of ${what} is ready for review. ${p.linkOwner} will share it with you.`,
    },
    approved: {
      subject: `Delivered: ${p.title}`,
      text: `${hello}\n\n${what} is done and delivered.`,
    },
  }[kind];
  const why = `\n\nYou get this because you sent this request through the link ${p.linkOwner} shared with you.`;
  return { to: p.to.email, subject: body.subject, text: `${body.text}${why}` };
}

/** The email to the people who approve urgent requests, when one arrives. */
export function approvalNeededEmail(p: {
  to: string;
  requester: string;
  title: string;
  typeName: string;
  finalFiles: string | null;
  workingDays: number | null;
  link: string | null;
}): { to: string; subject: string; text: string } {
  const due = [
    p.workingDays !== null &&
      `due in ${p.workingDays} working day${p.workingDays === 1 ? '' : 's'}`,
    p.finalFiles && `final files ${p.finalFiles}`,
  ].filter(Boolean);
  return {
    to: p.to,
    subject: `Urgent request to approve: ${p.title}`,
    text: `Hi,\n\n${p.requester} sent an urgent request: ${p.title} (${p.typeName})${due.length ? `, ${due.join(', ')}` : ''}.\n\nIt waits for your approval before the team starts.${p.link ? `\n\nApprove or reject: ${p.link}` : ''}`,
  };
}
