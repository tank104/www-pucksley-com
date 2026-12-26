import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Runs the expression in Seo.astro that writes the data for search engines into a script tag.
test('page text can not end the script tag that holds the data for search engines', () => {
  const [, expression] = source('src/components/Seo.astro').match(/<script [^>]*set:html=\{(.+)\} \/>/);
  const write = new Function('item', `return ${expression}`);
  const data = { name: 'p < 0.05 </script><script>alert(1)</script><!-- <SCRIPT' };
  assert.doesNotMatch(write(data), /</);
  assert.deepEqual(JSON.parse(write(data)), data);
});
