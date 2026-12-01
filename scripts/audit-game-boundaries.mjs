#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

const GAME_ROOTS = [
  'apps/mcp/src',
  'apps/api/src/modules/characters',
  'apps/api/src/modules/devkit-agent',
  'apps/web/src/app/features/character-studio',
  'apps/web/src/app/features/devkit-agent',
  'scripts/blender',
  'scripts/game-assets-gate.mjs',
  'packages/shared/src/domain/character-bazaar.ts',
  'packages/shared/src/domain/character-domain.ts',
  'packages/shared/src/domain/character-presets.ts',
  'packages/shared/src/domain/character-progression.ts',
  'packages/shared/src/domain/character-rules.ts',
  'packages/shared/src/domain/character-skill-catalog.ts',
  'packages/shared/src/schemas/character.schemas.ts',
  'packages/shared/src/schemas/devkit-agent.schemas.ts',
];

const FORBIDDEN_POKEDEX_COUPLING_RE =
  /(?:from\s+['"][^'"]*(?:pokedex|pokemon|pokeapi)[^'"]*['"]|\bpokedex\b|\bpokeapi\b|\bpokemon\b)/i;
const LEGACY_BRAND_RE = /(?:\bpokeverse\b|--pv-|POKEVERSE_|Trainer\b)/g;

function collectTargetFiles(relPath, out = []) {
  const abs = path.join(REPO_ROOT, relPath);
  if (!fs.existsSync(abs)) {
    return out;
  }
  const stat = fs.statSync(abs);
  if (stat.isFile()) {
    out.push({ relPath, abs });
    return out;
  }
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    const childRel = `${relPath}/${entry.name}`.replaceAll('\\', '/');
    if (entry.isDirectory()) {
      collectTargetFiles(childRel, out);
    } else if (/\.(?:ts|html|scss|py|mjs|json)$/.test(entry.name)) {
      out.push({ relPath: childRel, abs: path.join(abs, entry.name) });
    }
  }
  return out;
}

export function auditGameBoundaries() {
  const files = GAME_ROOTS.flatMap((root) => collectTargetFiles(root));
  const couplingViolations = [];
  const legacyBrandRefs = [];

  for (const file of files) {
    const content = fs.readFileSync(file.abs, 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (FORBIDDEN_POKEDEX_COUPLING_RE.test(line)) {
        couplingViolations.push(`${file.relPath}:${idx + 1}: ${line.trim()}`);
      }
      const matches = line.match(LEGACY_BRAND_RE);
      if (matches) {
        legacyBrandRefs.push({
          file: file.relPath,
          line: idx + 1,
          count: matches.length,
        });
      }
    });
  }

  return {
    filesScanned: files.length,
    couplingViolations,
    legacyBrandFilesCount: new Set(legacyBrandRefs.map((item) => item.file)).size,
    legacyBrandOccurrences: legacyBrandRefs.reduce((sum, item) => sum + item.count, 0),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = auditGameBoundaries();
  console.log(
    `[audit:boundaries] Escaneados ${report.filesScanned} arquivos do Jogo.`,
  );
  console.log(
    `[audit:boundaries] Acoplamentos diretos com Pokédex/PokéAPI: ${report.couplingViolations.length}`,
  );
  for (const violation of report.couplingViolations) {
    console.log(`  - ${violation}`);
  }
  console.log(
    `[audit:boundaries] Referências de marca a renomear na extração do repo do Jogo: ${report.legacyBrandOccurrences} ocorrências em ${report.legacyBrandFilesCount} arquivos.`,
  );
}
