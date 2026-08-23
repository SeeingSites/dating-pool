import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normCDF,
  erf,
  ageShare,
  childlessShare,
  bmiShare,
  heightShare,
  partnerShare,
  tattooShare,
} from '../functions.mjs';

// Helper: assert value is within [lo, hi] with a clear message
function assertRange(actual, lo, hi, msg) {
  assert.ok(
    actual >= lo && actual <= hi,
    `${msg}: expected ${actual} to be in [${lo}, ${hi}]`
  );
}

// ---------------------------------------------------------------------------
// erf / normCDF — mathematical identities (exact checks)
// ---------------------------------------------------------------------------
describe('erf', () => {
  it('erf(0) = 0', () => {
    assert.ok(Math.abs(erf(0)) < 1e-6, `erf(0) = ${erf(0)}`);
  });
  it('erf(∞) → 1', () => {
    assert.ok(Math.abs(erf(1e6) - 1) < 1e-6);
  });
  it('erf(-x) = -erf(x)', () => {
    for (const x of [0.5, 1, 2, 3]) {
      assert.ok(Math.abs(erf(-x) + erf(x)) < 1e-10, `erf(-${x}) = ${erf(-x)}, -erf(${x}) = ${-erf(x)}`);
    }
  });
  it('erf(1) ≈ 0.84270079', () => {
    assert.ok(Math.abs(erf(1) - 0.84270079) < 5e-5, `erf(1) = ${erf(1)}`);
  });
});

describe('normCDF', () => {
  it('normCDF(mean, mean, sd) = 0.5', () => {
    assert.ok(Math.abs(normCDF(64, 64, 2.7) - 0.5) < 1e-4, `normCDF(64,64,2.7) = ${normCDF(64,64,2.7)}`);
  });
  it('normCDF is symmetric: 1-CDF(x) = CDF(-x) for standard normal', () => {
    for (const x of [0.5, 1, 1.5, 2]) {
      const left = normCDF(-x, 0, 1);
      const right = 1 - normCDF(x, 0, 1);
      assert.ok(Math.abs(left - right) < 1e-10, `symmetry failed at x=${x}`);
    }
  });
});

// ---------------------------------------------------------------------------
// ageShare — anchored to Census/ACS 2022 female population
// Reference: U.S. Census Bureau, 2022 ACS, Table B01001 (female).
// Women 18–65 ≈ 102–105M. Proportions from census.gov population pyramids.
// ---------------------------------------------------------------------------
describe('ageShare', () => {
  it('full range [18,65] sums to ≈1.0', () => {
    const s = ageShare(18, 65);
    assert.ok(Math.abs(s - 1.0) < 0.001, `ageShare(18,65) = ${s}`);
  });
  it('25–29 bin ≈ 10.7% (Census: ~11M / ~102.8M)', () => {
    const s = ageShare(25, 29);
    assertRange(s, 0.100, 0.115, 'ageShare(25,29)');
  });
  it('25–34 bracket ≈ 21.3% (two 5-year Census bins)', () => {
    const s = ageShare(25, 34);
    assertRange(s, 0.200, 0.230, 'ageShare(25,34)');
  });
  it('60–64 bin ≈ 10.6% (Census: ~10.9M / ~102.8M)', () => {
    const s = ageShare(60, 64);
    assertRange(s, 0.095, 0.120, 'ageShare(60,64)');
  });
  it('single year at 25 ≈ 2.1% (5-year bin width)', () => {
    const s = ageShare(25, 25);
    assertRange(s, 0.018, 0.024, 'ageShare(25,25)');
  });
  it('18–19 bin (2 years) ≈ 4.1% (Census: ~4.2M / ~102.8M)', () => {
    const s = ageShare(18, 19);
    assertRange(s, 0.035, 0.048, 'ageShare(18,19)');
  });
});

