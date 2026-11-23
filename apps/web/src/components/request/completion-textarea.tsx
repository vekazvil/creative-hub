'use client';

import { describeHints, type Brand } from '@creative-hub/core';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * A description box that completes short terms in grey: "sell sheet" → " for La Costeña", the
 * brand the person (or the team) usually does this work for. Tab or a click takes it; typing on
 * replaces it. Shown only when the work is named but no brand is, with the caret at the end.
 */
/** Asks `suggestBrand` for the brand used most for any kind of work. */
export const ANY_TYPE = '*';

export function CompletionTextarea({
  value,
  onValueChange,
  brands,
  suggestBrand,
  className,
  onKeyDown,
  ...props
}: Omit<ComponentProps<'textarea'>, 'value' | 'onChange'> & {
  value: string;
  onValueChange: (value: string) => void;
  brands: Brand[];
  /** The brand code to suggest for a work type, or null. */
  suggestBrand: (typeId: string) => Promise<string | null>;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const [settled, setSettled] = useState(value);
  const [caretAtEnd, setCaretAtEnd] = useState(true);
  const [brandForType, setBrandForType] = useState<Record<string, string | null>>({});

  // Only after a short pause in typing, not on every key.
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), 350);
    return () => clearTimeout(t);
  }, [value]);
  const hints = useMemo(() => describeHints(settled, brands), [settled, brands]);
  // Ending with "for" asks for a brand whatever the work is; then any type will do.
  const endsWithFor = /\bfor\s*$/i.test(settled);
  const typeId = hints.types[0]?.id ?? (endsWithFor ? ANY_TYPE : undefined);

  useEffect(() => {
    if (!typeId || typeId in brandForType) return;
    let live = true;
    suggestBrand(typeId)
      .then((code) => live && setBrandForType((m) => ({ ...m, [typeId]: code })))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [typeId, brandForType, suggestBrand]);

  const brand =
    typeId && hints.brands.length === 0
      ? brands.find((b) => b.code === brandForType[typeId] && b.code !== '00')
      : undefined;
  const space = /\s$/.test(value) ? '' : ' ';
  const ghost =
    brand && value === settled && caretAtEnd && value.trim() && !/\n$/.test(value)
      ? /\bfor\s*$/i.test(value)
        ? `${space}${brand.name}`
        : `${space}for ${brand.name}`
      : '';

  function accept() {
    if (!ghost) return;
    onValueChange(value + ghost);
    ref.current?.focus();
  }

  return (
    <div className="relative">
      <textarea
        ref={ref}
        value={value}
        onChange={(e) => {
          onValueChange(e.target.value);
          setCaretAtEnd(e.target.selectionStart === e.target.value.length);
        }}
        onSelect={(e) =>
          setCaretAtEnd(e.currentTarget.selectionStart === e.currentTarget.value.length)
        }
        onScroll={(e) => {
          if (ghostRef.current) ghostRef.current.scrollTop = e.currentTarget.scrollTop;
        }}
        onKeyDown={(e) => {
          if (e.key === 'Tab' && !e.shiftKey && ghost) {
            e.preventDefault();
            accept();
            return;
          }
          onKeyDown?.(e);
        }}
        aria-describedby={ghost ? `${props.id ?? 'notes'}-completion` : undefined}
        className={className}
        {...props}
      />
      {ghost && (
        <>
          <div
            ref={ghostRef}
            aria-hidden
            className={cn(
              className,
              'pointer-events-none absolute inset-0 overflow-hidden break-words whitespace-pre-wrap',
            )}
          >
            <span className="text-transparent">{value}</span>
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={accept}
              className="pointer-events-auto cursor-pointer text-muted-foreground/60 hover:text-muted-foreground"
            >
              {ghost}
              <kbd className="ml-2 rounded-md border border-border px-1.5 py-0.5 align-middle font-sans text-[11px] text-muted-foreground">
                Tab
              </kbd>
            </button>
          </div>
          <span id={`${props.id ?? 'notes'}-completion`} className="sr-only">
            Press Tab to add “{ghost.trim()}”.
          </span>
        </>
      )}
    </div>
  );
}
