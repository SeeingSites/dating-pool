import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calcCore, DEFAULT_INPUT, NO_LIMIT, formatResult } from '../calc-core.mjs';

// ---------------------------------------------------------------------------
// Default values
// ---------------------------------------------------------------------------
describe('default input', () => {
  it('default produces valid result', () => {
    const r = calcCore(DEFAULT_INPUT);
    assert.equal(r.valid, true);
  });
  it('default pct is in [1%, 5%]', () => {
    const r = calcCore(DEFAULT_INPUT);
    assert.ok(r.pct >= 1 && r.pct <= 5,
      `default pct = ${r.pct.toFixed(2)}%`);
  });
  it('default ratio mentions "1 in"', () => {
    const r = calcCore(DEFAULT_INPUT);
    assert.ok(r.ratio.includes('1 in'), `ratio: ${r.ratio}`);
  });
  it('default pop is between 1M and 6M', () => {
    const r = calcCore(DEFAULT_INPUT);
    assert.ok(r.pop >= 1_000_000 && r.pop <= 6_000_000,
      `default pop = ${r.pop}`);
  });
  it('default has 7 factors (no STD filter by default)', () => {
    const r = calcCore(DEFAULT_INPUT);
    assert.equal(r.factors.length, 7, `factors: ${r.factors.map(f=>f[0]).join(', ')}`);
  });
  it('default generates correlation warnings (excludeChildren=false, young-ish, single)', () => {
    const r = calcCore(DEFAULT_INPUT);
    assert.ok(r.warnings.length > 0, 'expected at least one warning');
  });
});

// ---------------------------------------------------------------------------
// Permissive input — most women should match
// ---------------------------------------------------------------------------
describe('permissive input', () => {
  it('age 18-65, no filters → pct > 50%', () => {
    const r = calcCore({
      ...DEFAULT_INPUT,
      ageMin: 18, ageMax: 65,
      bmi: 45, height: 78, partners: 30, tattoos: 100,
      excludeChildren: false, single: false, smoke: false, drugs: false, straight: false,
    });
    assert.ok(r.pct > 50, `permissive pct = ${r.pct.toFixed(1)}%`);
  });
  it('every slider at its maximum and nothing ticked → everyone', () => {
    const r = calcCore({
      ageMin: 18, ageMax: 65, ...NO_LIMIT,
      excludeChildren: false, single: false, smoke: false, drugs: false, straight: false,
    });
    assert.ok(Math.abs(r.pct - 100) < 1e-9, `pct = ${r.pct}`);
    assert.equal(r.ratio, 'About 1 in 1 women');
    assert.equal(r.factors.filter(([label]) => label.endsWith('no limit')).length, 4);
  });
  it('no warning says a pool of overlapping criteria is smaller than shown', () => {
    const r = calcCore({ ...DEFAULT_INPUT, smoke: true, drugs: true, excludeChildren: true, partners: 2 });
    assert.ok(r.warnings.length >= 4);
    for (const w of r.warnings) assert.ok(!/lower|smaller/.test(w), w);
  });
});

// ---------------------------------------------------------------------------
// Restrictive input — very few women should match
// ---------------------------------------------------------------------------
describe('restrictive input', () => {
  it('narrow young age, low BMI, low partners, non-smoker → pct < 1%', () => {
    const r = calcCore({
      ageMin: 25, ageMax: 29,
      bmi: 22, height: 64, partners: 2, tattoos: 0,
      excludeChildren: false, single: true, smoke: true, drugs: true, straight: true,
    });
    assert.ok(r.pct < 1, `restrictive pct = ${r.pct.toFixed(3)}%`);
  });
  it('extreme: age 25-25, BMI 18, height 58, partners 0 → very small', () => {
    const r = calcCore({
      ageMin: 25, ageMax: 25,
      bmi: 18, height: 58, partners: 0, tattoos: 0,
      excludeChildren: false, single: true, smoke: true, drugs: true, straight: true,
    });
    assert.ok(r.pct < 0.1, `extreme pct = ${r.pct.toFixed(4)}%`);
  });
});

// ---------------------------------------------------------------------------
// Children filter (boolean: excludeChildren)
// ---------------------------------------------------------------------------
describe('children filter', () => {
  it('excludeChildren=true uses age-adjusted childlessShare', () => {
    const r = calcCore({ ...DEFAULT_INPUT, excludeChildren: true });
    // age 25-35 → childlessShare(30) ≈ 0.42, pool should shrink vs no filter
    assert.ok(r.pct < calcCore({ ...DEFAULT_INPUT, excludeChildren: false }).pct,
      'excludeChildren=true should be smaller than excludeChildren=false');
  });
  it('excludeChildren=true at age 18-24 uses higher childlessShare → larger pool', () => {
    const young = calcCore({ ...DEFAULT_INPUT, ageMin: 18, ageMax: 24, excludeChildren: true });
    const old = calcCore({ ...DEFAULT_INPUT, ageMin: 40, ageMax: 44, excludeChildren: true });
    // younger women MORE likely to be childless
    assert.ok(young.pct > old.pct,
      `young(${young.pct.toFixed(2)}%) should be > old(${old.pct.toFixed(2)}%)`);
  });
});

