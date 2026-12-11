/**
 * Parses a comma-separated domain list, e.g. "vilore.com, bloomteq.com".
 * An empty list means "anyone may register" (local development).
 */
export function parseAllowedDomains(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
}

/** True when the email's domain is on the list, or the list is empty. */
export function isEmailAllowed(email: string, allowedDomains: readonly string[]): boolean {
  if (allowedDomains.length === 0) return true;
  const at = email.lastIndexOf('@');
  if (at < 1) return false;
  const domain = email
    .slice(at + 1)
    .trim()
    .toLowerCase();
  return allowedDomains.includes(domain);
}

const DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/**
 * One domain as an admin types it ("@Vilore.com", " vilore.com ", "ana@vilore.com"), cleaned
 * to "vilore.com"; null when it is not a domain.
 */
export function cleanDomain(value: string): string | null {
  const d = value.trim().toLowerCase().replace(/^.*@/, '').replace(/\.$/, '');
  return DOMAIN.test(d) ? d : null;
}
