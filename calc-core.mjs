// DOM-free calc() — accepts a flat input object, returns structured results.
// Mirrors the logic in index.html calc() exactly.

import {
  clamp,
  ageShare,
  bmiShare,
  heightShare,
  partnerShare,
  childlessShare,
  tattooShare,
  POP_BASE_MILLIONS,
} from './functions.mjs';

/**
 * @param {object} input
 * @param {number} input.ageMin        18–65
 * @param {number} input.ageMax        18–65, ≥ ageMin
 * @param {number} input.bmi           18–45
 * @param {number} input.height        58–78 (inches)
 * @param {number} input.partners      0–30
 * @param {number} input.tattoos       0–100 (%)
 * @param {boolean} input.stdActive         "Exclude current active STD infection" checkbox
 * @param {boolean} input.excludeChildren   "Exclude women with children" checkbox
 * @param {boolean} input.excludeSexWork    "Exclude sex workers / OnlyFans creators" checkbox
 * @param {boolean} input.single            "Not currently married" checkbox
 * @param {boolean} input.smoke             "Exclude smokers" checkbox
 * @param {boolean} input.drugs             "Exclude drug users" checkbox
 * @param {boolean} input.straight          "Heterosexual" checkbox
 * @returns {{ pct, ratio, pop, p, factors, warnings, valid }}
 */
export function calcCore(input) {
  const lo  = clamp(input.ageMin, 18, 99);
  const hi  = clamp(Math.max(input.ageMax, lo), 18, 99);
  const mid = (lo + hi) / 2;

  const bmi   = clamp(input.bmi, 18, 99);
  const hgt   = clamp(input.height, 58, 99);
  const part  = clamp(input.partners, 0, 999);
  const tat   = clamp(input.tattoos, 0, 100);
  const stdActive = input.stdActive || false;
  const excludeChildren = input.excludeChildren || false;
  const excludeSexWork = input.excludeSexWork || false;

  const factors = [];
  const warnings = [];
  let p = 1;

  // Age
  let q = ageShare(lo, hi);
  p *= q;
  factors.push([`Age ${lo}–${hi}`, q]);

  // BMI
  q = bmiShare(bmi);
  p *= q;
  factors.push([`BMI ≤ ${bmi} (est.)`, q]);

  // Height
  q = heightShare(hgt);
  p *= q;
  factors.push([`Height ≤ ${hgt} in (est.)`, q]);

  // STD prevalence — age-conditioned
  if (stdActive) {
    q = 1 - stdPrevalence(mid, 'combined', 'active');
    p *= q;
    factors.push(['Exclude current active STD infection (est.)', q]);
  }

  // Partners
  q = partnerShare(part, mid);
  p *= q;
  factors.push([`Lifetime partners ≤ ${part} (est., age-adjusted)`, q]);

  // Tattoo coverage
  q = tattooShare(tat);
  p *= q;
  factors.push([`Tattoo coverage ≤ ${tat}% (est.)`, q]);

  // Children
  if (excludeChildren) {
    q = childlessShare(mid);
    p *= q;
    factors.push(['No children (age-adjusted, est.)', q]);
  }

  // Not currently married
  if (input.single) {
    q = 0.50;
    p *= q;
    factors.push(['Not currently married (proxy, est.)', q]);
  }

  // Non-smoker
  if (input.smoke) {
    q = 0.88;
    p *= q;
    factors.push(['Non-smoker (est., ~88%)', q]);
  }

  // No current illicit drugs
  if (input.drugs) {
    q = 0.85;
    p *= q;
    factors.push(['No current illicit drug use (est., ~85%)', q]);
  }

  // Primarily opposite-sex attracted
  if (input.straight) {
    q = 0.92;
    p *= q;
    factors.push(['Primarily opposite-sex attracted (est.)', q]);
  }

  // Exclude sex workers / OnlyFans creators (editorial age-conditioned estimate)
  // Sources: CDC 2022 (1.5% of women 15-44 sold sex in past year; 68% of female sex workers aged 18-25);
  // Fondation Scelles (1-2M sex workers = 0.8-1.5% of female population);
  // OnlyFans 2026 census: ~1.1M US female creators (~0.8% of women 18-65).
  // Combined estimate peaks at ~3.5% for 18-25, tapering sharply with age.
  if (excludeSexWork) {
    let swRate;
    if (mid <= 25) swRate = 0.035;
    else if (mid <= 30) swRate = 0.025;
    else if (mid <= 35) swRate = 0.015;
    else if (mid <= 45) swRate = 0.010;
    else if (mid <= 55) swRate = 0.005;
    else swRate = 0.003;
    q = 1 - swRate;
    p *= q;
    factors.push(['No sex work / OnlyFans (editorial est.)', q]);
  }

  // Correlation warnings
  if (excludeChildren && mid < 34)
    warnings.push('Younger women are far more likely to be childless; these criteria overlap heavily.');
  if (input.single && hi <= 38)
    warnings.push('Unmarried / never-married share drops steeply with age; the true pool is likely larger.');
  if (part <= 3 && mid < 32)
    warnings.push('Younger women have had fewer years to accumulate partners; the true pool is likely larger.');
  if (input.smoke && input.drugs)
    warnings.push('Smoking and drug use are positively correlated; true combined share is likely lower than the product of marginals.');
  if (input.smoke && input.drugs && excludeChildren && mid < 34)
    warnings.push('Multiple correlated lifestyle + life-course filters are active; results may underestimate the pool substantially.');

  if (!Number.isFinite(p) || p < 0) {
    return { valid: false, pct: NaN, ratio: '', pop: 0, p: NaN, factors, warnings };
  }

  const pct = p * 100;
  const pop = POP_BASE_MILLIONS * 1e6 * p;
  const ratio = p > 0
    ? `About 1 in ${Math.max(1, Math.round(1 / p)).toLocaleString()} women`
    : 'Less than 1 in a billion';

  return { valid: true, pct, ratio, pop, p, factors, warnings };
}

