import assert from 'node:assert/strict';
import test from 'node:test';
import { noteUrl } from './note-url';

const NOTE_ID = '87aefa6c-6115-423f-9992-3ce2562da624';
const PUBLIC_ORIGIN = 'https://kybase.example.com';

for (const [name, configured] of [
  ['builds a note URL from the public origin', PUBLIC_ORIGIN],
  ['omits the note URL when the public origin is unset', undefined],
  ['normalizes the public origin with a trailing slash', `${PUBLIC_ORIGIN}/`],
] as const) {
  test(name, (t) => {
    const original = process.env.KYBASE_PUBLIC_URL;
    t.after(() => {
      if (original === undefined) delete process.env.KYBASE_PUBLIC_URL;
      else process.env.KYBASE_PUBLIC_URL = original;
    });
    if (configured === undefined) delete process.env.KYBASE_PUBLIC_URL;
    else process.env.KYBASE_PUBLIC_URL = configured;

    assert.equal(noteUrl(NOTE_ID), configured ? `${PUBLIC_ORIGIN}/?note=${NOTE_ID}` : undefined);
  });
}
