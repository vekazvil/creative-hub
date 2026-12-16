import { NextResponse } from 'next/server';

/**
 * The sky in Mexico City for the next 24 hours, for the weather card on the sign-in screens.
 * Open-Meteo needs no key and gets nothing about the visitor: only the city's coordinates.
 * The answer is cached for half an hour; on any failure the card leaves the sky out.
 */
const FORECAST =
  'https://api.open-meteo.com/v1/forecast?latitude=19.4326&longitude=-99.1332' +
  '&hourly=weather_code&forecast_hours=24&timezone=America%2FMexico_City';

/** WMO weather code → the word on the card. */
function sky(code: number): string | null {
  if (code <= 1) return 'sunny';
  if (code === 2) return 'partly cloudy';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'foggy';
  if (code >= 51 && code <= 57) return 'drizzly';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rainy';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snowy';
  if (code >= 95) return 'stormy';
  return null;
}

export async function GET() {
  try {
    const res = await fetch(FORECAST, {
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const data = (await res.json()) as { hourly?: { weather_code?: (number | null)[] } };

    // The sky most of the next 24 hours, not the worst hour of it.
    const counts = new Map<string, number>();
    for (const code of data.hourly?.weather_code ?? []) {
      const word = code == null ? null : sky(code);
      if (word) counts.set(word, (counts.get(word) ?? 0) + 1);
    }
    const [word] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [null];
    return NextResponse.json(
      { sky: word },
      { headers: { 'Cache-Control': 'public, max-age=900' } },
    );
  } catch {
    return NextResponse.json({ sky: null });
  }
}
