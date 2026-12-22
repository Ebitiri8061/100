import { Poem } from '../types';
import { POEMS_PART_1 } from './poemsPart1';
import { POEMS_PART_2 } from './poemsPart2';

export const POEMS: Poem[] = [...POEMS_PART_1, ...POEMS_PART_2];

export const POEM_MAP: ReadonlyMap<number, Poem> = new Map(
  POEMS.map((poem) => [poem.id, poem]),
);

export function getPoemById(id: number): Poem | undefined {
  return POEM_MAP.get(id);
}

export function getPoemsByKimarijiLength(length: 1 | 2 | 3 | 4 | 5 | 6): Poem[] {
  return POEMS.filter((poem) => poem.kimarijiLength === length);
}

/** Standard kyogi karuta normalization for phonetic kimariji matching */
export function normalizeForKimarijiMatch(input: string): string {
  return input
    .replace(/\s+/g, '')
    .replace(/を/g, 'お')
    .replace(/ゐ/g, 'い')
    .replace(/ゑ/g, 'え')
    .replace(/ぢ/g, 'じ')
    .replace(/づ/g, 'ず')
    .replace(/は/g, (ch, idx: number) => (idx === 0 ? ch : 'は'))
    .replace(/ほ/g, (ch, idx: number) => (idx === 0 ? ch : 'ほ'));
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
