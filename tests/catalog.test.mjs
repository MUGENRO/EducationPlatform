import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { directions, englishGoals, languageGoals } from '../lib/registration.ts';

const folder = new URL('../supabase/migrations/', import.meta.url);
const latest = readdirSync(folder).sort().map(name => readFileSync(new URL(name, folder), 'utf8'))
  .filter(sql => /CREATE (OR REPLACE )?FUNCTION registration_private\.submit_registration/.test(sql)).at(-1);

test('website and latest database function list the same courses', () => {
  const rows = [...latest.matchAll(/\('([^']+)','([^']+)','([^']+)',ARRAY\[([^\]]+)\]\)/g)]
    .map(([, id, label, kind, list]) => ({ id, label, audiences: list.replaceAll("'", '').split(','), kind }));
  assert.deepEqual(rows, directions);
});
test('website and latest database function accept the same goals', () => {
  const goals = [...latest.matchAll(/goal_value = ANY\(ARRAY\[([^\]]+)\]\)/g)].map(([, list]) => list.replaceAll("'", '').split(','));
  assert.deepEqual(goals, [englishGoals, languageGoals].map(list => list.map(item => item.id)));
});
