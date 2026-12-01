export const TOTAL_POKEDEX_SLOTS = 10;
export const MAX_CATALOG_RESULTS = 120;
export const MAX_TEAM_SIZE = 6;
export const MAX_EV_PER_STAT = 252;
export const MAX_EV_TOTAL = 510;

export const HEALTH_PROBE_TIMEOUT_MS = 1500;
export const POSTGRES_PROBE_TIMEOUT_MS = 4000;

export const POKEMON_TYPES = [
  'normal',
  'fire',
  'water',
  'electric',
  'grass',
  'ice',
  'fighting',
  'poison',
  'ground',
  'flying',
  'psychic',
  'bug',
  'rock',
  'ghost',
  'dragon',
  'dark',
  'steel',
  'fairy',
] as const;

export type PokemonTypeName = (typeof POKEMON_TYPES)[number];

export interface PlatformModuleMeta {
  readonly id: 'pokedex';
  readonly label: string;
  readonly route: string;
  readonly shortcut: '1';
  readonly requiresTrainer: boolean;
  readonly summary: string;
}

export const PLATFORM_MODULES: readonly PlatformModuleMeta[] = [
  {
    id: 'pokedex',
    label: 'Pokédex 3D',
    route: '/pokedex',
    shortcut: '1',
    requiresTrainer: false,
    summary:
      'Computador de campo com busca inteligente, Holocron 3D, Comparador 1v1, Calculadora, Enciclopédia, Atlas das Regiões e 10 Slots na Nuvem.',
  },
] as const;
