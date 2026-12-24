import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  normCDF,
  erf,
  ageShare,
  childlessShare,
  bmiShare,
  heightShare,
  partnerShare,
  tattooShare,
} from '../calc-core.mjs';

// ---------------------------------------------------------------------------
// clamp
// ---------------------------------------------------------------------------
describe('clamp', () => {
  it('clamps below min', () => assert.equal(clamp(5, 10, 20), 10));
  it('clamps above max', () => assert.equal(clamp(25, 10, 20), 20));
  it('passes through in range', () => assert.equal(clamp(15, 10, 20), 15));
  it('handles min = max', () => assert.equal(clamp(99, 5, 5), 5));
  it('handles negative range', () => assert.equal(clamp(0, -10, -5), -5));
});

// ---------------------------------------------------------------------------
// erf extremes
// ---------------------------------------------------------------------------
describe('erf edge cases', () => {
  it('erf at very large positive → 1', () => {
    assert.ok(Math.abs(erf(100) - 1) < 1e-10);
  });
  it('erf at very large negative → -1', () => {
    assert.ok(Math.abs(erf(-100) + 1) < 1e-10);
  });
  it('erf of tiny value ≈ linear', () => {
    // erf(x) ≈ 2x/sqrt(π) for small x
    const x = 0.001;
    const expected = 2 * x / Math.sqrt(Math.PI);
    assert.ok(Math.abs(erf(x) - expected) < 1e-8, `erf(${x})=${erf(x)} vs ${expected}`);
  });
});

// ---------------------------------------------------------------------------
// normCDF extremes
// ---------------------------------------------------------------------------
describe('normCDF edge cases', () => {
  it('normCDF at +∞ → 1', () => {
    assert.ok(Math.abs(normCDF(1e6, 0, 1) - 1) < 1e-6);
  });
  it('normCDF at -∞ → 0', () => {
    assert.ok(normCDF(-1e6, 0, 1) < 1e-6);
  });
  it('normCDF at mean → 0.5 regardless of sd', () => {
    for (const sd of [0.1, 1, 3, 10]) {
      assert.ok(Math.abs(normCDF(5, 5, sd) - 0.5) < 1e-4,
        `normCDF(5,5,${sd}) = ${normCDF(5,5,sd)}`);
    }
  });
  it('very small sd → sharp step at mean', () => {
    assert.ok(normCDF(4.99, 5, 0.001) < 0.01);
    assert.ok(normCDF(5.01, 5, 0.001) > 0.99);
  });
});

// ---------------------------------------------------------------------------
// ageShare — single-year and degenerate intervals
// ---------------------------------------------------------------------------
describe('ageShare edge cases', () => {
  it('ageShare(18,18) > 0', () => {
    assert.ok(ageShare(18, 18) > 0);
  });
  it('ageShare(65,65) > 0', () => {
    assert.ok(ageShare(65, 65) > 0);
  });
  it('ageShare(18,99) = 1.0 (same as 18,65 — no women counted beyond 65)', () => {
    assert.ok(Math.abs(ageShare(18, 99) - 1.0) < 1e-6,
      `ageShare(18,99) = ${ageShare(18,99)}`);
  });
  it('ageShare(20,24) ≈ ageShare(25,29) (similar 5-year Census bins)', () => {
    const a = ageShare(20, 24);
    const b = ageShare(25, 29);
    assert.ok(Math.abs(a - b) < 0.02, `20-24=${a} vs 25-29=${b}`);
  });
  it('ageShare(18,30) < ageShare(18,65)', () => {
    assert.ok(ageShare(18, 30) < ageShare(18, 65));
  });
  it('full range returns exactly 1.0', () => {
    assert.ok(Math.abs(ageShare(18, 65) - 1.0) < 1e-6,
      `ageShare(18,65) = ${ageShare(18,65)}`);
  });
});

