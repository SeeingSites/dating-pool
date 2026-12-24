// Single source of truth for the Dating Pool calculator.
// Pure, DOM-free functions: index.html imports this module directly, and the
// test suite in tests/ exercises exactly the code the page runs.

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function erf(x) {
  const s = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741,
        a4 = -1.453152027, a5 = 1.061405429;
  return s * (1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x));
}

export function normCDF(x, mean, sd) {
  return 0.5 * (1 + erf((x - mean) / (sd * Math.SQRT2)));
}

// ---------------------------------------------------------------------------
// Age distribution — Census/ACS-style 2022 female population 18–65, millions.
// Reference: U.S. Census Bureau, ACS 2022 Table B01001 (female).
// ---------------------------------------------------------------------------
const AGE_BINS = [
  [18, 19, 4.2],
  [20, 24, 11.1],
  [25, 29, 11.0],
  [30, 34, 10.9],
  [35, 39, 10.7],
  [40, 44, 10.5],
  [45, 49, 10.3],
  [50, 54, 10.3],
  [55, 59, 10.7],
  [60, 64, 10.9],
  [65, 65, 2.2],
];
const AGE_TOTAL = AGE_BINS.reduce((s, [, , w]) => s + w, 0); // ≈ 102.8

export const POP_BASE_MILLIONS = 102.8;

export function ageShare(lo, hi) {
  let share = 0;
  for (const [bLo, bHi, w] of AGE_BINS) {
    const overlap = Math.max(0, Math.min(hi, bHi) - Math.max(lo, bLo) + 1);
    const binWidth = bHi - bLo + 1;
    if (overlap > 0) share += (overlap / binWidth) * (w / AGE_TOTAL);
  }
  return clamp(share, 0, 1);
}

// ---------------------------------------------------------------------------
// Childlessness by age — CPS/NCHS-style marginals.
// Reference: CDC NCHS Vital Statistics, Fertility Table 1; CPS 2022.
// Childless share at age X among women of that age.
// ---------------------------------------------------------------------------
export function childlessShare(age) {
  const pts = [
    [18, 0.87], [25, 0.66], [30, 0.42],
    [35, 0.27], [40, 0.18], [50, 0.15], [65, 0.14],
  ];
  if (age <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (age <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return y0 + (y1 - y0) * ((age - x0) / (x1 - x0));
    }
  }
  return pts[pts.length - 1][1];
}

// ---------------------------------------------------------------------------
// BMI — Normal distribution, mean 30.5, sd 6.5.
// Reference: NHANES 2017-2020 (pre-pandemic), adult women mean BMI ≈ 29.6–30.5.
// Clamped to [0.03, 0.97] to hide tails.
// ---------------------------------------------------------------------------
export function bmiShare(max) {
  return Math.max(0.03, Math.min(0.97, normCDF(max, 30.5, 6.5)));
}

// ---------------------------------------------------------------------------
// Height — Normal distribution, mean 64 in, sd 2.7 in.
// Reference: CDC/NHANES 2015-2018, adult women mean ≈ 63.8 in, sd ≈ 2.8 in.
// Clamped to [0.02, 0.99].
// ---------------------------------------------------------------------------
export function heightShare(maxInches) {
  return Math.max(0.02, Math.min(0.99, normCDF(maxInches, 64.0, 2.7)));
}

// ---------------------------------------------------------------------------
// Lifetime sexual partners — age-conditioned, interpolated between
// NSFG-anchored profiles at ages 22 / 35 / 55.
// Reference: CDC NSFG 2015-2019 Table 1.
// Mid profile anchors: women 25–44 mean ≈ 4 partners; ~10% report 15+.
// Editorial interpolation, not directly sourced. Limits between two anchors are
// interpolated; past 15 the remaining share thins out as a power law, so a limit
// of 100 leaves out about 1% of women rather than everyone with 15 or more.
// ---------------------------------------------------------------------------
const PARTNER_TAIL = 1.5;
export function partnerShare(max, ageMid) {
  const T = [1, 2, 3, 4, 5, 7, 10, 15];
  const YOUNG = [0.12, 0.28, 0.44, 0.57, 0.67, 0.80, 0.90, 0.96];
  const MID   = [0.17, 0.30, 0.43, 0.52, 0.61, 0.72, 0.84, 0.90];
  const OLD   = [0.08, 0.16, 0.26, 0.35, 0.44, 0.58, 0.72, 0.84];
  const ZERO  = { young: 0.05, mid: 0.07, old: 0.03 };

  const t = clamp((ageMid - 22) / (55 - 22), 0, 1);
  let shares;
  if (t <= 0.5) {
    const u = t * 2;
    shares = YOUNG.map((v, i) => v + (MID[i] - v) * u);
  } else {
    const u = (t - 0.5) * 2;
    shares = MID.map((v, i) => v + (OLD[i] - v) * u);
  }
  const zeroShare = t <= 0.5
    ? ZERO.young + (ZERO.mid - ZERO.young) * t * 2
    : ZERO.mid + (ZERO.old - ZERO.mid) * (t - 0.5) * 2;

  if (max < T[0]) return zeroShare;
  const last = T.length - 1;
  if (max >= T[last]) return 1 - (1 - shares[last]) * (T[last] / max) ** PARTNER_TAIL;
  const i = T.findIndex((anchor) => anchor > max);
  return shares[i - 1] + (shares[i] - shares[i - 1]) * ((max - T[i - 1]) / (T[i] - T[i - 1]));
}

