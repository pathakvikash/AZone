// AZone's Orrery tools: read-only search over public product data. Every input is validated and capped.
import { table, toolResult } from './results';
import type { ToolDef } from './mcp';

export const LIMIT_DEFAULT = 10;
export const LIMIT_MAX = 25;
const TEXT_MAX = 100;

type Product = Record<string, unknown>;
type Load = () => Promise<Product[]>;
type LoadOne = (id: string) => Promise<Product | null>;

const BASE = () => process.env.PUBLIC_BASE_URL || 'https://a-zone.vercel.app';

export const manifest = () => ({
  manifestVersion: 1 as const,
  id: 'azone',
  name: 'AZone',
  icon: `${BASE()}/favicon.ico`,
  baseUrl: BASE(),
  description:
    'AZone storefront: search the product catalogue and read product details (name, category, price, description). Read-only, public data.',
  goodFor: 'Find products by keyword, category or price.',
  mcp: { url: `${BASE()}/mcp` },
  auth: 'orrery-jwks' as const,
  capabilities: ['table' as const],
  deepLinks: { home: '/', product: '/products/{id}' },
  permission: 'read' as const,
});

function text(v: unknown, name: string): string {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v !== 'string' || v.length > TEXT_MAX) throw new Error(`${name}: text of at most ${TEXT_MAX} characters`);
  return v.trim().toLowerCase();
}

function num(v: unknown, name: string): number | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1e9) throw new Error(`${name}: a number between 0 and 1000000000`);
  return v;
}

// Prices are strings in the data ("999"); anything unparsable counts as 0.
const priceOf = (p: Product) => Number.parseFloat(String(p.price)) || 0;

export function searchProducts(all: Product[], args: Record<string, unknown>): Product[] {
  const query = text(args.query, 'query');
  const category = text(args.category, 'category');
  const min = num(args.min_price, 'min_price');
  const max = num(args.max_price, 'max_price');
  let limit = LIMIT_DEFAULT;
  if (args.limit !== undefined) {
    if (!Number.isInteger(args.limit) || (args.limit as number) < 1 || (args.limit as number) > LIMIT_MAX)
      throw new Error(`limit: an integer between 1 and ${LIMIT_MAX}`);
    limit = args.limit as number;
  }
  const words = query.split(/\s+/).filter(Boolean);
  return all
    .filter((p) => {
      const hay = `${p.name} ${p.description} ${p.category} ${p.brand ?? ''}`.toLowerCase();
      return (
        words.every((w) => hay.includes(w)) &&
        (!category || String(p.category).toLowerCase().includes(category)) &&
        (min === undefined || priceOf(p) >= min) &&
        (max === undefined || priceOf(p) <= max)
      );
    })
    .slice(0, limit);
}

const PUBLIC_FIELDS = ['id', 'name', 'brand', 'category', 'price', 'rating', 'description', 'image_url'];

export function azoneTools(load: Load, loadOne: LoadOne): ToolDef[] {
  return [
    {
      name: 'search_products',
      description: 'Search AZone products by keyword, category and price range. Returns up to `limit` matches (default 10, max 25).',
      readOnly: true,
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', maxLength: TEXT_MAX, description: 'Words that must all appear in name, description, category or brand' },
          category: { type: 'string', maxLength: TEXT_MAX },
          min_price: { type: 'number', minimum: 0 },
          max_price: { type: 'number', minimum: 0 },
          limit: { type: 'integer', minimum: 1, maximum: LIMIT_MAX },
        },
        additionalProperties: false,
      },
      handler: async (args) => {
        const rows = searchProducts(await load(), args);
        return toolResult(
          table(['id', 'name', 'category', 'price'], rows.map((p) => [p.id, p.name, p.category, p.price]), 'AZone products'),
          `${rows.length} product(s) found`,
        );
      },
    },
    {
      name: 'get_product',
      description: 'Get one AZone product by its numeric id (from search_products).',
      readOnly: true,
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'integer', minimum: 1 } },
        required: ['id'],
        additionalProperties: false,
      },
      handler: async (args) => {
        const id = args.id;
        if (!Number.isInteger(id) || (id as number) < 1 || (id as number) > 1e9) throw new Error('id: a positive integer');
        const p = await loadOne(String(id));
        if (!p) throw new Error(`Product ${id} not found`);
        const rows = PUBLIC_FIELDS.filter((k) => p[k] !== undefined && p[k] !== null).map((k) => [k, p[k]]);
        return toolResult(table(['field', 'value'], rows, String(p.name)), `${p.name}: ${BASE()}/products/${id}`);
      },
    },
  ];
}