// ---------------------------------------------------------------------------
// Partner conditioning — age should shift partner pool
// ---------------------------------------------------------------------------
describe('partner age-conditioning', () => {
  it('young women with ≤5 partners → larger pool than old women', () => {
    const young = calcCore({ ...DEFAULT_INPUT, ageMin: 22, ageMax: 22, partners: 5 });
    const old = calcCore({ ...DEFAULT_INPUT, ageMin: 55, ageMax: 55, partners: 5 });
    assert.ok(young.pct > old.pct,
      `young(${young.pct.toFixed(2)}%) > old(${old.pct.toFixed(2)}%)`);
  });
  it('increasing partners monotonically increases pool', () => {
    let prev = 0;
    for (const max of [0, 2, 5, 10, 15, 30]) {
      const r = calcCore({ ...DEFAULT_INPUT, partners: max });
      assert.ok(r.pct >= prev - 0.01, `partners=${max}: ${r.pct.toFixed(2)}% < prev`);
      prev = r.pct;
    }
  });
});

// ---------------------------------------------------------------------------
// Smoking / drugs
// ---------------------------------------------------------------------------
describe('lifestyle filters', () => {
  it('smoke filter reduces pool', () => {
    const noSmoke = calcCore({ ...DEFAULT_INPUT, smoke: false });
    const smoke = calcCore({ ...DEFAULT_INPUT, smoke: true });
    assert.ok(smoke.pct < noSmoke.pct);
  });
  it('drugs filter reduces pool', () => {
    const noDrugs = calcCore({ ...DEFAULT_INPUT, drugs: false });
    const drugs = calcCore({ ...DEFAULT_INPUT, drugs: true });
    assert.ok(drugs.pct < noDrugs.pct);
  });
  it('smoke + drugs together produce more warnings', () => {
    const both = calcCore({ ...DEFAULT_INPUT, smoke: true, drugs: true });
    const neither = calcCore({ ...DEFAULT_INPUT, smoke: false, drugs: false });
    assert.ok(both.warnings.length >= neither.warnings.length);
  });
});

// ---------------------------------------------------------------------------
// Correlation warnings
// ---------------------------------------------------------------------------
describe('warning generation', () => {
  it('young + excludeChildren triggers children warning', () => {
    const r = calcCore({ ...DEFAULT_INPUT, ageMin: 25, ageMax: 29, excludeChildren: true });
    const hasWarning = r.warnings.some(w => w.includes('childless') || w.includes('childless'));
    assert.ok(hasWarning, `warnings: ${r.warnings.join(' | ')}`);
  });
  it('single + young triggers marital warning', () => {
    const r = calcCore({ ...DEFAULT_INPUT, ageMin: 25, ageMax: 30, single: true });
    const hasWarning = r.warnings.some(w => w.includes('Unmarried') || w.includes('unmarried'));
    assert.ok(hasWarning, `warnings: ${r.warnings.join(' | ')}`);
  });
  it('low partners + young triggers partner warning', () => {
    const r = calcCore({ ...DEFAULT_INPUT, ageMin: 25, ageMax: 30, partners: 2 });
    const hasWarning = r.warnings.some(w => w.includes('partners') || w.includes('Partner'));
    assert.ok(hasWarning, `warnings: ${r.warnings.join(' | ')}`);
  });
  it('older age + no young filters → no young-age warnings', () => {
    const r = calcCore({ ...DEFAULT_INPUT, ageMin: 50, ageMax: 60, excludeChildren: false, partners: 15 });
    const youngWarnings = r.warnings.filter(w =>
      w.includes('younger') || w.includes('Younger') || w.includes('fewer years'));
    assert.equal(youngWarnings.length, 0, `unexpected young warnings: ${youngWarnings}`);
  });
});

// ---------------------------------------------------------------------------
// Factors always contain age
// ---------------------------------------------------------------------------
describe('factor structure', () => {
  it('first factor is always age', () => {
    for (const overrides of [
      {},
      { ageMin: 18, ageMax: 25 },
      { ageMin: 55, ageMax: 60 },
    ]) {
      const r = calcCore({ ...DEFAULT_INPUT, ...overrides });
      assert.ok(r.factors[0][0].startsWith('Age'),
        `first factor: ${r.factors[0][0]}`);
    }
  });
  it('single=false removes "Not currently married" factor', () => {
    const r = calcCore({ ...DEFAULT_INPUT, single: false });
    const has = r.factors.some(f => f[0].includes('married'));
    assert.equal(has, false);
  });
  it('smoke=false removes "Non-smoker" factor', () => {
    const r = calcCore({ ...DEFAULT_INPUT, smoke: false });
    const has = r.factors.some(f => f[0].includes('smoker'));
    assert.equal(has, false);
  });
});

