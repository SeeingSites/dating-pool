import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function attrs(id) {
  const m = html.match(new RegExp(`<input id="${id}"[^>]*>`));
  assert.ok(m, `missing #${id}`);
  const get = (name, dflt) => (m[0].match(new RegExp(`${name}="([^"]*)"`)) || [, dflt])[1];
  return { min: get('min'), max: get('max'), step: get('step', '1') };
}

// app.mjs snaps the number box to its paired slider's min/max/step, so the
// two must agree or typed values silently jump (app.mjs readNum clamps and snaps to the slider).
describe('paired range/number inputs', () => {
  for (const id of ["ageMin", "ageMax", "bmi", "height", "partners", "tattoos"]) {
    it(`#${id} and #${id}Val share min/max/step`, () => {
      assert.deepEqual(attrs(`${id}Val`), attrs(id));
    });
  }
});
