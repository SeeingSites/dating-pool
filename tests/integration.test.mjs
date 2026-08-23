import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calcCore, DEFAULT_INPUT } from '../calc-core.mjs';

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
  it('default generates correlation warnings (kids=any, young-ish, single)', () => {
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
      kids: 'any', single: false, smoke: false, drugs: false, straight: false,
    });
    assert.ok(r.pct > 50, `permissive pct = ${r.pct.toFixed(1)}%`);
  });
});

// ---------------------------------------------------------------------------
// Restrictive input — very few women should match
// ---------------------------------------------------------------------------
describe('restrictive input', () => {
  it('narrow young age, low BMI, low partners, no kids, non-smoker → pct < 1%', () => {
    const r = calcCore({
      ageMin: 25, ageMax: 29,
      bmi: 22, height: 64, partners: 2, tattoos: 0,
      kids: 'none', single: true, smoke: true, drugs: true, straight: true,
    });
    assert.ok(r.pct < 1, `restrictive pct = ${r.pct.toFixed(3)}%`);
  });
  it('extreme: age 25-25, BMI 18, height 58, partners 0 → very small', () => {
    const r = calcCore({
      ageMin: 25, ageMax: 25,
      bmi: 18, height: 58, partners: 0, tattoos: 0,
      kids: 'none', single: true, smoke: true, drugs: true, straight: true,
    });
    assert.ok(r.pct < 0.1, `extreme pct = ${r.pct.toFixed(4)}%`);
  });
});

// ---------------------------------------------------------------------------
// Children options
// ---------------------------------------------------------------------------
describe('children filter', () => {
  it('kids=none uses age-adjusted share', () => {
    const r = calcCore({ ...DEFAULT_INPUT, kids: 'none' });
    // age 25-35 → childlessShare(30) ≈ 0.42, so pool should shrink
    assert.ok(r.pct < calcCore({ ...DEFAULT_INPUT, kids: 'any' }).pct,
      'none should be smaller than any');
  });
  it('kids=one uses static share', () => {
    const r = calcCore({ ...DEFAULT_INPUT, kids: 'one' });
    assert.ok(r.pct < calcCore({ ...DEFAULT_INPUT, kids: 'any' }).pct);
  });
  it('kids=threeplus uses static share', () => {
    const r = calcCore({ ...DEFAULT_INPUT, kids: 'threeplus' });
    assert.ok(r.pct < calcCore({ ...DEFAULT_INPUT, kids: 'any' }).pct);
  });
  it('kids=none at age 18-24 uses higher childless share → larger pool', () => {
    const young = calcCore({ ...DEFAULT_INPUT, ageMin: 18, ageMax: 24, kids: 'none' });
    const old = calcCore({ ...DEFAULT_INPUT, ageMin: 40, ageMax: 44, kids: 'none' });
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
  it('young + kids=none triggers childless warning', () => {
    const r = calcCore({ ...DEFAULT_INPUT, ageMin: 25, ageMax: 29, kids: 'none' });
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
    const r = calcCore({ ...DEFAULT_INPUT, ageMin: 50, ageMax: 60, kids: 'any', partners: 15 });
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
// STD filter (age-conditioned)
// ---------------------------------------------------------------------------
describe('STD filter', () => {
  it('combined active filter reduces pool', () => {
    const none = calcCore({ ...DEFAULT_INPUT, stdType: 'none' });
    const active = calcCore({ ...DEFAULT_INPUT, stdType: 'combined', stdWindow: 'active' });
    assert.ok(none.pct > active.pct,
      `none(${none.pct.toFixed(2)}%) should be > active(${active.pct.toFixed(2)}%)`);
  });
  it('lifetime exposure excludes more than active', () => {
    const active = calcCore({ ...DEFAULT_INPUT, stdType: 'hpv', stdWindow: 'active' });
    const lifetime = calcCore({ ...DEFAULT_INPUT, stdType: 'hpv', stdWindow: 'lifetime' });
    assert.ok(active.pct > lifetime.pct,
      `active(${active.pct.toFixed(2)}%) should be > lifetime(${lifetime.pct.toFixed(2)}%)`);
  });
  it('stdType=none adds no STD factor', () => {
    const r = calcCore({ ...DEFAULT_INPUT, stdType: 'none' });
    const has = r.factors.some(f => f[0].includes('STD'));
    assert.ok(!has, 'no STD factor when stdType=none');
  });
  it('stdType=combined appears in factor labels', () => {
    const r = calcCore({ ...DEFAULT_INPUT, stdType: 'combined', stdWindow: 'lifetime' });
    const f = r.factors.find(f => f[0].includes('STD'));
    assert.ok(f, 'STD-free factor should exist');
    assert.ok(f[0].includes('combined'));
    assert.ok(f[0].includes('lifetime'));
  });
  it('hiv has very small effect (low prevalence)', () => {
    const none = calcCore({ ...DEFAULT_INPUT, stdType: 'none' });
    const hiv = calcCore({ ...DEFAULT_INPUT, stdType: 'hiv', stdWindow: 'active' });
    const diff = none.pct - hiv.pct;
    assert.ok(diff < 0.1, `HIV diff ${diff.toFixed(3)}% should be tiny`);
  });
  it('stdPrevalence is age-sensitive for chlamydia', () => {
    const young = calcCore({ ...DEFAULT_INPUT, ageMin: 18, ageMax: 22, stdType: 'chlamydia', stdWindow: 'active' });
    const older = calcCore({ ...DEFAULT_INPUT, ageMin: 35, ageMax: 45, stdType: 'chlamydia', stdWindow: 'active' });
    // young should have MORE chlamydia → LESS remaining pool
    assert.ok(young.pct < older.pct,
      `young(${young.pct.toFixed(2)}%) should be < older(${older.pct.toFixed(2)}%)`);
  });
});
