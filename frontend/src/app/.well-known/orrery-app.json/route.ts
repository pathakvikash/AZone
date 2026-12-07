import { defineManifest } from '@/orrery/manifest';
import { manifest } from '@/orrery/azone';

export const dynamic = 'force-dynamic';
export const GET = () => Response.json(defineManifest(manifest()));