// Default input values matching the HTML form defaults
/* ---------- STD prevalence — age-conditioned from CDC/NHANES ---------- */
function stdPrevalence(ageMid, type, window) {
  const DATA = {
    combined:  { pts: [[18,0.15,0.28],[25,0.13,0.22],[35,0.08,0.25],[45,0.05,0.30],[60,0.03,0.35]] },
    chlamydia: { pts: [[18,0.045,0.06],[25,0.035,0.05],[35,0.010,0.02],[45,0.004,0.008],[60,0.001,0.003]] },
    hpv:       { pts: [[18,0.08,0.55],[25,0.05,0.45],[35,0.02,0.30],[45,0.01,0.20],[60,0.005,0.12]] },
    herpes:    { pts: [[18,0.02,0.06],[25,0.04,0.12],[35,0.06,0.22],[45,0.05,0.30],[60,0.04,0.38]] },
    gonorrhea: { pts: [[18,0.012,0.02],[25,0.008,0.015],[35,0.002,0.005],[45,0.001,0.002],[60,0.0005,0.001]] },
    syphilis:  { pts: [[18,0.001,0.002],[25,0.002,0.004],[35,0.002,0.005],[45,0.001,0.003],[60,0.001,0.002]] },
    hiv:       { pts: [[18,0.0003,0.001],[25,0.0004,0.002],[35,0.0005,0.003],[45,0.0004,0.003],[60,0.0003,0.002]] },
  };
  const d = DATA[type];
  if (!d) return 0;
  const pts = d.pts;
  const col = window === 'lifetime' ? 2 : 1;
  if (ageMid <= pts[0][0]) return pts[0][col];
  for (let i = 1; i < pts.length; i++) {
    if (ageMid <= pts[i][0]) {
      const x0 = pts[i - 1][0], y0 = pts[i - 1][col];
      const x1 = pts[i][0],     y1 = pts[i][col];
      return y0 + (y1 - y0) * ((ageMid - x0) / (x1 - x0));
    }
  }
  return pts[pts.length - 1][col];
}

export const DEFAULT_INPUT = {
  ageMin: 25,
  ageMax: 35,
  bmi: 27,
  height: 72,
  partners: 5,
  tattoos: 10,
  stdActive: false,
  excludeChildren: false,
  excludeSexWork: false,
  single: true,
  smoke: false,
  drugs: false,
  straight: true,
};
