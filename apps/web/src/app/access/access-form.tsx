'use client';

import { KeyRound } from 'lucide-react';
import { useState, useTransition, type FormEvent } from 'react';

import { Field, FormAlert } from '@/components/auth/field';
import { Button } from '@/components/ui/button';

import { unlockWithKey } from './actions';

export function AccessForm({ next }: { next: string }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!key.trim()) return;
    setError(undefined);
    start(async () => {
      const res = await unlockWithKey(key, next);
      if (res && !res.ok) setError(res.error);
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <FormAlert message={error} />
      <Field
        label="Access key"
        type="password"
        name="access-key"
        autoComplete="off"
        autoFocus
        value={key}
        onChange={(e) => {
          setKey(e.target.value);
          setError(undefined);
        }}
      />
      <Button type="submit" className="w-full" loading={pending} disabled={!key.trim()}>
        {!pending && <KeyRound aria-hidden />}
        Continue
      </Button>
    </form>
  );
}
