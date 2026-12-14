import 'server-only';

/*
 * Switches for what changes how a request is sent or what goes out of the app. Off unless set
 * to "true", so a deployment without them behaves as before.
 */

/**
 * Submit now, start later: a request can be sent with details still missing (SKUs, specs,
 * assets, budget); it waits on them with a checklist. For signed-in requesters; a request sent
 * through a public link still needs every answer.
 */
export const startLaterOn = () => process.env.START_LATER === 'true';

/**
 * The agent drafts emails to a request's outside contacts for what is still missing; each one
 * waits for the project's owner to approve before it is sent.
 */
export const agentEmailsOn = () => process.env.AGENT_EMAILS === 'true';

/** A complex request gets its extra tasks, and finance and legal are brought in. */
export const tailoredPlanOn = () => process.env.TAILORED_PLAN === 'true';
