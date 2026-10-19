import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRegistration, getSteps, normalizePhone } from '../lib/registration.ts';

const adult = { audience: 'adult', direction: 'ielts', level: 'Beginner', time: 'evening', name: '  Тестовый Ученик  ', phone: '+998 (90) 123-45-67' };
const id = '52fb2385-d566-4b1c-9a34-ed835273906f';

test('IELTS retains direction and normalized contact details', () => {
  const row = buildRegistration(adult, id);
  assert.equal(row.direction, 'ielts');
  assert.equal(row.course, 'IELTS');
  assert.equal(row.phone, '+998901234567');
  assert.equal(row.name, 'Тестовый Ученик');
  assert.equal(row.preferred_time, 'evening');
  assert.equal(row.request_id, id);
});
test('child chess keeps age, parent and time without a language goal', () => {
  const row = buildRegistration({ audience: 'child', direction: 'chess', age: '7-9', time: 'morning', name: 'Тест Ребёнок', parent: 'Тест Родитель', phone: '901234567' }, id);
  assert.equal(row.course, 'Шахматы');
  assert.equal(row.child_age_group, '7-9');
  assert.equal(row.parent_name, 'Тест Родитель');
  assert.equal(row.goal, null);
  assert.equal(row.level, null);
});
test('other language preserves language separately from learning goal', () => {
  const row = buildRegistration({ ...adult, direction: 'korean', goal: 'from-zero', level: undefined }, id);
  assert.equal(row.course, 'Корейский язык');
  assert.equal(row.goal, 'from-zero');
  assert.equal(row.level, null);
});
test('child English always asks for age and parent', () => {
  assert.deepEqual(getSteps({ audience: 'child', direction: 'english', goal: 'general' }), ['audience','direction','goal','level','age','time','name','parent','phone']);
});
test('direction-specific English paths do not ask a contradictory goal', () => {
  for (const direction of ['ielts','cefr','business']) assert.equal(getSteps({ audience: 'adult', direction }).includes('goal'), false);
});
test('invalid, missing or cross-audience choices cannot be submitted', () => {
  for (const draft of [{ ...adult, phone: 'abc' }, { ...adult, name: ' ' }, { ...adult, time: '' }, { ...adult, direction: 'chess' }, { ...adult, name: 'x'.repeat(101) }, { ...adult, audience: 'unknown' }, { ...adult, direction: 'korean', goal: 'fake' }]) {
    assert.throws(() => buildRegistration(draft, id));
  }
  assert.throws(() => buildRegistration({ audience: 'child', direction: 'chess', time: 'morning', name: 'Тест', phone: '901234567' }, id));
});
test('normalization accepts Uzbek and international numbers, rejects letters', () => {
  assert.equal(normalizePhone('90 123 45 67'), '+998901234567');
  assert.equal(normalizePhone('+44 20 7946 0958'), '+442079460958');
  assert.throws(() => normalizePhone('call 901234567'));
  assert.throws(() => normalizePhone('+123'));
});
test('stale answers from a previous branch are not saved', () => {
  const row = buildRegistration({ ...adult, goal: 'general', parent: 'Старое', age: '7-9' }, id);
  assert.equal(row.goal, null);
  assert.equal(row.parent_name, null);
  assert.equal(row.child_age_group, null);
});