// ---------------------------------------------------------------------------
// partnerShare — zero threshold
// ---------------------------------------------------------------------------
describe('partnerShare edge cases', () => {
  it('partnerShare(0, 30) > 0 (virgins exist)', () => {
    assert.ok(partnerShare(0, 30) > 0);
  });
  it('partnerShare(0, 22) > partnerShare(0, 55) (more virgins when young)', () => {
    assert.ok(partnerShare(0, 22) > partnerShare(0, 55));
  });
  it('partnerShare(30, 30) → effectively 1.0 (max slider)', () => {
    const s = partnerShare(30, 30);
    assert.ok(s > 0.90, `partnerShare(30,30)=${s}`);
  });
  it('limits between two survey anchors are interpolated', () => {
    assert.ok(partnerShare(6, 35) > partnerShare(5, 35));
    assert.ok(partnerShare(6, 35) < partnerShare(7, 35));
    assert.ok(partnerShare(14, 55) > partnerShare(10, 55));
  });
  it('a limit far above 15 leaves out almost nobody at any age', () => {
    for (const mid of [18, 22, 35, 55, 65]) {
      assert.ok(partnerShare(100, mid) > 0.98, `partnerShare(100,${mid})=${partnerShare(100, mid)}`);
      assert.ok(partnerShare(998, mid) < 1);
    }
  });
  it('partnerShare(0, 22) is small but positive', () => {
    const s = partnerShare(0, 22);
    assert.ok(s > 0 && s < 0.15, `partnerShare(0,22)=${s}`);
  });
});

// ---------------------------------------------------------------------------
// childlessShare — below/above defined range
// ---------------------------------------------------------------------------
describe('childlessShare edge cases', () => {
  it('age < 18 → extrapolates to age-18 value', () => {
    assert.equal(childlessShare(10), childlessShare(18));
    assert.equal(childlessShare(15), childlessShare(18));
  });
  it('age > 65 → extrapolates to age-65 value', () => {
    assert.equal(childlessShare(70), childlessShare(65));
    assert.equal(childlessShare(100), childlessShare(65));
  });
  it('continuous at breakpoints (no jumps at 25, 30, 35, etc.)', () => {
    for (const age of [25, 30, 35, 40, 50]) {
      const left = childlessShare(age - 0.001);
      const right = childlessShare(age + 0.001);
      assert.ok(Math.abs(left - right) < 0.01,
        `discontinuity at ${age}: left=${left}, right=${right}`);
    }
  });
});

// ---------------------------------------------------------------------------
// bmiShare / heightShare — extreme slider values
// ---------------------------------------------------------------------------
describe('bmiShare extremes', () => {
  it('bmiShare(18) = floor 0.03', () => assert.equal(bmiShare(18), 0.03));
  it('bmiShare(45) = ceiling 0.97', () => assert.equal(bmiShare(45), 0.97));
  it('bmiShare(99) = ceiling 0.97', () => assert.equal(bmiShare(99), 0.97));
  it('bmiShare(30.5) ≈ 0.5 (at mean)', () => {
    const s = bmiShare(30.5);
    assert.ok(Math.abs(s - 0.5) < 0.02, `bmiShare(30.5)=${s}`);
  });
});

describe('heightShare extremes', () => {
  it('heightShare(58) = floor 0.02', () => assert.equal(heightShare(58), 0.02));
  it('heightShare(78) = ceiling 0.99', () => assert.equal(heightShare(78), 0.99));
  it('heightShare(99) = ceiling 0.99', () => assert.equal(heightShare(99), 0.99));
  it('heightShare(64) ≈ 0.5 (at mean)', () => {
    const s = heightShare(64);
    assert.ok(Math.abs(s - 0.5) < 0.02, `heightShare(64)=${s}`);
  });
});

// ---------------------------------------------------------------------------
// tattooShare — boundary step transitions
// ---------------------------------------------------------------------------
describe('tattooShare edge cases', () => {
  it('tattooShare(0) = 0.62 (no tattoos)', () => assert.equal(tattooShare(0), 0.62));
  it('tattooShare(2) = 0.78', () => assert.equal(tattooShare(2), 0.78));
  it('tattooShare(3) = 0.88 (in 3-5 bucket)', () => assert.equal(tattooShare(3), 0.88));
  it('tattooShare(5) = 0.88', () => assert.equal(tattooShare(5), 0.88));
  it('tattooShare(100) = 0.995', () => assert.equal(tattooShare(100), 0.995));
  it('tattooShare(-5) = 0.62 (below floor)', () => assert.equal(tattooShare(-5), 0.62));
});
