'use client';

import { cleanDomain } from '@creative-hub/core';
import { AtSign, Plus, X } from 'lucide-react';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { saveEmailDomains } from './actions';

/** The allowed domains: add one by typing it, remove one with its ×, then save the list. */
export function DomainsEditor({ initial }: { initial: string[] }) {
  const [domains, setDomains] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [saving, startSaving] = useTransition();
  const dirty = domains.join() !== saved.join();

  function add() {
    if (!text.trim()) return;
    const d = cleanDomain(text);
    if (!d) {
      setError(`“${text.trim()}” is not a domain. Type it like vilore.com.`);
      return;
    }
    if (domains.includes(d)) {
      setError(`${d} is already on the list.`);
      return;
    }
    setDomains((list) => [...list, d].sort());
    setText('');
    setError(undefined);
  }

  function save() {
    startSaving(async () => {
      const res = await saveEmailDomains(domains);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDomains(res.domains);
      setSaved(res.domains);
      toast.success('Email domains saved');
    });
  }

  return (
    <section className="mt-8 rounded-3xl bg-card p-5 shadow-(--shadow-card) sm:p-6">
      <form
        className="flex items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="min-w-0 flex-1">
          <label htmlFor="new-domain" className="sr-only">
            Domain to add
          </label>
          <Input
            id="new-domain"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(undefined);
            }}
            placeholder="vilore.com"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={!!error}
            aria-describedby={error ? 'new-domain-error' : undefined}
          />
          {error && (
            <p id="new-domain-error" className="mt-1.5 px-1 text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <Button type="submit" variant="secondary" disabled={!text.trim()}>
          <Plus aria-hidden />
          Add
        </Button>
      </form>

      {domains.length ? (
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Allowed domains">
          {domains.map((d) => (
            <li
              key={d}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent py-1 pr-1 pl-3 text-[14px] font-medium text-accent-foreground"
            >
              <AtSign className="size-3.5 opacity-70" aria-hidden />
              {d}
              <button
                type="button"
                onClick={() => setDomains((list) => list.filter((x) => x !== d))}
                aria-label={`Remove ${d}`}
                className="flex size-6 items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/15"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-sm text-muted-foreground">
          No domains yet. Add at least one before saving.
        </p>
      )}

      <div className="mt-6 flex items-center justify-end gap-3 border-t border-border pt-4">
        {dirty && <span className="text-[13px] text-muted-foreground">Unsaved changes</span>}
        <Button onClick={save} loading={saving} disabled={!dirty || !domains.length}>
          Save
        </Button>
      </div>
    </section>
  );
}
