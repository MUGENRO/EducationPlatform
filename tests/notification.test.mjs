import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRegistration, notificationText } from '../lib/registration.ts';
import { sendTelegram } from '../lib/telegram.ts';

const id = '52fb2385-d566-4b1c-9a34-ed835273906f';
const child = { audience: 'child', direction: 'robotics', age: '7-9', time: 'morning', name: 'Тест Ребёнок', parent: 'Тест Родитель', phone: '901234567' };

function setup(t, reply) {
  const saved = { token: process.env.TELEGRAM_BOT_TOKEN, chat: process.env.TELEGRAM_CHAT_ID };
  process.env.TELEGRAM_BOT_TOKEN = 'test-token'; process.env.TELEGRAM_CHAT_ID = '42';
  t.after(() => {
    for (const [key, value] of [['TELEGRAM_BOT_TOKEN', saved.token], ['TELEGRAM_CHAT_ID', saved.chat]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  return { fetch: t.mock.method(globalThis, 'fetch', reply), error: t.mock.method(console, 'error', () => {}), warn: t.mock.method(console, 'warn', () => {}) };
}

test('notification has the contacts and the request details', () => {
  const text = notificationText(buildRegistration(child, id));
  for (const part of ['Ученик: Тест Ребёнок', 'Родитель: Тест Родитель', 'Телефон: +998901234567', 'Робототехника', 'Для ребёнка, 7–9 лет', 'Утром', '52fb2385']) assert.ok(text.includes(part), part);
  assert.ok(!/undefined|null/.test(text));
});
test('adult notification has no parent or age', () => {
  const text = notificationText(buildRegistration({ audience: 'adult', direction: 'conversation', level: 'Beginner', time: 'evening', name: 'Тест Взрослый', phone: '901234567' }, id));
  assert.ok(text.includes('Ученик: Тест Взрослый') && text.includes('Для кого: Для себя\n'));
  assert.ok(!/Родитель|undefined|null/.test(text));
});
test('message goes to the configured chat', async t => {
  const { fetch } = setup(t, async () => new Response('{}'));
  assert.equal(await sendTelegram('привет'), true);
  const [url, init] = fetch.mock.calls[0].arguments;
  assert.equal(url, 'https://api.telegram.org/bottest-token/sendMessage');
  assert.deepEqual(JSON.parse(init.body), { chat_id: '42', text: 'привет' });
});
test('missing configuration skips sending', async t => {
  const { fetch } = setup(t, async () => new Response('{}'));
  delete process.env.TELEGRAM_CHAT_ID;
  assert.equal(await sendTelegram('x'), false);
  assert.equal(fetch.mock.callCount(), 0);
});
test('Telegram failures do not throw or log the token', async t => {
  let reply = async () => new Response('{}', { status: 500 });
  const { error } = setup(t, () => reply());
  assert.equal(await sendTelegram('x'), false);
  reply = async () => { throw new Error('failed https://api.telegram.org/bottest-token/'); };
  assert.equal(await sendTelegram('x'), false);
  assert.ok(!JSON.stringify(error.mock.calls.map(call => call.arguments)).includes('test-token'));
});
