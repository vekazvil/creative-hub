import {
  brandCodes,
  findBrand,
  MULTI_BRAND_CODE,
  normalizeBrandText,
  type Brand,
} from './forms/brands';

/**
 * Products from Brandfolder (read only): every asset there carries a Brand and a SKU field.
 * One row per brand and SKU, named from the asset file names, so the request form can offer
 * "pick brands, then their SKUs".
 */
export interface SkuAsset {
  name: string;
  brand: string | null;
  sku: string | null;
  thumbnailUrl?: string | null;
}

export interface SkuProduct {
  brand: string;
  sku: string;
  name: string;
  thumbnailUrl: string | null;
}

/** Camera angle and background parts at the end of a file name, e.g. "FRONT_WHT". */
const VIEW =
  /^(front|back|side|group|case|tray|angle|lateral|top|bottom|packaging|label|wht|blk|trn|esp|eng|nfp|upc|hero|render)\b/i;
/** Pack and size, e.g. "12-26oz", "8-100pk", "60-3pc", "4-12pk-1.66oz". */
const PACK = /^\d+-[\d.]+(oz|ml|l|g|kg|lb|pk|pc|ct)(-[\d.]+(oz|ml|l|g|kg|lb|pk|pc|ct))?$/i;
const EXT = /\.[a-z0-9]{2,5}$/i;

const titleCase = (word: string) =>
  /\d/.test(word) ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/**
 * "LC_210_SLICED_JALAPENO_6-92oz_FRONT_WHT.jpg" → "Sliced Jalapeno 6-92oz". Null when the name
 * does not follow the brand_SKU_PRODUCT_PACK_VIEW pattern.
 */
export function productNameFromAsset(assetName: string, sku: string): string | null {
  const parts = assetName.trim().replace(EXT, '').split('_').filter(Boolean);
  // The SKU in the name; else the number right after the brand prefix (a mistyped SKU field).
  let at = parts.indexOf(sku);
  if (at < 0) at = /^\d{3,}$/.test(parts[1] ?? '') ? 1 : -1;
  if (at < 0) return null;
  const words: string[] = [];
  for (const part of parts.slice(at + 1)) {
    if (/^\d{3,}$/.test(part)) continue; // a second SKU in the name
    if (PACK.test(part)) {
      words.push(part);
      break;
    }
    if (VIEW.test(part)) break;
    words.push(...part.split('-').filter(Boolean).map(titleCase));
  }
  const name = words.join(' ').trim();
  return name && !PACK.test(name) ? name : null;
}

/** "54539, 54555" → both SKUs. */
export function splitSkus(value: string): string[] {
  return value
    .split(/[,;/\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** One product per brand and SKU; the most common parsed name wins. */
export function buildSkuCatalog(assets: readonly SkuAsset[]): SkuProduct[] {
  const groups = new Map<
    string,
    { brand: string; sku: string; names: Map<string, number>; raw: string; thumb: string | null }
  >();
  for (const a of assets) {
    const brand = a.brand?.trim();
    if (!brand || !a.sku) continue;
    for (const sku of splitSkus(a.sku)) {
      const key = `${brand}\u0000${sku}`;
      let g = groups.get(key);
      if (!g) {
        g = { brand, sku, names: new Map(), raw: a.name.replace(EXT, '').trim(), thumb: null };
        groups.set(key, g);
      }
      const name = productNameFromAsset(a.name, sku);
      if (name) g.names.set(name, (g.names.get(name) ?? 0) + 1);
      if (!g.thumb && a.thumbnailUrl) g.thumb = a.thumbnailUrl;
    }
  }
  return [...groups.values()]
    .map((g) => ({
      brand: g.brand,
      sku: g.sku,
      name: [...g.names].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0]?.[0] ?? g.raw,
      thumbnailUrl: g.thumb,
    }))
    .sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name));
}

/** Brandfolder brands, with how many products each has, most first. */
export function skuBrands(products: readonly SkuProduct[]): { brand: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of products) counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1);
  return [...counts]
    .map(([brand, count]) => ({ brand, count }))
    .sort((a, b) => b.count - a.count || a.brand.localeCompare(b.brand));
}

/**
 * Brandfolder brands that belong to the request's brands: "La Costeña" → "La Costena" and
 * "La Costena Canada".
 */
export function matchSkuBrands(
  requestBrandNames: readonly string[],
  skuBrandNames: readonly string[],
): string[] {
  const wanted = requestBrandNames.map(normalizeBrandText).filter(Boolean);
  return skuBrandNames.filter((b) => {
    const n = normalizeBrandText(b);
    return wanted.some((w) => n === w || n.startsWith(`${w} `) || w.startsWith(`${n} `));
  });
}

