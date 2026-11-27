// Aurora Runway — Dawn Circuit: hand-in program for make.fun.
//
// Copies the playable game (game/) and its screenshots (screenshots/) from
// this repository into the output directory, then writes the entry dossier
// with the kit's own builder so the bytes match what the scorer rebuilds.
// The output directory is /output under the grader; locally the
// MAKEFUN_OUTPUT_DIR environment variable stands in for it.
//
// Node 22, standard library only. The run is deterministic: files are
// visited in sorted order and copied byte for byte, so two runs of this
// program over the same repository write identical output.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const REQUIRED_PATHS = [
  'game/index.html',
  'screenshots',
  'vendor/makefun-game.ts',
];

function fail(message: string): never {
  console.error(`aurora-runway: ${message}`);
  process.exit(1);
}

function countFiles(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += entry.isDirectory() ? countFiles(join(dir, entry.name)) : 1;
  }
  return total;
}

function handIn(): void {
  for (const rel of REQUIRED_PATHS) {
    if (!existsSync(join(repoRoot, rel))) fail(`missing required path: ${rel}`);
  }
  mkdirSync(outputDir, { recursive: true });

  // Sorted, byte-for-byte copies: the dossier is built from these bytes.
  for (const name of ['game', 'screenshots']) {
    cpSync(join(repoRoot, name), join(outputDir, name), { recursive: true });
  }

  const dossier = buildDossier(outputDir, {
    text_max_bytes: 163_840,
    screenshots: { max: 4, max_bytes: 262_144 },
    game_max_files: 993,
    game_max_bytes: 50_331_648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outputDir, 'dossier.json'), dossier);

  const gameFiles = countFiles(join(outputDir, 'game'));
  const shots = readdirSync(join(outputDir, 'screenshots')).length;
  console.log(
    `aurora-runway: handed in ${gameFiles} game files and ${shots} screenshots; ` +
    `dossier.json is ${dossier.byteLength} bytes.`,
  );
}

handIn();
