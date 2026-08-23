// Pure statistical functions extracted from index.html for testability.
// These are duplicated from the HTML; keep both copies in sync.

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
// BMI — Normal distribution, mean 30.5, sd 6.5 (baseline).
// Reference: NHANES 2017-2020 (pre-pandemic), adult women mean BMI ≈ 29.6–30.5.
// Clamped to [0.03, 0.97] to hide tails.
// sdFactor scales the spread: 1.0 = NHANES baseline.
// ---------------------------------------------------------------------------
export function bmiShare(max, sdFactor = 1) {
  const sd = 6.5 * sdFactor;
  return Math.max(0.03, Math.min(0.97, normCDF(max, 30.5, sd)));
}

// ---------------------------------------------------------------------------
// Height — Normal distribution, mean 64 in, sd 2.7 in (baseline).
// Reference: CDC/NHANES 2015-2018, adult women mean ≈ 63.8 in, sd ≈ 2.8 in.
// Clamped to [0.02, 0.99].
// sdFactor scales the spread: 1.0 = NHANES baseline.
// ---------------------------------------------------------------------------
export function heightShare(maxInches, sdFactor = 1) {
  const sd = 2.7 * sdFactor;
  return Math.max(0.02, Math.min(0.99, normCDF(maxInches, 64.0, sd)));
}

// ---------------------------------------------------------------------------
// Lifetime sexual partners — age-conditioned, interpolated between
// NSFG-anchored profiles at ages 22 / 35 / 55.
// Reference: CDC NSFG 2015-2019 Table 1.
// Mid profile anchors: women 25–44 mean ≈ 4 partners; ~10% report 15+.
// Editorial interpolation, not directly sourced.
// ---------------------------------------------------------------------------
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

  let idx = -1;
  for (let i = 0; i < T.length; i++) {
    if (T[i] <= max) idx = i;
  }
  return idx === -1 ? zeroShare : shares[idx];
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
