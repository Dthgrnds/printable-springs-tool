// Units. Internally: mm, N, N/mm, MPa, °C. Display conversions only here.
export const G = 9.80665; // m/s², standard gravity (kg on a scale → N)

export const RATE_UNITS = {
  "N/mm": { factor: 1, digits: 2 },
  "kgf/mm": { factor: 1 / G, digits: 3 },
  "lbf/in": { factor: 25.4 / 4.4482216152605, digits: 1 },
};
export const FORCE_UNITS = {
  N: { factor: 1, digits: 1 },
  kgf: { factor: 1 / G, digits: 2 },
  lbf: { factor: 1 / 4.4482216152605, digits: 1 },
};

export const rateTo = (kNmm, unit) => kNmm * RATE_UNITS[unit].factor;
export const rateFrom = (v, unit) => v / RATE_UNITS[unit].factor;
export const kgToN = (kg) => kg * G;

export function fmt(v, digits = 2) {
  if (!Number.isFinite(v)) return "–";
  return (+v.toFixed(digits)).toString();
}