// ---------------------------------------------------------------------------
// Tattoo body-surface coverage — editorial step function.
// Reference: Pew Research Center 2023 (~38% of U.S. women have ≥1 tattoo).
// No survey measures % body surface; steps are editorial.
// ---------------------------------------------------------------------------
export function tattooShare(maxPct) {
  if (maxPct <= 0)  return 0.62;
  if (maxPct <= 2)  return 0.78;
  if (maxPct <= 5)  return 0.88;
  if (maxPct <= 10) return 0.94;
  if (maxPct <= 20) return 0.97;
  if (maxPct <= 30) return 0.985;
  return 0.995;
}

/* ---------- STD prevalence — age-conditioned from CDC/NHANES ---------- */
export function stdPrevalence(ageMid, type, window) {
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

// The top of each slider means "no limit": nobody is left out.
export const NO_LIMIT = { bmi: 99, height: 99, partners: 999, tattoos: 100 };

/**
 * @param {object} input
 * @param {number} input.ageMin        18–65
 * @param {number} input.ageMax        18–65, ≥ ageMin
 * @param {number} input.bmi           18–99 (99 = no limit)
 * @param {number} input.height        58–99 (inches; 99 = no limit)
 * @param {number} input.partners      0–999 (999 = no limit)
 * @param {number} input.tattoos       0–100 (%; 100 = no limit)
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
  // Population data (and POP_BASE_MILLIONS) covers ages 18–65 only; ages
  // past 65 would silently count as zero women ("less than 1 in a billion").
  const lo  = clamp(input.ageMin, 18, 65);
  const hi  = clamp(Math.max(input.ageMax, lo), 18, 65);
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
  q = bmi >= NO_LIMIT.bmi ? 1 : bmiShare(bmi);
  p *= q;
  factors.push([q === 1 ? 'BMI: no limit' : `BMI ≤ ${bmi} (est.)`, q]);

  // Height
  q = hgt >= NO_LIMIT.height ? 1 : heightShare(hgt);
  p *= q;
  factors.push([q === 1 ? 'Height: no limit' : `Height ≤ ${hgt} in (est.)`, q]);

  // STD prevalence — age-conditioned
  if (stdActive) {
    q = 1 - stdPrevalence(mid, 'combined', 'active');
    p *= q;
    factors.push(['Exclude current active STD infection (est.)', q]);
  }

  // Partners
  q = part >= NO_LIMIT.partners ? 1 : partnerShare(part, mid);
  p *= q;
  factors.push([q === 1 ? 'Lifetime partners: no limit' : `Lifetime partners ≤ ${part} (est., age-adjusted)`, q]);

  // Tattoo coverage
  q = tat >= NO_LIMIT.tattoos ? 1 : tattooShare(tat);
  p *= q;
  factors.push([q === 1 ? 'Tattoo coverage: no limit' : `Tattoo coverage ≤ ${tat}% (est.)`, q]);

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
    warnings.push('Women who don’t smoke are also less likely to use drugs, so the two overlap; the true pool is likely larger.');
  if (input.smoke && input.drugs && excludeChildren && mid < 34)
    warnings.push('Multiple correlated lifestyle + life-course filters are active; results may underestimate the pool substantially.');

  if (!Number.isFinite(p) || p < 0) {
    return { valid: false, pct: NaN, ratio: '', pop: 0, p: NaN, factors, warnings };
  }

  const pct = p * 100;
  const pop = POP_BASE_MILLIONS * 1e6 * p;
  const ratio = p > 0
    ? `About 1 in ${Math.max(1, Math.round(1 / p)).toLocaleString("en-US")} women`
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
  stdActive: false,
  excludeChildren: false,
  excludeSexWork: false,
  single: true,
  smoke: false,
  drugs: false,
  straight: true,
};

// Display formatting used by index.html (kept here so it is unit-tested).
export function formatResult(result) {
  if (!result.valid) {
    return { pctText: '—', ratioText: 'Invalid input', populationText: '', fillWidth: '0%' };
  }
  const { pct, pop } = result;
  const pctText =
    pct < 0.01 ? pct.toFixed(3) + '%' :
    pct < 1    ? pct.toFixed(2) + '%' :
                 pct.toFixed(1) + '%';
  return {
    pctText,
    ratioText: result.ratio,
    populationText: 'Estimated U.S. women (18–65) matching: ' + Math.round(pop).toLocaleString("en-US"),
    // Bar: 50% fills the bar (visual only)
    fillWidth: Math.min(100, Math.max(0, pct * 2)) + '%',
  };
}
