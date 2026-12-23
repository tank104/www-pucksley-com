import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { allSmallImages, smallImage, smallWebp } from '../src/lib/small-image.ts';

// Real files in a public/ folder of our own.
let dir;
// dev is always given: outside the site's build there is no import.meta.env to take it from
const copy = (src, width = 1920) => smallImage(src, width, { dev: false, dir });

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'small-image-'));
  for (const folder of ['videos', 'images']) fs.mkdirSync(path.join(dir, folder));
  const picture = sharp({ create: { width: 2400, height: 1350, channels: 3, background: { r: 200, g: 20, b: 40 } } });
  await picture.clone().jpeg().toFile(path.join(dir, 'videos/a poster.jpg'));
  await picture.clone().jpeg().toFile(path.join(dir, 'images/elsewhere.jpg'));
  fs.writeFileSync(path.join(dir, 'videos/not-a-picture.png'), '<!doctype html><title>Not found</title>');
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('gives a poster the address of a copy the build makes', () => {
  const address = copy('/videos/a poster.jpg');
  assert.match(address, /^\/img\/[0-9a-f]{12}-1920\.webp$/);
  assert.ok(allSmallImages(dir).some((i) => `/img/${i.name}.webp` === address));
});

test('leaves alone what it has no copy of', () => {
  for (const src of ['/videos/gone.jpg', '/images/elsewhere.jpg', 'https://example.com/a.jpg']) assert.equal(copy(src), src);
  assert.equal(smallImage('/videos/a poster.jpg', 1920, { dev: true, dir }), '/videos/a poster.jpg');
  assert.throws(() => copy('/videos/a poster.jpg', 361), /361px/);
});

test('makes a WebP of the width asked for', async () => {
  const made = await sharp(await smallWebp(path.join(dir, 'videos/a poster.jpg'), 1920)).metadata();
  assert.deepEqual([made.format, made.width, made.height], ['webp', 1920, 1080]);
});

test('serves a file that is not a picture as it is, so it cannot stop a deploy', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const file = path.join(dir, 'videos/not-a-picture.png');
  assert.deepEqual(Buffer.from(await smallWebp(file, 1920)), fs.readFileSync(file));
});
