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
 * @param {'any'|'none'|'one'|'two'|'threeplus'} input.kids
 * @param {boolean} input.single       "Not currently married" checkbox
 * @param {boolean} input.smoke        "Exclude smokers" checkbox
 * @param {boolean} input.drugs        "Exclude drug users" checkbox
 * @param {boolean} input.straight     "Heterosexual" checkbox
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
  const stdP  = clamp(input.stdPrev ?? 13, 0, 100);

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

  // STD prevalence (CDC: ~13% combined prevalence among women 18–44)
  q = (100 - stdP) / 100;
  p *= q;
  factors.push([`STD-free (est., ~${100 - stdP}%)`, q]);

  // Partners
  q = partnerShare(part, mid);
  p *= q;
  factors.push([`Lifetime partners ≤ ${part} (est., age-adjusted)`, q]);

  // Tattoo coverage
  q = tattooShare(tat);
  p *= q;
  factors.push([`Tattoo coverage ≤ ${tat}% (est.)`, q]);

  // Children
  const kids = input.kids;
  if (kids === 'none') {
    q = childlessShare(mid);
    p *= q;
    factors.push(['No children (age-adjusted, est.)', q]);
  } else if (kids !== 'any') {
    q = kids === 'one' ? 0.16 : kids === 'two' ? 0.24 : 0.17;
    p *= q;
    factors.push([`Children: ${kids} (est., not age-adjusted)`, q]);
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

  // Correlation warnings
  if (kids === 'none' && mid < 34)
    warnings.push('Younger women are far more likely to be childless; these criteria overlap heavily.');
  if (input.single && hi <= 38)
    warnings.push('Unmarried / never-married share drops steeply with age; the true pool is likely larger.');
  if (part <= 3 && mid < 32)
    warnings.push('Younger women have had fewer years to accumulate partners; the true pool is likely larger.');
  if (input.smoke && input.drugs)
    warnings.push('Smoking and drug use are positively correlated; true combined share is likely lower than the product of marginals.');
  if (input.smoke && input.drugs && kids === 'none' && mid < 34)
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
export const DEFAULT_INPUT = {
  ageMin: 25,
  ageMax: 35,
  bmi: 27,
  height: 72,
  partners: 5,
  tattoos: 10,
  stdPrev: 13,
  kids: 'any',
  single: true,
  smoke: false,
  drugs: false,
  straight: true,
};
