/*
 * Brandfolder (read only): the product assets, with their Brand and SKU fields, for the SKU
 * picker. HARD RULE: Creative Hub never writes to Brandfolder. There is one live Brandfolder and
 * no sandbox, so this module only ever sends GET requests.
 */

const BF_API = 'https://brandfolder.com/api/v4';
/** The Vilore Foods Brandfolder (same default as the catalog app). */
const BRANDFOLDER_ID_DEFAULT = 'cmqvggj47qcpfmjkf9znrp5';
const PAGE_SIZE = 300;
const MAX_PAGES = 100;

export interface BrandfolderSkuAsset {
  id: string;
  name: string;
  brand: string | null;
  sku: string | null;
  thumbnailUrl: string | null;
}

interface JsonApiResource {
  id: string;
  type: string;
  attributes?: Record<string, unknown>;
  relationships?: Record<string, { data?: unknown }>;
}

export function brandfolderConfigured(): boolean {
  return !!process.env.BRANDFOLDER_API_TOKEN;
}

async function bfGet(path: string): Promise<unknown> {
  const token = process.env.BRANDFOLDER_API_TOKEN;
  if (!token) throw new Error('Brandfolder: BRANDFOLDER_API_TOKEN is not set');
  const res = await fetch(`${BF_API}${path}`, {
    method: 'GET',
    headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Brandfolder ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Every asset with its Brand and SKU field values (about 6 000 assets, 21 pages). */
export async function listBrandfolderSkuAssets(): Promise<BrandfolderSkuAsset[]> {
  const id = process.env.BRANDFOLDER_ID || BRANDFOLDER_ID_DEFAULT;
  const skuField = process.env.BRANDFOLDER_SKU_FIELD || 'SKU';
  const out: BrandfolderSkuAsset[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const payload = (await bfGet(
      `/brandfolders/${id}/assets?per=${PAGE_SIZE}&page=${page}` +
        `&include=custom_fields&fields=thumbnail_url`,
    )) as {
      data?: JsonApiResource[];
      included?: JsonApiResource[];
      meta?: { next_page?: number | null };
    };
    const values = new Map<string, { key: string; value: string }>();
    for (const r of payload.included ?? []) {
      const key = r.attributes?.key;
      const value = r.attributes?.value;
      if (r.type === 'custom_field_values' && typeof key === 'string' && typeof value === 'string')
        values.set(r.id, { key, value });
    }
    const data = payload.data ?? [];
    for (const asset of data) {
      const rel = asset.relationships?.custom_field_values?.data;
      const fields: Record<string, string> = {};
      for (const ref of (Array.isArray(rel) ? rel : rel ? [rel] : []) as { id?: string }[]) {
        const v = ref.id ? values.get(ref.id) : undefined;
        if (v && v.value.trim() && !fields[v.key]) fields[v.key] = v.value.trim();
      }
      out.push({
        id: asset.id,
        name: str(asset.attributes?.name) ?? asset.id,
        brand: fields.Brand ?? null,
        sku: fields[skuField] ?? null,
        thumbnailUrl: str(asset.attributes?.thumbnail_url),
      });
    }
    if (!payload.meta?.next_page || !data.length) break;
  }
  return out;
}
