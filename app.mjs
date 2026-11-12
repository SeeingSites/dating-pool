// DOM wiring for the calculator. All math lives in calc-core.mjs.
import { calcCore, formatResult } from './calc-core.mjs';

const $ = id => document.getElementById(id);

/* ---------- helpers ---------- */
function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/* Single sanitization choke point: coerce the number field against its
   paired range's bounds, snap to step, and write both back. All reads in
   calc() must go through this so junk input can never reach output. */
function readNum(id, rangeId) {
  const r = $(rangeId), n = $(id);
  const min = +r.min, max = +r.max, step = +r.step || 1;
  let v = +n.value;
  if (!Number.isFinite(v)) v = +r.value;
  v = clamp(v, min, max);
  v = Math.round(v / step) * step;
  n.value = v;
  r.value = v;
  return v;
}

function bindRange(rangeId, numId, opts = {}) {
  const r = $(rangeId), n = $(numId);
  const min = +r.min, max = +r.max, step = +r.step || 1;

  const syncFromRange = () => {
    n.value = r.value;
    if (opts.onChange) opts.onChange();
  };
  const syncFromNum = () => {
    let v = +n.value;
    if (isNaN(v)) v = +r.value;
    v = clamp(v, min, max);
    // snap to step
    v = Math.round(v / step) * step;
    n.value = v;
    r.value = v;
    if (opts.onChange) opts.onChange();
  };

  r.addEventListener('input', syncFromRange);
  n.addEventListener('change', syncFromNum);
  n.addEventListener('blur', syncFromNum);
}

/* Enforce ageMin ≤ ageMax */
function enforceAgeOrder(changed) {
  let lo = +$('ageMin').value;
  let hi = +$('ageMax').value;
  if (lo > hi) {
    if (changed === 'min') {
      hi = lo;
      $('ageMax').value = hi;
      $('ageMaxVal').value = hi;
    } else {
      lo = hi;
      $('ageMin').value = lo;
      $('ageMinVal').value = lo;
    }
  }
}

/* ---------- main calculation ---------- */
function calc() {
  enforceAgeOrder();

  // Sanitize every numeric input through a single choke point.
  const input = {
    ageMin:   readNum('ageMinVal', 'ageMin'),
    ageMax:   readNum('ageMaxVal', 'ageMax'),
    bmi:      readNum('bmi',       'bmi'),
    height:   readNum('height',    'height'),
    partners: readNum('partners',  'partners'),
    tattoos:  readNum('tattoos',   'tattoos'),
    stdActive:       $('stdActive').checked,
    excludeChildren: $('excludeChildren').checked,
    excludeSexWork:  $('excludeSexWork').checked,
    single:          $('single').checked,
    smoke:           $('smoke').checked,
    drugs:           $('drugs').checked,
    straight:        $('straight').checked,
  };

  const result = calcCore(input);
  const view = formatResult(result);

  $('pct').textContent = view.pctText;
  $('ratio').textContent = view.ratioText;
  $('population').textContent = view.populationText;
  $('fill').style.width = view.fillWidth;

  const bd = $('breakdown');
  const wl = $('warnings');
  bd.textContent = '';
  wl.textContent = '';
  if (!result.valid) return;

  // Breakdown — DOM-safe (no innerHTML)
  for (const [label, share] of result.factors) {
    const row = document.createElement('div');
    row.className = 'row';
    const sLabel = document.createElement('span');
    sLabel.textContent = label;
    const sVal = document.createElement('strong');
    sVal.textContent = (share * 100).toFixed(1) + '%';
    row.append(sLabel, sVal);
    bd.appendChild(row);
  }

  // Warnings — DOM-safe
  for (const msg of result.warnings) {
    const li = document.createElement('li');
    li.textContent = msg;
    wl.appendChild(li);
  }
}

/* ---------- wire everything up ---------- */
bindRange('ageMin', 'ageMinVal', {
  onChange() { enforceAgeOrder('min'); calc(); }
});
bindRange('ageMax', 'ageMaxVal', {
  onChange() { enforceAgeOrder('max'); calc(); }
});
bindRange('bmi', 'bmiVal', { onChange: calc });
bindRange('height', 'heightVal', { onChange: calc });
bindRange('partners', 'partnersVal', { onChange: calc });
bindRange('tattoos', 'tattoosVal', { onChange: calc });
for (const id of ['stdActive', 'excludeChildren', 'excludeSexWork', 'single', 'smoke', 'drugs', 'straight']) {
  $(id).addEventListener('change', calc);
}

// Form submit (CSP-safe, no inline handlers)
$('criteria').addEventListener('submit', function (e) {
  e.preventDefault();
  calc();
});

// Initial run
calc();

// Offline support: cache the site so it works with no connection after one visit.
// Skipped inside a native app shell (no service workers there).
if ('serviceWorker' in navigator && window.isSecureContext && !window.Capacitor) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
