import fs from 'node:fs';
import path from 'node:path';

export function verifyVercelConfig(vercelJsonPath = path.join(process.cwd(), 'vercel.json')) {
  if (!fs.existsSync(vercelJsonPath)) {
    return { ok: false, errors: ['vercel.json not found'] };
  }
  const config = JSON.parse(fs.readFileSync(vercelJsonPath, 'utf8'));
  const errors = [];

  if (config.buildCommand !== 'npm run build') {
    errors.push(`Expected buildCommand "npm run build", got "${config.buildCommand}"`);
  }
  if (config.outputDirectory !== 'dist') {
    errors.push(`Expected outputDirectory "dist", got "${config.outputDirectory}"`);
  }
  const rewrites = Array.isArray(config.rewrites) ? config.rewrites : [];
  const preservesApi = rewrites.some(
    (r) => typeof r.source === 'string' && r.source.includes('(?!api/)') && r.destination === '/index.html'
  );
  if (!preservesApi) {
    errors.push('vercel.json rewrites must exclude /api/ from SPA /index.html fallback');
  }

  return { ok: errors.length === 0, errors, config };
}
