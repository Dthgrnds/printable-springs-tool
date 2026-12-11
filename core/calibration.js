// Simple coupon calibration (first cut of Phase 3).
//
// Per coupon: a few (load kg, compression mm) readings → measured rate by a
// least-squares line through the origin, k = Σ F·x / Σ x² with F = kg·g.
// Per set: the ratio measured/predicted for each coupon; their geometric
// mean is the correction factor (this fits the model's constant C only;
// the exponent n is reported, not changed). With two or more coupons of
// different values, the measured exponent is the slope of log k against log
// value, compared with the model's slope over the same values.
import { G } from "./units.js";

export function fitRate(points) {
  const pts = points.filter((p) => Number.isFinite(p.kg) && Number.isFinite(p.mm) && p.mm > 0 && p.kg > 0);
  if (!pts.length) return null;
  let fx = 0, xx = 0;
  for (const p of pts) { fx += p.kg * G * p.mm; xx += p.mm * p.mm; }
  return { k: fx / xx, n: pts.length };
}

const slope = (xs, ys) => {
  const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  return sxx > 0 ? sxy / sxx : null;
};

// rows: [{ value, kPred, kMeas }] (kMeas may be null).
export function couponCorrection(rows) {
  const ok = rows.filter((r) => r.kMeas > 0 && r.kPred > 0);
  if (!ok.length) return null;
  const logs = ok.map((r) => Math.log(r.kMeas / r.kPred));
  const mean = logs.reduce((a, b) => a + b) / logs.length;
  const sd = logs.length > 1 ? Math.sqrt(logs.reduce((a, b) => a + (b - mean) ** 2, 0) / (logs.length - 1)) : null;
  // Band after correction: 2σ of the log ratios, at least ±15 %; ±30 % from a single coupon.
  const band = sd == null ? 0.3 : Math.min(0.5, Math.max(0.15, Math.exp(2 * sd) - 1));
  const distinct = new Set(ok.map((r) => r.value)).size >= 2;
  const lx = ok.map((r) => Math.log(r.value));
  return {
    factor: Math.exp(mean), n: ok.length, sdLog: sd, band,
    residuals: ok.map((r, i) => ({ value: r.value, ratio: Math.exp(logs[i] - mean) })),
    nMeasured: distinct ? slope(lx, ok.map((r) => Math.log(r.kMeas))) : null,
    nModel: distinct ? slope(lx, ok.map((r) => Math.log(r.kPred))) : null,
  };
}