// ---------------------------------------------------------------------------
// childlessShare — anchored to CPS/NCHS childlessness by age.
// Reference: CDC NCHS, Vital Statistics, Fertility Tables 2020-2022.
//           CPS 2022, Fertility and Family Statistics Branch.
// Values represent share of women at age X who have had no births.
// Completed fertility childless (40–44) ≈ 14–16% in recent years.
// ---------------------------------------------------------------------------
describe('childlessShare', () => {
  it('age 18 → ~87% (most 18-year-olds childless)', () => {
    const s = childlessShare(18);
    assertRange(s, 0.83, 0.92, 'childlessShare(18)');
  });
  it('age 25 → ~55-70% (CPS: ~60% childless at 25)', () => {
    const s = childlessShare(25);
    assertRange(s, 0.55, 0.72, 'childlessShare(25)');
  });
  it('age 30 → ~35-50% (CPS: rising childlessness, ~40% at 30)', () => {
    const s = childlessShare(30);
    assertRange(s, 0.32, 0.50, 'childlessShare(30)');
  });
  it('age 35 → ~22-35% (CPS: ~27% childless at 35)', () => {
    const s = childlessShare(35);
    assertRange(s, 0.20, 0.35, 'childlessShare(35)');
  });
  it('age 40 → ~15-22% (NCHS completed fertility: ~15-18% childless)', () => {
    const s = childlessShare(40);
    assertRange(s, 0.14, 0.23, 'childlessShare(40)');
  });
  it('age 50 → ~13-18% (NCHS: completed fertility ~14-16%)', () => {
    const s = childlessShare(50);
    assertRange(s, 0.12, 0.19, 'childlessShare(50)');
  });
  it('monotonically decreasing from 18 to 65', () => {
    let prev = childlessShare(18);
    for (let age = 19; age <= 65; age++) {
      const cur = childlessShare(age);
      assert.ok(cur <= prev + 1e-10, `childlessShare(${age}) = ${cur} > previous = ${prev}`);
      prev = cur;
    }
  });
});

// ---------------------------------------------------------------------------
// bmiShare — Normal(30.5, 6.5), NHANES 2017-2020 adult women.
// Reference: CDC NHANES 2017-March 2020, mean BMI women ≥20 ≈ 29.6–30.5.
// Published percentiles: 25th ≈ 25.7, 50th ≈ 29.4, 75th ≈ 34.0.
// ---------------------------------------------------------------------------
describe('bmiShare', () => {
  it('BMI ≤ 25 → ~18-28% (NHANES 25th percentile ≈ 25.7)', () => {
    const s = bmiShare(25);
    assertRange(s, 0.15, 0.30, 'bmiShare(25)');
  });
  it('BMI ≤ 30 → ~42-55% (NHANES 50th percentile ≈ 29.4)', () => {
    const s = bmiShare(30);
    assertRange(s, 0.40, 0.58, 'bmiShare(30)');
  });
  it('BMI ≤ 35 → ~72-85% (NHANES 75th percentile ≈ 34.0)', () => {
    const s = bmiShare(35);
    assertRange(s, 0.70, 0.88, 'bmiShare(35)');
  });
  it('BMI ≤ 40 → ~93-98%', () => {
    const s = bmiShare(40);
    assertRange(s, 0.91, 0.98, 'bmiShare(40)');
  });
  it('clamps to 0.03 floor at extreme low', () => {
    assert.equal(bmiShare(18), 0.03);
  });
  it('clamps to 0.97 ceiling at extreme high', () => {
    assert.equal(bmiShare(45), 0.97);
  });
  it('sdFactor=2 (wider spread) gives higher share at BMI ≤25 than baseline', () => {
    assert.ok(bmiShare(25, 2) > bmiShare(25, 1),
      `bmiShare(25,2)=${bmiShare(25,2)} should be > bmiShare(25,1)=${bmiShare(25,1)}`);
  });
  it('sdFactor=0.5 (narrower spread) gives lower share at BMI ≤25 than baseline', () => {
    assert.ok(bmiShare(25, 0.5) < bmiShare(25, 1),
      `bmiShare(25,0.5)=${bmiShare(25,0.5)} should be < bmiShare(25,1)=${bmiShare(25,1)}`);
  });
  it('sdFactor=1 and no arg produce identical results', () => {
    assert.equal(bmiShare(30), bmiShare(30, 1));
  });
});

