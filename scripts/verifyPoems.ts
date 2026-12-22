import { POEMS } from '../src/data/poems.ts';

function normalizePhonetic(s: string): string {
  return s
    .replace(/\s+/g, '')
    .replace(/を/g, 'お')
    .replace(/ゐ/g, 'い')
    .replace(/ゑ/g, 'え')
    .replace(/ぢ/g, 'じ')
    .replace(/づ/g, 'ず');
}

function main() {
  const errors: string[] = [];

  if (POEMS.length !== 100) {
    errors.push(`Expected 100 poems, found ${POEMS.length}`);
  }

  // Verify IDs 1..100
  for (let i = 0; i < POEMS.length; i += 1) {
    const p = POEMS[i];
    if (p.id !== i + 1) {
      errors.push(`Poem at index ${i} has id ${p.id} (expected ${i + 1})`);
    }
    const required: (keyof typeof p)[] = [
      'author',
      'authorKana',
      'kamiNoKu',
      'kamiNoKuKana',
      'kamiNoKuMatch',
      'shimoNoKu',
      'shimoNoKuKana',
      'kimariji',
      'translation',
      'commentary',
      'readingText',
    ];
    for (const key of required) {
      if (!String(p[key] ?? '').trim()) {
        errors.push(`Poem #${p.id} missing field: ${key}`);
      }
    }
    if (p.kimariji.length !== p.kimarijiLength) {
      errors.push(
        `Poem #${p.id} kimariji "${p.kimariji}" length ${p.kimariji.length} != kimarijiLength ${p.kimarijiLength}`,
      );
    }
  }

  // Verify mathematical shortest unique prefix for kimariji on kamiNoKuMatch
  const matchStrings = POEMS.map((p) => {
    // Also normalize old orthography used in poem match strings for comparison
    return normalizePhonetic(p.kamiNoKuMatch)
      .replace(/^あふ/, 'おう')
      .replace(/^おほ/, 'おお')
      .replace(/^ゆふ/, 'ゆう');
  });

  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

  for (let i = 0; i < POEMS.length; i += 1) {
    const p = POEMS[i];
    const target = matchStrings[i];
    distribution[p.kimarijiLength] = (distribution[p.kimarijiLength] || 0) + 1;

    let minUnique = 1;
    while (minUnique <= 8) {
      const prefix = target.slice(0, minUnique);
      const collisions = matchStrings.filter((s, idx) => idx !== i && s.startsWith(prefix));
      if (collisions.length === 0) break;
      minUnique += 1;
    }

    if (minUnique !== p.kimarijiLength) {
      const collidingIds = POEMS.filter(
        (other, idx) => idx !== i && matchStrings[idx].startsWith(target.slice(0, p.kimarijiLength)),
      ).map((o) => `${o.id}:${o.kimariji}`);
      errors.push(
        `Poem #${p.id} (${p.kimariji}): declared len ${p.kimarijiLength}, computed unique len ${minUnique} (match="${target.slice(0, 8)}" collisions=[${collidingIds.join(', ')}])`,
      );
    }
  }

  console.log('Kimariji distribution:', distribution);
  if (errors.length > 0) {
    console.error('Verification FAILED:');
    for (const err of errors) console.error(' -', err);
    process.exit(1);
  }
  console.log('ALL 100 POEMS VERIFIED SUCCESSFULLY!');
}

main();
