import 'server-only';

import { canApprove } from '@/lib/approvals';
import { isAdmin } from '@/lib/roles';
import { requireSession } from '@/lib/session';

import { accountHelp } from './content';

/**
 * The Help of whoever is signed in. Their role is read on the server for every page, so what an
 * employee is sent never includes the approvers' or the admins' guides, also not by asking for
 * such a guide by its address.
 */
export async function sessionHelp() {
  const { user } = await requireSession();
  const admin = await isAdmin(user.email);
  return accountHelp({ admin, approver: canApprove(user.email) });
}
