/** What a good first description holds. Shown wherever someone describes a request. */
export function BriefTips({ className }: { className?: string }) {
  return (
    <details className={className ?? 'mt-4 text-sm text-muted-foreground'}>
      <summary className="cursor-pointer font-medium text-foreground/80 hover:text-foreground">
        How to write a good brief
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>Say what you need and for which brand: “sell sheet for La Costeña”.</li>
        <li>Say who it is for and where it will be used.</li>
        <li>Give real dates: when you need a first draft and the final files.</li>
        <li>Name the products, and the one thing it must say.</li>
        <li>If something like it was made before, mention it or paste the link.</li>
      </ul>
    </details>
  );
}
