// The early access Function, run whole against a stand-in for the storage table.
// Needs the Function's own packages: npm ci --prefix api
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { beforeEach, test } from 'node:test';

const require = createRequire(new URL('../api/waitlist/index.js', import.meta.url));
const { TableClient } = require('@azure/data-tables');

// Like the real table: a second entity under the same key is refused.
const rows = new Map();
let failure;
TableClient.fromConnectionString = () => ({
  async createEntity(entity) {
    await new Promise((resolve) => setImmediate(resolve));
    if (failure) throw failure;
    if (rows.has(entity.rowKey)) {
      throw Object.assign(new Error('exists'), { statusCode: 409, details: { odataError: { code: 'EntityAlreadyExists' } } });
    }
    rows.set(entity.rowKey, entity);
  },
});

const handler = require('./index.js');
beforeEach(() => {
  rows.clear();
  failure = undefined;
});

async function post(type, body) {
  const context = { log: { error() {} } };
  await handler(context, { headers: { 'content-type': type }, body });
  return context.res;
}
// What the site's script sends, and what a browser sends for the form on its own.
const fromScript = (email, more) => post('application/json', { email, ...more });
const fromForm = (email, more) => post('application/x-www-form-urlencoded', new URLSearchParams({ email, ...more }).toString());
const addresses = () => [...rows.values()].map((r) => r.email);

test("the script's request is answered as before", async () => {
  assert.deepEqual(await fromScript(' A@Example.com '), { status: 200, jsonBody: { ok: true } });
  assert.deepEqual(addresses(), ['a@example.com']);
  assert.equal((await fromScript('nope')).status, 400);
  assert.equal(rows.size, 1);
});

test('a form posted without the script is kept and answered with a page', async () => {
  const res = await fromForm(' A+b@Example.com ');
  assert.equal(res.status, 200);
  assert.equal(res.headers['Content-Type'], 'text/html; charset=utf-8');
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.match(res.body, /^<!doctype html>/);
  assert.match(res.body, /You are on the list\./);
  assert.match(res.body, /href="\/"/);
  assert.deepEqual(addresses(), ['a+b@example.com']);
});

test('a bad address gets a page that says so, keeps nothing and repeats nothing typed', async () => {
  const res = await fromForm('<script>alert(1)</script>');
  assert.equal(res.status, 400);
  assert.match(res.body, /A valid email is required\./);
  assert.match(res.body, /href="\/#early-access"/);
  assert.doesNotMatch(res.body, /alert/);
  assert.equal(rows.size, 0);
});

// The address pattern slows badly on long text, so length is checked before it
test('a very long address is refused at once', async () => {
  const long = `a@${'.'.repeat(100_000)}@`;
  const started = performance.now();
  assert.equal((await fromScript(long)).status, 400);
  assert.equal((await fromForm(long)).status, 400);
  assert.ok(performance.now() - started < 1000);
  assert.equal(rows.size, 0);
});

test('nothing stored is never answered as success', async () => {
  for (const error of [
    new Error('network'),
    Object.assign(new Error('gone'), { statusCode: 404 }),
    // A 409 that is not "already there"
    Object.assign(new Error('busy'), { statusCode: 409, details: { odataError: { code: 'TableBeingDeleted' } } }),
  ]) {
    failure = error;
    assert.equal((await fromScript('a@example.com')).status, 500);
    const res = await fromForm('a@example.com');
    assert.equal(res.status, 500);
    assert.match(res.body, /did not go through/);
    assert.match(res.body, /mailto:hello@nimblehive\.com/);
  }
});

test('the same address sent twice is one row, and both are told it worked', async () => {
  const together = await Promise.all([fromForm('a@example.com'), fromForm('A@example.com')]);
  const later = [await fromForm('a@example.com'), await fromScript('a@example.com')];
  for (const res of [...together, ...later]) assert.equal(res.status, 200);
  assert.equal(rows.size, 1);
  await fromScript('b@example.com');
  assert.equal(rows.size, 2);
});

// pk_extra is a field people never see (EarlyAccess.astro): only a bot fills it in
test('a filled trap field is answered like a success, and nothing is kept', async () => {
  const script = await fromScript('bot@example.com', { pk_extra: 'x' });
  const form = await fromForm('bot@example.com', { pk_extra: 'x' });
  const badAddress = await fromForm('nope', { pk_extra: 'x' });
  assert.equal(rows.size, 0);
  assert.deepEqual(script, await fromScript('person@example.com'));
  const success = await fromForm('person@example.com');
  assert.deepEqual(form, success);
  assert.deepEqual(badAddress, success);
});

test('an empty trap field, or none, changes nothing', async () => {
  // None is what a page opened before the field existed sends
  for (const res of [
    await fromScript('a@example.com', { pk_extra: '' }),
    await fromForm('b@example.com', { pk_extra: '' }),
    await fromScript('c@example.com'),
    await fromForm('d@example.com'),
  ]) {
    assert.equal(res.status, 200);
  }
  assert.deepEqual(addresses(), ['a@example.com', 'b@example.com', 'c@example.com', 'd@example.com']);
});
