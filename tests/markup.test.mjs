import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test("the form still sends when its script doesn't run", () => {
  const [form] = source('src/components/EarlyAccess.astro').match(/<form [^>]*>/);
  // Without method and action the browser puts the address in the page's address and nothing is kept
  assert.match(form, / method="post"/);
  assert.match(form, / action="\/api\/waitlist"/);
  assert.doesNotMatch(form, /novalidate/i);
});

test('the trap field is out of sight and reach, and the script sends it too', () => {
  const page = source('src/components/EarlyAccess.astro');
  const [, wrapper, field] = page.match(/<div ([^>]*)>\s*<input ([^>]*name="pk_extra"[^>]*)>/);
  // Hidden by the page itself, so it stays hidden if the stylesheet does not load
  assert.match(wrapper, /style="display:none"/);
  assert.match(wrapper, /aria-hidden="true"/);
  assert.match(field, /tabindex="-1"/);
  assert.match(field, /autocomplete="off"/);
  assert.match(page, /JSON\.stringify\(\{ email: input\.value, pk_extra: /);
});

// Runs the expression in Seo.astro that writes the data for search engines into a script tag.
test('page text can not end the script tag that holds the data for search engines', () => {
  const [, expression] = source('src/components/Seo.astro').match(/<script [^>]*set:html=\{(.+)\} \/>/);
  const write = new Function('item', `return ${expression}`);
  const data = { name: 'p < 0.05 </script><script>alert(1)</script><!-- <SCRIPT' };
  assert.doesNotMatch(write(data), /</);
  assert.deepEqual(JSON.parse(write(data)), data);
});