/** Search by SKU number or name within the picked brands (all brands when none). */
export function searchSkus(
  products: readonly SkuProduct[],
  query: string,
  brands: readonly string[] = [],
  limit = 50,
): SkuProduct[] {
  const inBrands = brands.length ? products.filter((p) => brands.includes(p.brand)) : products;
  const words = normalizeBrandText(query).split(' ').filter(Boolean);
  if (!words.length) return inBrands.slice(0, limit);
  const scored: { p: SkuProduct; score: number }[] = [];
  for (const p of inBrands) {
    const hay = normalizeBrandText(`${p.sku} ${p.name}`);
    if (!words.every((w) => hay.includes(w))) continue;
    const q = words.join(' ');
    const score = p.sku === q ? 0 : p.sku.startsWith(q) ? 1 : 2;
    scored.push({ p, score });
  }
  return scored
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((s) => s.p);
}

/** How a picked product is written in the brief: "210 · Sliced Jalapeno 6-92oz (La Costena)". */
export function skuLine(p: Pick<SkuProduct, 'sku' | 'name' | 'brand'>): string {
  return `${p.sku} · ${p.name} (${p.brand})`;
}

/** The lines of a products answer; picked products and free text alike. */
export function productLines(value: string | string[] | undefined): string[] {
  return [value ?? []]
    .flat()
    .flatMap((v) => v.split('\n'))
    .map((l) => l.trim())
    .filter(Boolean);
}

/** The picked product a line stands for, if it is one. */
export function findSkuLine(products: readonly SkuProduct[], line: string): SkuProduct | undefined {
  const m = /^(\S+) · .*\(([^()]+)\)$/.exec(line);
  if (!m) return undefined;
  return products.find((p) => p.sku === m[1] && p.brand === m[2]);
}

/**
 * The products a request may name: those of its brand and co-brands, as the picker lists them.
 * Every product while no brand is picked, or with Multi-Brand.
 */
export function skusOfRequest(
  products: readonly SkuProduct[],
  brands: readonly Brand[],
  brandValue: string | readonly string[] | undefined,
  coBrands?: string | readonly string[],
): readonly SkuProduct[] {
  const codes = brandCodes(brandValue);
  if (!codes.length || codes.includes(MULTI_BRAND_CODE)) return products;
  const own = codes.flatMap((c) => {
    const b = findBrand(brands, c);
    return b ? [b.name, ...b.aliases] : [];
  });
  const co = [coBrands ?? []].flat().flatMap((v) => v.split(/[,;\n]/));
  const names = matchSkuBrands(
    [...own, ...co].map((n) => n.trim()).filter(Boolean),
    skuBrands(products).map((b) => b.brand),
  );
  return products.filter((p) => names.includes(p.brand));
}

/**
 * The one product these words stand for: a picked line, its SKU, its name, or the only product
 * the words find. Undefined when nothing or more than one fits, so nothing is guessed.
 */
export function matchSku(products: readonly SkuProduct[], said: string): SkuProduct | undefined {
  const line = findSkuLine(products, said.trim());
  if (line) return line;
  const q = normalizeBrandText(said);
  if (!q) return undefined;
  const exact =
    products.find((p) => normalizeBrandText(p.sku) === q) ??
    products.find((p) => normalizeBrandText(p.name) === q) ??
    products.find((p) => normalizeBrandText(`${p.sku} ${p.name}`) === q);
  if (exact) return exact;
  if (q.length < 3) return undefined;
  const hits = searchSkus(products, said, [], 2);
  return hits.length === 1 ? hits[0] : undefined;
}

/**
 * A products answer from the chat or the notes, as the lines the picker stores: each product
 * found in the list becomes its picked line; what is not found stays as the words given.
 * "chipotle 6 10", also when it arrives as three values, is the product "Chipotle 6 10".
 */
export function resolveProductAnswer(
  products: readonly SkuProduct[],
  values: readonly string[],
): string[] {
  const said = values.map((v) => v.trim()).filter(Boolean);
  if (!products.length) return said;
  const one = (text: string) => {
    const p = matchSku(products, text);
    return p ? skuLine(p) : undefined;
  };
  // A value is one product; only when it is none, a list of them.
  const each = said.flatMap((v) => {
    const whole = one(v);
    if (whole) return [{ line: whole, found: true }];
    const parts = v
      .split(/[,;\n]/)
      .map((x) => x.trim())
      .filter(Boolean);
    return parts.map((x) => ({ line: one(x) ?? x, found: !!one(x) }));
  });
  // One name cut into words: together they are the product.
  if (each.length > 1 && each.some((e) => !e.found)) {
    const together = one(each.map((e) => e.line).join(' ')) ?? one(said.join(' '));
    if (together) return [together];
  }
  return [...new Set(each.map((e) => e.line))];
}