// ---------------------------------------------------------------------------
// STD filter (age-conditioned, boolean: stdActive)
// ---------------------------------------------------------------------------
describe('STD filter', () => {
  it('stdActive filter reduces pool', () => {
    const none = calcCore({ ...DEFAULT_INPUT, stdActive: false });
    const active = calcCore({ ...DEFAULT_INPUT, stdActive: true });
    assert.ok(none.pct > active.pct,
      `none(${none.pct.toFixed(2)}%) should be > active(${active.pct.toFixed(2)}%)`);
  });
  it('stdActive=false adds no STD factor', () => {
    const r = calcCore({ ...DEFAULT_INPUT, stdActive: false });
    const has = r.factors.some(f => f[0].includes('STD'));
    assert.ok(!has, 'no STD factor when stdActive=false');
  });
  it('stdActive=true appears in factor labels', () => {
    const r = calcCore({ ...DEFAULT_INPUT, stdActive: true });
    const f = r.factors.find(f => f[0].includes('STD'));
    assert.ok(f, 'STD factor should exist');
    assert.ok(f[0].includes('active'));
  });
  it('stdActive has measurable effect', () => {
    const none = calcCore({ ...DEFAULT_INPUT, stdActive: false });
    const active = calcCore({ ...DEFAULT_INPUT, stdActive: true });
    const diff = none.pct - active.pct;
    // combined active rate reduces pool by ~10% at default age (mid=30, prevalence ~10%)
    // effect on final pct is ~0.2 percentage points
    assert.ok(diff > 0.1 && diff < 0.5, `combined active diff ${diff.toFixed(3)}% should be in range`);
  });
  it('stdPrevalence is age-sensitive for chlamydia', () => {
    const young = calcCore({ ...DEFAULT_INPUT, ageMin: 18, ageMax: 22, stdActive: true });
    const older = calcCore({ ...DEFAULT_INPUT, ageMin: 35, ageMax: 45, stdActive: true });
    // young should have MORE chlamydia → LESS remaining pool
    assert.ok(young.pct < older.pct,
      `young(${young.pct.toFixed(2)}%) should be < older(${older.pct.toFixed(2)}%)`);
  });
});

// ---------------------------------------------------------------------------
// Sex work / OnlyFans filter (editorial age-conditioned)
// ---------------------------------------------------------------------------
describe('sex work filter', () => {
  it('excludeSexWork filter reduces pool', () => {
    const none = calcCore({ ...DEFAULT_INPUT, excludeSexWork: false });
    const filtered = calcCore({ ...DEFAULT_INPUT, excludeSexWork: true });
    assert.ok(none.pct > filtered.pct,
      `none(${none.pct.toFixed(2)}%) should be > filtered(${filtered.pct.toFixed(2)}%)`);
  });
  it('excludeSexWork=false adds no sex work factor', () => {
    const r = calcCore({ ...DEFAULT_INPUT, excludeSexWork: false });
    const has = r.factors.some(f => f[0].includes('sex work') || f[0].includes('OnlyFans'));
    assert.ok(!has, 'no sex work factor when excludeSexWork=false');
  });
  it('excludeSexWork=true appears in factor labels', () => {
    const r = calcCore({ ...DEFAULT_INPUT, excludeSexWork: true });
    const f = r.factors.find(f => f[0].includes('sex work') || f[0].includes('OnlyFans'));
    assert.ok(f, 'sex work factor should exist');
  });
  it('excludeSexWork factor is age-sensitive (higher rate at younger ages)', () => {
    const young = calcCore({ ...DEFAULT_INPUT, ageMin: 22, ageMax: 28, excludeSexWork: true });
    const older = calcCore({ ...DEFAULT_INPUT, ageMin: 50, ageMax: 55, excludeSexWork: true });
    // find the sex work factor and compare rates directly
    const youngFactor = young.factors.find(f => f[0].includes('sex work') || f[0].includes('OnlyFans'));
    const olderFactor = older.factors.find(f => f[0].includes('sex work') || f[0].includes('OnlyFans'));
    assert.ok(youngFactor && olderFactor, 'both should have sex work factor');
    // younger = more restrictive (lower share)
    assert.ok(youngFactor[1] < olderFactor[1],
      `young factor ${youngFactor[1].toFixed(3)} should be < older factor ${olderFactor[1].toFixed(3)}`);
  });
});

// ---------------------------------------------------------------------------
// Number formatting is pinned to en-US regardless of the visitor's locale
// ---------------------------------------------------------------------------
describe('number formatting', () => {
  it('population uses comma thousands separators', () => {
    const { populationText } = formatResult(calcCore(DEFAULT_INPUT));
    assert.match(populationText, /: \d{1,3}(,\d{3})+$/);
  });
});

// ---------------------------------------------------------------------------
// Ages are limited to the 18–65 range the population data covers
// ---------------------------------------------------------------------------
describe('age range', () => {
  it('ages above 65 clamp to 65 instead of producing an empty pool', () => {
    const r = calcCore({ ...DEFAULT_INPUT, ageMin: 70, ageMax: 90 });
    assert.equal(r.valid, true);
    assert.ok(r.pop > 0, `pop = ${r.pop}`);
    assert.equal(r.factors[0][0], 'Age 65–65');
  });
});
