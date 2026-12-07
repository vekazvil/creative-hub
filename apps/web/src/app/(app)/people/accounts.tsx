'use client';

import { ShieldCheck } from 'lucide-react';
import { useTransition } from 'react';
import { toast } from 'sonner';

import { changeRole } from './actions';

interface Account {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'employee';
  fixed: boolean;
}

/**
 * Everyone with an account and their role. An admin sees every project and manages the lists;
 * an employee sees their own work.
 */
export function Accounts({
  accounts,
  me,
  open,
}: {
  accounts: Account[];
  me: string;
  /** Nobody is an admin yet, so everyone is treated as one. */
  open: boolean;
}) {
  const [pending, start] = useTransition();

  function change(id: string, role: 'admin' | 'employee') {
    start(async () => {
      const res = await changeRole(id, role);
      if (!res.ok) toast.error(res.error);
      else toast.success('Role saved.');
    });
  }

  return (
    <section className="mt-14">
      <h2 className="text-[24px] font-semibold">Accounts and roles</h2>
      <p className="mt-1 max-w-xl text-[15px] text-muted-foreground">
        Admins see every project and manage People, Merch items and feedback. Employees see their
        own work.
      </p>
      {open && (
        <p className="mt-4 flex max-w-xl gap-2.5 rounded-2xl bg-[#fff4e5] p-4 text-[15px] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]">
          <ShieldCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
          Nobody is an admin yet, so everyone can open these pages. Make the first person an admin
          to close them for the rest.
        </p>
      )}
      <ul className="mt-5 divide-y divide-border overflow-hidden rounded-3xl bg-card shadow-(--shadow-card)">
        {accounts.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="min-w-0">
              <div className="truncate text-[15px] font-medium">
                {a.name}
                {a.email === me && <span className="ml-2 text-muted-foreground">(you)</span>}
              </div>
              <div className="truncate text-[14px] text-muted-foreground">{a.email}</div>
            </div>
            <select
              aria-label={`Role of ${a.name}`}
              value={a.role}
              disabled={pending || a.fixed}
              title={a.fixed ? 'Set in the app’s configuration (ADMIN_EMAILS)' : undefined}
              onChange={(e) => change(a.id, e.target.value as 'admin' | 'employee')}
              className="h-10 rounded-xl border border-input bg-background px-3 text-[15px] outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15 disabled:opacity-60"
            >
              <option value="employee">Employee</option>
              <option value="admin">Admin</option>
            </select>
          </li>
        ))}
      </ul>
    </section>
  );
}
