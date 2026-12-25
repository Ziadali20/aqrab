import { expect, test } from 'vitest';
import ar from './ar.json';
import en from './en.json';

// Every string must exist in both languages (CLAUDE.md: both languages always).
function keys(o: object, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keys(v as object, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

function vars(s: string): string[] {
  return [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!).sort();
}

test('ar.json and en.json have the same keys', () => {
  expect(keys(ar).sort()).toEqual(keys(en).sort());
});

test('each string uses the same {{variables}} in both languages', () => {
  const get = (o: object, path: string) => path.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown>)[k], o) as string;
  for (const k of keys(en)) expect(vars(get(ar, k)), k).toEqual(vars(get(en, k)));
});

test('no empty strings', () => {
  const get = (o: object, path: string) => path.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown>)[k], o) as string;
  for (const k of keys(en)) {
    expect(get(en, k).trim(), `en ${k}`).not.toBe('');
    expect(get(ar, k).trim(), `ar ${k}`).not.toBe('');
  }
});
