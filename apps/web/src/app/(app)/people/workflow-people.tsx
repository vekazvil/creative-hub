'use client';

import { WORKFLOW_ROLES, type WorkflowPeople } from '@creative-hub/core';
import { Handshake } from 'lucide-react';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

import { saveWorkflowPeopleAction } from './actions';

const input =
  'h-11 w-full rounded-xl border border-input bg-background px-3.5 text-[15px] outline-none focus-visible:ring-4 focus-visible:ring-ring/25';

/**
 * Who a project brings in from outside the creative team: finance for budgets, legal for
 * claims, the packaging contact for every packaging project, and who approves emails to outside
 * contacts when a project has no owner.
 */
export function WorkflowPeopleCard({ initial }: { initial: WorkflowPeople }) {
  const [people, setPeople] = useState({
    finance: initial.finance ?? { name: '', email: '' },
    legal: initial.legal ?? { name: '', email: '' },
    packaging: initial.packaging ?? { name: '', email: '' },
  });
  const [approvers, setApprovers] = useState(initial.emailApprovers.join(', '));
  const [pending, start] = useTransition();

  function save() {
    start(async () => {
      const res = await saveWorkflowPeopleAction({
        ...people,
        emailApprovers: approvers.split(/[,;\s]+/).filter(Boolean),
      });
      if (!res.ok) toast.error(res.error);
      else toast.success('Saved');
    });
  }

  return (
    <section
      aria-labelledby="workflow-people"
      className="mt-14 rounded-3xl bg-card p-6 shadow-(--shadow-card) sm:p-8"
    >
      <div className="flex items-start gap-3">
        <Handshake className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div>
          <h2 id="workflow-people" className="text-[20px] font-semibold">
            Finance, legal and email approval
          </h2>
          <p className="mt-0.5 text-[15px] text-muted-foreground">
            Who a project brings in from outside the creative team. Their name goes on their task,
            and they hear by email when a project needs them.
          </p>
        </div>
      </div>

      <div className="mt-6 space-y-5">
        {WORKFLOW_ROLES.map((role) => (
          <fieldset key={role.id} className="grid gap-3 sm:grid-cols-[180px_1fr_1fr] sm:items-end">
            <legend className="sr-only">{role.label}</legend>
            <div>
              <div className="text-[15px] font-medium">{role.label}</div>
              <div className="text-sm text-muted-foreground">{role.hint}</div>
            </div>
            <div>
              <label htmlFor={`${role.id}-name`} className="text-sm text-muted-foreground">
                Name
              </label>
              <input
                id={`${role.id}-name`}
                className={input}
                value={people[role.id].name}
                maxLength={120}
                onChange={(e) =>
                  setPeople((p) => ({ ...p, [role.id]: { ...p[role.id], name: e.target.value } }))
                }
              />
            </div>
            <div>
              <label htmlFor={`${role.id}-email`} className="text-sm text-muted-foreground">
                Email
              </label>
              <input
                id={`${role.id}-email`}
                type="email"
                className={input}
                value={people[role.id].email}
                maxLength={320}
                onChange={(e) =>
                  setPeople((p) => ({ ...p, [role.id]: { ...p[role.id], email: e.target.value } }))
                }
              />
            </div>
          </fieldset>
        ))}

        <div className="grid gap-3 border-t border-border pt-5 sm:grid-cols-[180px_1fr] sm:items-end">
          <div>
            <div className="text-[15px] font-medium">Email approval</div>
            <div className="text-sm text-muted-foreground">
              Approve emails to outside contacts when a project has no owner.
            </div>
          </div>
          <div>
            <label htmlFor="email-approvers" className="text-sm text-muted-foreground">
              Emails, in order, separated by commas
            </label>
            <input
              id="email-approvers"
              className={input}
              value={approvers}
              maxLength={800}
              placeholder="ana@company.com, nabor@company.com"
              onChange={(e) => setApprovers(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="mt-6 flex justify-end">
        <Button onClick={save} loading={pending}>
          Save
        </Button>
      </div>
    </section>
  );
}
