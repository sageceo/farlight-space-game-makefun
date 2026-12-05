// FARLIGHT hand-in: copy game/ and screenshots/ into the output directory
// and write the dossier the judge reads, built with the kit's own library.
// Run:  MAKEFUN_OUTPUT_DIR=out node main.ts
// The grader runs it with /output as the target instead.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

mkdirSync(outDir, { recursive: true });
cpSync(resolve(repoRoot, 'game'), resolve(outDir, 'game'), { recursive: true });
cpSync(resolve(repoRoot, 'screenshots'), resolve(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, caps);
writeFileSync(resolve(outDir, 'dossier.json'), dossier);

console.log(`FARLIGHT handed in to ${outDir}`);
console.log(`dossier.json: ${dossier.length} bytes`);