// ---------------------------------------------------------------------------
// heightShare — Normal(64, 2.7), CDC/NHANES 2015-2018.
// Reference: CDC/NCHS, NHANES 2015-2018, adult women mean ≈ 63.8 in, sd ≈ 2.8.
// Published: 50th percentile ≈ 63.8 in; 25th ≈ 62.0; 75th ≈ 65.5.
// ---------------------------------------------------------------------------
describe('heightShare', () => {
  it('height ≤ 60 in → ~7-12% (below ~1.5 SD)', () => {
    const s = heightShare(60);
    assertRange(s, 0.05, 0.15, 'heightShare(60)');
  });
  it('height ≤ 64 in → ~48-55% (≈ mean, ~50th percentile)', () => {
    const s = heightShare(64);
    assertRange(s, 0.46, 0.56, 'heightShare(64)');
  });
  it('height ≤ 66 in → ~72-82%', () => {
    const s = heightShare(66);
    assertRange(s, 0.68, 0.85, 'heightShare(66)');
  });
  it('height ≤ 68 in → ~88-95%', () => {
    const s = heightShare(68);
    assertRange(s, 0.85, 0.96, 'heightShare(68)');
  });
  it('height ≤ 72 in → ~98-99%+ (above ~3 SD)', () => {
    const s = heightShare(72);
    assertRange(s, 0.96, 0.99, 'heightShare(72)');
  });
  it('sdFactor=2 gives higher share at height ≤60 than baseline', () => {
    assert.ok(heightShare(60, 2) > heightShare(60, 1),
      `heightShare(60,2)=${heightShare(60,2)} should be > heightShare(60,1)=${heightShare(60,1)}`);
  });
  it('sdFactor=0.5 gives lower share at height ≤60 than baseline', () => {
    assert.ok(heightShare(60, 0.5) < heightShare(60, 1),
      `heightShare(60,0.5)=${heightShare(60,0.5)} should be < heightShare(60,1)=${heightShare(60,1)}`);
  });
  it('sdFactor=1 and no arg produce identical results', () => {
    assert.equal(heightShare(66), heightShare(66, 1));
  });
});

// ---------------------------------------------------------------------------
// partnerShare — NSFG 2015-2019 Table 1, age-conditioned.
// Reference: CDC NSFG, 2015-2019, Table 1.
//   Women 25–44: mean ≈ 4.2 opposite-sex lifetime partners; median ≈ 3.
//   ~10.1% report 15+ partners.
// Mid profile should anchor close to these values.
// ---------------------------------------------------------------------------
describe('partnerShare', () => {
  it('ageMid=35, max=15 → ~88-92% (NSFG: ~10% report 15+)', () => {
    const s = partnerShare(15, 35);
    assertRange(s, 0.86, 0.93, 'partnerShare(15, 35)');
  });
  it('ageMid=35, max=5 → ~58-65% (midpoint median ≈ 4)', () => {
    const s = partnerShare(5, 35);
    assertRange(s, 0.55, 0.68, 'partnerShare(5, 35)');
  });
  it('ageMid=35, max=10 → ~80-88%', () => {
    const s = partnerShare(10, 35);
    assertRange(s, 0.78, 0.90, 'partnerShare(10, 35)');
  });
  it('ageMid=22, max=3 → younger women more likely to have ≤3 (higher share than ageMid=55)', () => {
    const young = partnerShare(3, 22);
    const old = partnerShare(3, 55);
    assert.ok(young > old, `young(${young}) should be > old(${old})`);
  });
  it('ageMid=25 → slightly shifted from NSFG mid anchor', () => {
    const s = partnerShare(5, 25);
    assertRange(s, 0.62, 0.75, 'partnerShare(5, 25)');
  });
  it('monotonically non-decreasing in max at fixed age', () => {
    for (let max = 0; max <= 20; max++) {
      const cur = partnerShare(max, 30);
      const next = partnerShare(max + 1, 30);
      assert.ok(next >= cur - 1e-10, `partnerShare(${max+1},30)=${next} < partnerShare(${max},30)=${cur}`);
    }
  });
});

// ---------------------------------------------------------------------------
// tattooShare — Pew 2023, editorial step function.
// Reference: Pew Research Center, 2023 (~38% of U.S. women have ≥1 tattoo).
// No survey measures % body surface; steps are editorial approximations.
// ---------------------------------------------------------------------------
describe('tattooShare', () => {
  it('maxPct=0 → ~62% (no tattoos; Pew: ~62% have none)', () => {
    const s = tattooShare(0);
    assertRange(s, 0.58, 0.66, 'tattooShare(0)');
  });
  it('maxPct=10 → ~94% (most tattooed women have small coverage)', () => {
    const s = tattooShare(10);
    assertRange(s, 0.90, 0.97, 'tattooShare(10)');
  });
  it('maxPct=100 → >99% (almost everyone under full coverage)', () => {
    const s = tattooShare(100);
    assert.ok(s > 0.99, `tattooShare(100) = ${s}`);
  });
  it('monotonically non-decreasing', () => {
    let prev = tattooShare(0);
    for (let pct = 1; pct <= 100; pct++) {
      const cur = tattooShare(pct);
      assert.ok(cur >= prev - 1e-10, `tattooShare(${pct})=${cur} < prev=${prev}`);
      prev = cur;
    }
  });
});
