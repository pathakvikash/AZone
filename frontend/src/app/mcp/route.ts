import { createMcpHandler } from '@/orrery/mcp';
import { verifyOrreryToken } from '@/orrery/token';
import { azoneTools } from '@/orrery/azone';
import { getProductById, getProducts } from '@/utils/getProducts';

export const dynamic = 'force-dynamic';

// Orrery signs the user in with ES256; verified against Orrery's JWKS, so no secret is stored here.
export const POST = createMcpHandler({
  name: 'azone',
  version: '1.0.0',
  tools: azoneTools(getProducts, getProductById),
  authenticate: (req) =>
    verifyOrreryToken(req.headers.get('authorization'), { jwks: true, appId: 'azone', orreryUrl: process.env.ORRERY_URL }),
});
