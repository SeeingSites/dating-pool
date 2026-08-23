import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normCDF,
  ageShare,
  childlessShare,
  bmiShare,
  heightShare,
  partnerShare,
  tattooShare,
} from '../functions.mjs';

// ---------------------------------------------------------------------------
// All share functions must return values in [0, 1]
// ---------------------------------------------------------------------------
describe('range invariants', () => {
  it('ageShare always in [0,1]', () => {
    for (let lo = 18; lo <= 65; lo++) {
      for (let hi = lo; hi <= 65; hi++) {
        const s = ageShare(lo, hi);
        assert.ok(s >= 0 && s <= 1, `ageShare(${lo},${hi})=${s}`);
      }
    }
    // Extended ages beyond 65 don't add more women (bins end at 65)
    assert.ok(Math.abs(ageShare(18, 999) - 1.0) < 1e-6);
    assert.ok(Math.abs(ageShare(50, 999) - ageShare(50, 65)) < 1e-10);
  });
  it('bmiShare always in [0.03, 0.97]', () => {
    for (let x = 15; x <= 50; x++) {
      const s = bmiShare(x);
      assert.ok(s >= 0.03 && s <= 0.97, `bmiShare(${x})=${s}`);
    }
  });
  it('heightShare always in [0.02, 0.99]', () => {
    for (let x = 55; x <= 82; x++) {
      const s = heightShare(x);
      assert.ok(s >= 0.02 && s <= 0.99, `heightShare(${x})=${s}`);
    }
  });
  it('partnerShare always in [0, 1]', () => {
    for (const mid of [22, 30, 35, 45, 55]) {
      for (let max = 0; max <= 30; max++) {
        const s = partnerShare(max, mid);
        assert.ok(s >= 0 && s <= 1, `partnerShare(${max},${mid})=${s}`);
      }
    }
  });
  it('childlessShare always in [0, 1]', () => {
    for (let age = 15; age <= 70; age++) {
      const s = childlessShare(age);
      assert.ok(s >= 0 && s <= 1, `childlessShare(${age})=${s}`);
    }
  });
  it('tattooShare always in [0, 1]', () => {
    for (let pct = 0; pct <= 100; pct++) {
      const s = tattooShare(pct);
      assert.ok(s >= 0 && s <= 1, `tattooShare(${pct})=${s}`);
    }
  });
});

// ---------------------------------------------------------------------------
// Monotonicity properties
// ---------------------------------------------------------------------------
describe('monotonicity', () => {
  it('ageShare: wider interval ≥ narrower interval (same center)', () => {
    for (let center = 25; center <= 60; center += 5) {
      for (let half = 1; half <= 10; half++) {
        const narrow = ageShare(center - half + 1, center + half - 1);
        const wide = ageShare(center - half, center + half);
        assert.ok(wide >= narrow - 1e-10,
          `ageShare(${center-half},${center+half})=${wide} < ageShare(${center-half+1},${center+half-1})=${narrow}`);
      }
    }
  });
  it('bmiShare: non-decreasing with increasing max', () => {
    let prev = bmiShare(18);
    for (let x = 18.5; x <= 45; x += 0.5) {
      const cur = bmiShare(x);
      assert.ok(cur >= prev - 1e-10, `bmiShare(${x})=${cur} < prev=${prev}`);
      prev = cur;
    }
  });
  it('heightShare: non-decreasing with increasing max', () => {
    let prev = heightShare(58);
    for (let x = 59; x <= 78; x++) {
      const cur = heightShare(x);
      assert.ok(cur >= prev - 1e-10, `heightShare(${x})=${cur} < prev=${prev}`);
      prev = cur;
    }
  });
  it('partnerShare: non-decreasing in max at fixed age', () => {
    for (const mid of [22, 35, 55]) {
      let prev = partnerShare(0, mid);
      for (let max = 1; max <= 30; max++) {
        const cur = partnerShare(max, mid);
        assert.ok(cur >= prev - 1e-10,
          `partnerShare(${max},${mid})=${cur} < partnerShare(${max-1},${mid})=${prev}`);
        prev = cur;
      }
    }
  });
  it('partnerShare: non-increasing in age at moderate-high max thresholds', () => {
    // The YOUNG→MID→OLD blend creates a hump at low thresholds (MID > both
    // YOUNG and OLD at max=1-3). At max≥5, MID ≤ both endpoints or close,
    // so monotonicity holds reliably.
    const ages = [25, 30, 35, 45, 55];
    for (const max of [5, 7, 10, 15]) {
      for (let i = 0; i < ages.length - 1; i++) {
        const younger = partnerShare(max, ages[i]);
        const older = partnerShare(max, ages[i + 1]);
        assert.ok(younger >= older - 1e-10,
          `partnerShare(${max},${ages[i]})=${younger} < partnerShare(${max},${ages[i+1]})=${older}`);
      }
    }
  });
  it('childlessShare: non-increasing with age', () => {
    let prev = childlessShare(15);
    for (let age = 16; age <= 70; age++) {
      const cur = childlessShare(age);
      assert.ok(cur <= prev + 1e-10, `childlessShare(${age})=${cur} > prev=${prev}`);
      prev = cur;
    }
  });
  it('tattooShare: non-decreasing with maxPct', () => {
    let prev = tattooShare(0);
    for (let pct = 1; pct <= 100; pct++) {
      const cur = tattooShare(pct);
      assert.ok(cur >= prev - 1e-10, `tattooShare(${pct})=${cur} < prev=${prev}`);
      prev = cur;
    }
  });
});

// ---------------------------------------------------------------------------
// Symmetry / identity properties
// ---------------------------------------------------------------------------
describe('identities', () => {
  it('ageShare([lo,hi]) + ageShare([hi+1,65]) ≈ ageShare([lo,65])', () => {
    for (const lo of [18, 25, 30, 40]) {
      const whole = ageShare(lo, 65);
      const part1 = ageShare(lo, 45);
      const part2 = ageShare(46, 65);
      assert.ok(Math.abs(part1 + part2 - whole) < 0.001,
        `split at 46: ${part1}+${part2}=${part1+part2} ≠ ${whole}`);
    }
  });
  it('ageShare is idempotent on full range', () => {
    assert.ok(Math.abs(ageShare(18, 65) - 1.0) < 1e-6,
      `ageShare(18,65) = ${ageShare(18,65)}`);
  });
  it('normCDF(mean, mean, sd) = 0.5 for any sd', () => {
    for (const sd of [0.1, 1, 2.7, 5, 10]) {
      assert.ok(Math.abs(normCDF(0, 0, sd) - 0.5) < 1e-4,
        `normCDF(0,0,${sd}) = ${normCDF(0,0,sd)}`);
    }
  });
});
