// Lattice-spring lab — page logic. Math and geometry live in window.Core.
(() => {
"use strict";
const C = window.Core, TXT = window.CONTENT, PRESETS = window.PRESETS, MATERIALS = window.MATERIALS.materials;
const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : String(k));
  return e;
};

// ---- text -------------------------------------------------------------------
const num = (v) => (typeof v === "number" ? C.fmt(v, Math.abs(v) >= 10 ? 1 : 2) : v);
function t(key, values) {
  let s = TXT[key];
  if (s === undefined) { console.warn("missing text", key); return key; }
  if (typeof s !== "string") s = s.name;
  return values ? s.replace(/\{(\w+)\}/g, (_, k) => num(values[k])) : s;
}
const info = (key) => (typeof TXT[key] === "object" ? TXT[key] : { name: t(key), unit: "", short: "" });
document.querySelectorAll("[data-t]").forEach((e) => (e.textContent = t(e.dataset.t)));
$("title").textContent = t("app.title");
$("tagline").textContent = t("app.tagline");
$("safety").textContent = t("app.safety");
{
  const [pre, post] = TXT["app.credit"].split("{user}");
  $("credit").replaceChildren(pre, el("a", { href: "https://www.reddit.com/user/dyebhai/", target: "_blank", rel: "noopener" }, "u/dyebhai"), post);
}

// ---- state ------------------------------------------------------------------
const LS_SPEC = "lsl.spec.v2", LS_PRINTER = "lsl.printer.v1";
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v || d; } catch { return d; } };
let spec = load(LS_SPEC, null) || structuredClone(PRESETS[0] || C.defaultSpec());
let printer = { ...C.DEFAULT_PRINTER, ...load(LS_PRINTER, {}) };
const save = () => { try { localStorage.setItem(LS_SPEC, JSON.stringify(spec)); localStorage.setItem(LS_PRINTER, JSON.stringify(printer)); } catch { /* private mode */ } };
const SEG_COLORS = ["#c8611d", "#257de0", "#2f8f5b", "#9b4dca", "#c0392b", "#7f8c1d"];

function sanitize(s) {
  const out = { ...C.defaultSpec(), ...s };
  out.segments = (s.segments || []).map((g) => {
    const type = C.TYPES[g.type] ? g.type : "infill:gyroid";
    return { ...C.newSegment(type), ...g, type, params: { ...C.defaultParams(type), ...(g.params || {}) } };
  });
  if (!out.segments.length) out.segments = [C.newSegment()];
  return out;
}
spec = sanitize(spec);

// ---- inputs -----------------------------------------------------------------
// A labelled number input bound to obj[prop]. Text from content key.
function numRow(key, obj, prop, opts = {}) {
  const it = info(key);
  const inp = el("input", { type: "number", step: opts.step ?? "any", min: opts.min, max: opts.max, value: obj[prop], "aria-label": it.name });
  inp.addEventListener("input", () => {
    const v = Number(inp.value);
    const bad = inp.value === "" || !Number.isFinite(v) || (opts.min != null && v < opts.min) || (opts.max != null && v > opts.max) || (opts.int && !Number.isInteger(v));
    inp.setAttribute("aria-invalid", bad ? "true" : "false");
    if (bad) return;
    obj[prop] = v; changed();
  });
  return el("div", { class: "row" },
    el("label", { title: it.short }, it.name, it.unit ? el("span", { class: "unit" }, it.unit) : null, opts.showShort ? el("small", {}, it.short) : null),
    inp);
}
function checkRow(key, obj, prop) {
  const it = info(key);
  const inp = el("input", { type: "checkbox", id: "chk-" + prop });
  inp.checked = !!obj[prop];
  inp.addEventListener("change", () => { obj[prop] = inp.checked; changed(); });
  return el("div", { class: "check" }, inp, el("label", { for: "chk-" + prop }, el("b", {}, it.name), el("small", {}, it.short)));
}

function renderSpring() {
  $("springPanel").replaceChildren(
    el("h2", {}, t("section.spring")),
    numRow("param.D_o", spec, "D_o", { min: 4, max: 400, showShort: true }),
    checkRow("param.guided", spec, "guided"),
    checkRow("param.interlock", spec, "interlock"),
    materialRow(),
  );
}
function materialRow() {
  const it = info("param.material");
  const sel = el("select", { "aria-label": it.name }, ...MATERIALS.map((m) => el("option", { value: m.id, selected: m.id === spec.material }, m.name)));
  const box = el("div", { class: "col", style: "gap:8px" });
  const fill = () => {
    const m = MATERIALS.find((x) => x.id === spec.material) || MATERIALS[0];
    box.replaceChildren(...[
      el("label", { title: it.short }, el("b", { style: "font-weight:500" }, it.name), el("small", { class: "note" }, it.short)), sel,
      m.fromShore ? numRow("param.shoreA", spec, "shoreA", { min: 20, max: 98 }) : null,
      el("small", { class: "note", id: "matSource" })].filter(Boolean));
  };
  sel.addEventListener("change", () => { spec.material = sel.value; fill(); changed(); });
  fill();
  return box;
}
function renderPrinter() {
  $("printerPanel").replaceChildren(
    el("h2", {}, t("section.printer")),
    numRow("param.nozzle", printer, "nozzle", { min: 0.1, max: 2 }),
    numRow("param.lineWidth", printer, "lineWidth", { min: 0.1, max: 3 }),
    numRow("param.layer", printer, "layer", { min: 0.04, max: 1.5 }),
    numRow("param.overhangLimit", printer, "overhangLimit", { min: 10, max: 90 }),
  );
}

function renderSegments() {
  const n = spec.segments.length;
  $("segments").replaceChildren(...spec.segments.map((seg, i) => {
    const type = C.getType(seg.type);
    const move = (d) => { const j = i + d; [spec.segments[i], spec.segments[j]] = [spec.segments[j], spec.segments[i]]; renderSegments(); changed(); };
    const typeSel = el("select", { "aria-label": t("param.type"), title: info("param.type").short },
      ...Object.keys(C.TYPES).map((id) => el("option", { value: id, selected: id === seg.type }, t("type." + id))));
    typeSel.addEventListener("change", () => { seg.type = typeSel.value; seg.params = C.defaultParams(seg.type); renderSegments(); changed(); });
    const where = n === 1 ? "" : i === 0 ? " (bottom)" : i === n - 1 ? " (top)" : "";
    return el("div", { class: "segcard", style: `--segc:${SEG_COLORS[i % SEG_COLORS.length]}` },
      el("header", {}, el("h3", {}, `Segment ${i + 1}${where}`),
        el("div", { class: "tools" },
          el("button", { type: "button", title: "Move down the stack", disabled: i === 0, onclick: () => move(-1) }, "↓"),
          el("button", { type: "button", title: "Move up the stack", disabled: i === n - 1, onclick: () => move(1) }, "↑"),
          el("button", { type: "button", title: "Duplicate", onclick: () => { spec.segments.splice(i + 1, 0, structuredClone(seg)); renderSegments(); changed(); } }, "⧉"),
          el("button", { type: "button", title: "Remove", disabled: n === 1, onclick: () => { spec.segments.splice(i, 1); renderSegments(); changed(); } }, "✕"))),
      typeSel,
      numRow("param.t_r", seg, "t_r", { min: 0.2, max: 100 }),
      numRow("param.L", seg, "L", { min: 1, max: 1000 }),
      numRow("param.ringBottom", seg, "ringBottom", { min: 0, max: 100 }),
      numRow("param.ringTop", seg, "ringTop", { min: 0, max: 100 }),
      ...type.params.map((p) => numRow("param." + p.id, seg.params, p.id, { min: p.min, max: p.max, step: p.step, int: p.int })),
      el("div", { class: "derived", "data-derived": i }),
      el("ul", { class: "msgs", "data-msgs": i }));
  }));
}

// ---- analysis (every edit) ----------------------------------------------------
let analysis;
function msgItem(c, prefix = "") {
  return el("li", { class: c.level, title: t("level." + c.level) }, prefix + t(c.key, c.values));
}
function renderAnalysis() {
  analysis = C.analyze(spec, printer);
  analysis.segments.forEach((s, i) => {
    const d = s.derived;
    const shown = s.kind === "mesh" ? ["thetaActual", "rows", "l", "wOverL", "rhoRel", "Lz"] : ["rhoRel", "Lz"];
    const box = document.querySelector(`[data-derived="${i}"]`);
    if (box) box.replaceChildren(...shown.map((k) => {
      const it = info("out." + k);
      return el("span", { title: it.short }, it.name + " ", el("b", {}, num(d[k]) + (it.unit ? " " + it.unit : "")));
    }));
    const ul = document.querySelector(`[data-msgs="${i}"]`);
    if (ul) ul.replaceChildren(...s.checks.map((c) => msgItem(c)));
  });
  const all = [...analysis.stack.map((c) => msgItem(c)),
    ...analysis.segments.flatMap((s) => s.checks.filter((c) => c.level !== "info").map((c) => msgItem(c, `Segment ${s.index + 1}: `)))];
  $("checks").replaceChildren(...(all.length ? all : [el("li", { class: "info" }, "No problems found.")]));
  $("stackStat").replaceChildren(
    el("span", {}, t("out.totalLength") + " ", el("b", {}, num(analysis.totalLength) + " mm")),
    el("span", {}, "Segments ", el("b", {}, spec.segments.length)),
    el("span", {}, "L / D ", el("b", {}, num(analysis.slenderness))));
  renderRate();
  renderCoupons();
  renderSlicer();
}

const kUnits = (k) => `${C.fmt(C.rateTo(k, "kgf/mm"), 3)} kgf/mm · ${C.fmt(C.rateTo(k, "lbf/in"), 1)} lbf/in`;
const kFmt = (k) => C.fmt(k, k >= 10 ? 1 : k >= 1 ? 2 : 3);
function renderRate() {
  const { material: m, E } = C.materialE(spec, MATERIALS);
  const src = $("matSource");
  if (src) src.textContent = `${t("out.Es")}: ${C.fmt(E, E >= 100 ? 0 : 1)} MPa — ${m.EsSource}`;
  const corr = activeCorrection();
  const r = analysis.ok ? C.stackRate(spec, E, corr) : null;
  if (!r) { $("rate").replaceChildren(el("p", { class: "note" }, t("export.blocked"))); return; }
  const kids = [el("div", { class: "bigrate" },
    el("span", { class: "main", title: info("out.k").short }, `≈ ${kFmt(r.k)} N/mm`),
    el("span", { class: "alt" }, kUnits(r.k)),
    el("span", { class: "alt" }, t("rate.range", { lo: kFmt(r.kLow), hi: kFmt(r.kHigh) })))];
  const typ = spec.typical;
  if (typ) {
    // log scale from a third of the low end to three times the high end
    const lo = Math.min(typ.rate[0], r.kLow) / 1.5, hi = Math.max(typ.rate[1], r.kHigh) * 1.5;
    const pos = (v) => `${(100 * Math.log(v / lo) / Math.log(hi / lo)).toFixed(1)}%`;
    const wid = (a, b) => `calc(${pos(b)} - ${pos(a)})`;
    const verdict = r.k < typ.rate[0] ? "rate.below" : r.k > typ.rate[1] ? "rate.above" : "rate.inRange";
    kids.push(el("div", { class: "ratebar", title: "log scale" },
      el("div", { class: "track" }),
      el("div", { class: "typ", style: `left:${pos(typ.rate[0])};width:${wid(typ.rate[0], typ.rate[1])}` }),
      el("div", { class: "band", style: `left:${pos(r.kLow)};width:${wid(r.kLow, r.kHigh)}` }),
      el("div", { class: "dot", style: `left:${pos(r.k)}` })),
      el("p", { class: "note", style: "margin:0" }, el("b", {}, `${t("rate.typical")}: `), `${typ.text} This design is ${t(verdict)}.`));
  }
  const rows = [[t("out.Es"), `${C.fmt(E, E >= 100 ? 0 : 1)} MPa (${m.name}${m.fromShore ? ` ${spec.shoreA}A` : ""})`],
    [t("rate.travel"), `${C.fmt(r.travel, 1)} mm (${C.fmt(100 * r.travel / analysis.totalLength, 0)} % of free length)`],
    [t("rate.forceAtBottom"), `${C.fmt(r.forceAtBottom, 0)} N (${C.fmt(r.forceAtBottom / C.G, 1)} kg on it)`]];
  if (r.segments.length > 1) rows.push([t("rate.perSegment"), r.segments.map((s, i) => `${i + 1}: ${kFmt(s.k)}`).join(" · ") + " N/mm"]);
  kids.push(el("div", { class: "kv" }, ...rows.flatMap(([a, b]) => [el("span", {}, a), el("b", {}, b)])));
  const fb = r.segments.map((s) => s.forceAtBottom);
  if (r.segments.length > 1 && Math.max(...fb) > 1.15 * Math.min(...fb)) kids.push(el("p", { class: "note", style: "margin:0" }, t("rate.bottomedNote")));
  if (r.partlyCorrected) {
    const [type, c] = Object.entries(corr)[0];
    kids.push(el("ul", { class: "msgs" }, el("li", { class: "info" }, r.corrected ? t("rate.corrected", { f: C.fmt(c.factor, 2) }) : t("rate.partlyCorrected", { type: t("type." + type), f: C.fmt(c.factor, 2) }))));
  }
  kids.push(el("p", { class: "note", style: "margin:0" }, t("rate.caveat")));
  $("rate").replaceChildren(...kids);
}

// ---- test coupons -------------------------------------------------------------
const LS_COUPON = "lsl.coupons.v2";
const coupon = { variable: "strut", values: C.COUPON_VARIABLES.strut.defaults.slice(), meas: {}, apply: true, scale: true, ...load(LS_COUPON, {}) };
const cSpec = (v) => C.couponSpec(coupon.variable, v, spec, { scale: coupon.scale });
const measKey = (v) => `${coupon.variable}|${v}|${spec.material}${spec.material === "tpu-shore" ? "@" + spec.shoreA : ""}`;
// The correction from the measured coupons of the current set and material.
function couponCalibration() {
  const { E } = C.materialE(spec, MATERIALS);
  const rows = coupon.values.map((v) => {
    const p = C.couponPrediction(cSpec(v), E);
    const fit = C.fitRate(coupon.meas[measKey(v)] || []);
    return { value: v, kPred: p ? p.k : null, kMeas: fit ? fit.k : null, n: fit ? fit.n : 0 };
  });
  return { rows, corr: C.couponCorrection(rows), type: C.COUPON_VARIABLES[coupon.variable].type };
}
function activeCorrection() {
  if (!coupon.apply) return null;
  const cal = couponCalibration();
  return cal.corr ? { [cal.type]: { factor: cal.corr.factor, band: cal.corr.band } } : null;
}
let viewMode = "spring";
const couponSpecs = () => coupon.values.map(cSpec);
function renderCoupons() {
  const { material: m, E } = C.materialE(spec, MATERIALS);
  const unit = C.COUPON_VARIABLES[coupon.variable].unit;
  const varSel = el("select", { "aria-label": t("coupon.variable") },
    ...Object.keys(C.COUPON_VARIABLES).map((k) => el("option", { value: k, selected: k === coupon.variable }, t("coupon.var." + k))));
  varSel.addEventListener("change", () => { coupon.variable = varSel.value; coupon.values = C.COUPON_VARIABLES[coupon.variable].defaults.slice(); couponChanged(); });
  const vals = el("input", { type: "text", value: coupon.values.join(", "), "aria-label": t("coupon.values") });
  vals.addEventListener("change", () => {
    const v = C.COUPON_VARIABLES[coupon.variable];
    // "0.8, 1.2" or "0,8; 1,2": commas are decimal marks only when there is no "."
    const str = vals.value.trim(), sep = str.includes(".") ? /[,;\s]+/ : /[;\s]+|,\s+/;
    const list = str.split(sep).map((x) => Number(x.replace(",", "."))).filter((x) => Number.isFinite(x) && x >= v.min && x <= v.max).slice(0, 6);
    if (!list.length) { vals.setAttribute("aria-invalid", "true"); return; }
    coupon.values = list; couponChanged();
  });
  const suggest = el("button", { type: "button", onclick: () => { const r = C.suggestValues(coupon.variable, E, printer); coupon.values = r.values; couponChanged(); } }, t("coupon.suggest"));
  const rows = coupon.values.map((v, i) => {
    const sp = cSpec(v);
    const a = C.analyze(sp, printer);
    const p = C.couponPrediction(sp, E);
    const warn = a.segments[0].checks.filter((c) => c.level !== "info").map((c) => t(c.key, c.values)).join(" ");
    return el("tr", { title: warn },
      el("td", {}, `#${i + 1} ${"▾".repeat(i + 1)}`),
      el("td", {}, `${v} ${unit}${warn ? " ⚠" : ""}`),
      el("td", {}, p ? C.fmt(p.rhoRel, 2) : "–"),
      el("td", {}, p ? kFmt(p.k) : "–"),
      ...(p ? p.loads.map((l) => el("td", {}, l.kg == null ? t("coupon.solid") : C.fmt(l.kg, l.kg >= 10 ? 0 : 2))) : [el("td", {}), el("td", {}), el("td", {})]),
      ...(p ? p.cartons.map((c) => el("td", {}, c.x == null ? t("coupon.pastStop") : C.fmt(c.x, 2) + " mm")) : [el("td", {}), el("td", {})]));
  });
  const anyHeavy = coupon.values.some((v) => { const p = C.couponPrediction(cSpec(v), E); return p && p.k * 1 / C.G > 6; });
  $("coupons").replaceChildren(...[
    el("p", { class: "note", style: "margin:0" }, t("coupon.intro")),
    el("div", { class: "row", style: "grid-template-columns:minmax(0,1fr) 220px" }, el("label", {}, t("coupon.variable")), varSel),
    el("div", { class: "row", style: "grid-template-columns:minmax(0,1fr) 220px" }, el("label", {}, t("coupon.values")), vals),
    scaleRow(),
    el("div", { class: "btns" }, suggest,
      el("button", { type: "button", onclick: () => { viewMode = viewMode === "coupons" ? "spring" : "coupons"; framedFor = ""; renderCoupons(); build(); } }, viewMode === "coupons" ? t("coupon.back") : t("coupon.show")),
      el("button", { type: "button", onclick: () => downloadCoupons("3mf") }, t("coupon.dl3mf")),
      el("button", { type: "button", onclick: () => downloadCoupons("stl") }, t("coupon.dlStl"))),
    el("p", { class: "note", style: "margin:0" }, t("coupon.material", { m: m.name + (m.fromShore ? ` ${spec.shoreA}A` : "") })),
    anyHeavy ? el("ul", { class: "msgs" }, el("li", { class: "warn" }, t("coupon.heavy"))) : null,
    el("p", { class: "note", style: "margin:0" }, t("coupon.tableHead")),
    el("table", { class: "coupons" },
      el("tr", {}, ...["Coupon", "Value", "ρ", "k N/mm", "kg for 1 mm", "2 mm", "3 mm", "1 L carton", "2 cartons"].map((h) => el("th", {}, h))),
      ...rows),
    el("p", { class: "note", style: "margin:0" }, t("coupon.marks")),
    el("details", {}, el("summary", {}, t("coupon.protocolTitle")),
      el("ol", { class: "protocol" }, ...TXT["coupon.protocol"].map((x) => el("li", {}, x)))),
    ...measurementBlock()].filter(Boolean));
  renderSlicer();
}
function measurementBlock() {
  const cal = couponCalibration();
  const numIn = (v, j, field) => {
    const key = measKey(v), list = coupon.meas[key] || [];
    const inp = el("input", { type: "number", step: "any", min: 0, value: list[j]?.[field] ?? "", "aria-label": `${t(field === "kg" ? "meas.load" : "meas.comp")} ${j + 1}`, style: "width:72px" });
    inp.addEventListener("change", () => {
      const arr = (coupon.meas[key] || []).slice();
      arr[j] = { ...(arr[j] || {}), [field]: inp.value === "" ? null : Number(inp.value) };
      coupon.meas[key] = arr;
      couponChanged(); renderAnalysis();
    });
    return el("td", {}, inp);
  };
  const rows = cal.rows.map((r, i) => el("tr", {},
    el("td", {}, `#${i + 1}`),
    numIn(r.value, 0, "kg"), numIn(r.value, 0, "mm"), numIn(r.value, 1, "kg"), numIn(r.value, 1, "mm"),
    el("td", {}, r.kMeas ? kFmt(r.kMeas) : "–"),
    el("td", {}, r.kMeas && r.kPred ? "×" + C.fmt(r.kMeas / r.kPred, 2) : "–")));
  const c = cal.corr;
  const summary = [];
  if (c) {
    summary.push(el("li", { class: "info" }, t("meas.factor", { f: C.fmt(c.factor, 2), n: c.n, b: Math.round(100 * c.band) })));
    if (c.sdLog != null) summary.push(el("li", { class: "info" }, t("meas.spread", { s: Math.round(100 * (Math.exp(2 * c.sdLog) - 1)) })));
    if (c.nMeasured != null) summary.push(el("li", { class: Math.abs(c.nMeasured - c.nModel) > 0.5 ? "warn" : "info" },
      t("meas.exponent", { m: C.fmt(c.nMeasured, 1), p: C.fmt(c.nModel, 1) }) + (Math.abs(c.nMeasured - c.nModel) > 0.5 ? " " + t("meas.exponentNote") : "")));
  }
  const apply = el("input", { type: "checkbox", id: "measApply" });
  apply.checked = !!coupon.apply;
  apply.addEventListener("change", () => { coupon.apply = apply.checked; couponChanged(); renderAnalysis(); });
  return [
    el("h3", { style: "margin-top:6px" }, t("meas.title")),
    el("p", { class: "note", style: "margin:0" }, t("meas.intro")),
    coupon.scale ? photoBlock() : null,
    el("table", { class: "coupons" },
      el("tr", {}, ...["Coupon", t("meas.load"), t("meas.comp"), t("meas.load"), t("meas.comp"), t("meas.k"), t("meas.ratio")].map((h) => el("th", {}, h))),
      ...rows),
    summary.length ? el("ul", { class: "msgs" }, ...summary) : el("p", { class: "note", style: "margin:0" }, t("meas.none")),
    el("div", { class: "check" }, apply, el("label", { for: "measApply" }, el("b", {}, t("meas.apply")),
      el("small", {}, t("meas.applyNote", { type: t("type." + cal.type) })))),
    el("div", { class: "btns" },
      el("button", { type: "button", onclick: downloadMeasurements }, t("meas.download")),
      el("button", { type: "button", onclick: () => { if (!confirm(t("meas.clear") + "?")) return; coupon.values.forEach((v) => delete coupon.meas[measKey(v)]); couponChanged(); renderAnalysis(); } }, t("meas.clear"))),
  ];
}
// ---- reading the scale from photos (photos stay in this browser tab) ----------
const photos = []; // { name, thumb, result, kg }
function photoBlock() {
  const input = el("input", { type: "file", accept: "image/*", multiple: true, "aria-label": t("photo.add") });
  input.addEventListener("change", async () => {
    const files = [...input.files]; input.value = "";
    for (const f of files) {
      photoBlock.busy = `${t("photo.reading")} ${f.name}…`; renderCoupons();
      await new Promise((r) => setTimeout(r, 20));
      try { photos.push(await readPhoto(f)); } catch (e) { photos.push({ name: f.name, result: { ok: false, error: "decode" } }); }
    }
    // default loads: the lowest reading of each coupon is the unloaded one
    const byId = {};
    photos.forEach((p) => { if (p.result.ok && p.kg == null) (byId[p.result.id] ||= []).push(p); });
    Object.values(byId).forEach((list) => { const min = Math.min(...list.map((p) => p.result.reading)); list.forEach((p) => { p.kg = p.result.reading === min ? 0 : C.MILK_CARTON_KG; }); });
    photoBlock.busy = ""; renderCoupons();
  });
  const rows = photos.map((p, i) => {
    const r = p.result;
    const kg = el("input", { type: "number", step: "any", min: 0, value: p.kg ?? "", style: "width:72px", "aria-label": t("meas.load") });
    kg.addEventListener("change", () => { p.kg = kg.value === "" ? null : Number(kg.value); });
    const msg = r.ok
      ? [el("b", {}, `${C.fmt(r.reading, 2)} mm`), ` · ${r.id ? t("photo.coupon", { n: r.id }) : t("photo.noId")}`, ...r.warnings.map((w) => el("div", { class: "warnline" }, t("photo.warn." + w)))]
      : [el("div", { class: "warnline" }, t("photo.err." + r.error))];
    return el("tr", {},
      el("td", {}, p.thumb ? el("img", { src: p.thumb, alt: p.name, class: "thumb" }) : p.name),
      el("td", { style: "text-align:left" }, ...msg),
      el("td", {}, r.ok ? kg : ""),
      el("td", {}, el("button", { type: "button", onclick: () => { photos.splice(i, 1); renderCoupons(); } }, "×")));
  });
  return el("details", { class: "photos", open: photos.length > 0 || undefined },
    el("summary", {}, t("photo.title")),
    el("p", { class: "note" }, t("photo.intro")),
    el("ol", { class: "note protocol" }, ...TXT["photo.howto"].map((x) => el("li", {}, x))),
    el("div", { class: "btns" }, el("label", { class: "filebtn" }, t("photo.add"), input),
      photos.length ? el("button", { type: "button", onclick: fillFromPhotos }, t("photo.fill")) : null,
      photos.length ? el("button", { type: "button", onclick: () => { photos.length = 0; renderCoupons(); } }, t("photo.clear")) : null),
    photoBlock.busy ? el("p", { class: "note" }, photoBlock.busy) : null,
    photos.length ? el("table", { class: "coupons photolist" },
      el("tr", {}, ...[t("photo.photo"), t("photo.result"), t("meas.load"), ""].map((h) => el("th", {}, h))), ...rows) : null,
    el("p", { class: "note" }, t("photo.privacy")));
}
async function readPhoto(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 3200 / Math.max(bmp.width, bmp.height));
  const W = Math.round(bmp.width * k), H = Math.round(bmp.height * k);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  cx.drawImage(bmp, 0, 0, W, H);
  const result = C.readScalePhoto(C.toGray(cx.getImageData(0, 0, W, H).data, W, H));
  // thumbnail of the scale band with what was found drawn on it
  const th = document.createElement("canvas");
  let sx = 0, sy = 0, sw = W, sh = H;
  if (result.ok) {
    const P = result.ppm; sw = Math.min(W, 70 * P); sh = Math.min(H, 16 * P);
    sx = Math.max(0, result.xc - sw / 2); sy = Math.max(0, result.yTop - 6 * P);
  }
  const tw = 360, tk = tw / sw; th.width = tw; th.height = Math.round(sh * tk);
  const g = th.getContext("2d");
  g.drawImage(cv, sx, sy, sw, sh, 0, 0, tw, th.height);
  if (result.ok) for (const sd of result.sides) {
    g.fillStyle = "#e5484d";
    for (const v of sd.vertices || []) { g.beginPath(); g.arc((v.x - sx) * tk, (v.y - sy) * tk, 2.5, 0, 7); g.fill(); }
    if (sd.apex) { g.fillStyle = "#3b82f6"; g.beginPath(); g.arc((sd.apex.x - sx) * tk, (sd.apex.y - sy) * tk, 3, 0, 7); g.fill(); }
  }
  bmp.close?.();
  return { name: file.name, thumb: th.toDataURL("image/jpeg", 0.85), result, kg: null };
}
function fillFromPhotos() {
  const byId = {};
  for (const p of photos) if (p.result.ok && p.result.id && p.kg != null) (byId[p.result.id] ||= []).push(p);
  let filled = 0;
  for (const [id, list] of Object.entries(byId)) {
    const v = coupon.values[id - 1]; if (v == null) continue;
    const zeros = list.filter((p) => p.kg === 0); if (!zeros.length) continue;
    const zero = zeros.reduce((q, p) => q + p.result.reading, 0) / zeros.length;
    // average photos taken at the same load; keep the two heaviest loads
    const loads = {};
    for (const p of list) if (p.kg > 0) (loads[p.kg] ||= []).push(p.result.reading - zero);
    const pts = Object.entries(loads).map(([kg, a]) => ({ kg: Number(kg), mm: Math.round(1000 * a.reduce((q, x) => q + x, 0) / a.length) / 1000 }))
      .sort((a, b) => a.kg - b.kg).slice(-2);
    if (pts.length) { coupon.meas[measKey(v)] = pts; filled++; }
  }
  photoBlock.busy = filled ? "" : t("photo.nothing");
  couponChanged(); renderAnalysis();
}
function downloadMeasurements() {
  const cal = couponCalibration();
  const { material: m, E } = C.materialE(spec, MATERIALS);
  const out = {
    schema: "lattice-spring-lab/coupon-measurements", version: 1, created: new Date().toISOString(),
    coupon: { ...C.COUPON, scale: coupon.scale ? C.SCALE : null, height: C.couponHeight(coupon.scale) }, variable: coupon.variable, latticeType: cal.type,
    material: { id: m.id, name: m.name, shoreA: m.fromShore ? spec.shoreA : undefined, E_MPa: E }, printer,
    coupons: cal.rows.map((r, i) => ({ index: i + 1, value: r.value, readings: (coupon.meas[measKey(r.value)] || []).filter((p) => p && p.kg > 0 && p.mm > 0), kPredicted: r.kPred, kMeasured: r.kMeas })),
    result: cal.corr,
  };
  download(new TextEncoder().encode(JSON.stringify(out, null, 2)), `coupon-measurements-${coupon.variable}-${m.id}.json`, "application/json");
}
function scaleRow() {
  const inp = el("input", { type: "checkbox", id: "couponScale" });
  inp.checked = !!coupon.scale;
  inp.addEventListener("change", () => { coupon.scale = inp.checked; framedFor = ""; couponChanged(); });
  return el("div", { class: "check" }, inp, el("label", { for: "couponScale" }, el("b", {}, t("coupon.scale")), el("small", {}, t("coupon.scaleNote"))));
}
function couponChanged() {
  try { localStorage.setItem(LS_COUPON, JSON.stringify(coupon)); } catch { /* private mode */ }
  renderCoupons();
  if (viewMode === "coupons") scheduleBuild();
}
function buildCouponMeshes() {
  const specs = couponSpecs();
  const half = C.COUPON.D_o / 2 + (coupon.scale ? C.SCALE.standoff + C.SCALE.postW : 0);
  const offs = C.layoutRow(specs.map(() => half), 6);
  return specs.map((sp, i) => {
    const [seg] = C.buildStack(wasm, sp);
    const L = sp.segments[0].L;
    const scaled = coupon.scale ? C.addScale(wasm, seg.mesh, L, i + 1) : seg.mesh;
    const marked = C.addMarks(wasm, scaled, i + 1, L);
    if (scaled !== seg.mesh) scaled.delete();
    seg.mesh.delete();
    // gyroid coupons: the posts must print solid too, so they join the ring modifier
    if (seg.ringModifier && coupon.scale) {
      const posts = C.scalePosts(wasm, L);
      const both = wasm.Manifold.union([seg.ringModifier, posts]);
      posts.delete(); seg.ringModifier.delete(); seg.ringModifier = both;
    }
    const out = { name: `coupon${i + 1}-${coupon.variable}-${sp.coupon.value}`, stackZ: 0, offsetX: offs[i][0], kind: C.getType(sp.segments[0].type).kind, data: C.meshData(marked), tris: marked.numTri(), ringMod: seg.ringModifier ? C.meshData(seg.ringModifier) : null };
    marked.delete(); if (seg.ringModifier) seg.ringModifier.delete();
    return out;
  });
}
function downloadCoupons(kind) {
  if (!wasm) return;
  const built = buildCouponMeshes();
  const tag = `coupons-${coupon.variable}-${coupon.values.join("_")}`;
  if (coupon.scale) {
    // load riser, upside down for printing (top plate on the bed)
    const r = C.loadRiser(wasm), flip = r.rotate([180, 0, 0]), bb = flip.boundingBox(), up = flip.translate([0, 0, -bb.min[2]]);
    const last = built[built.length - 1];
    built.push({ name: "load-riser", offsetX: last.offsetX + C.COUPON.D_o / 2 + C.SCALE.standoff + C.SCALE.postW + 6 + C.COUPON.D_o / 2, data: C.meshData(up), ringMod: null });
    [r, flip, up].forEach((m) => m.delete());
  }
  if (kind === "3mf") {
    const objs = built.map((b) => ({ name: b.name, ...b.data, offset: [b.offsetX, 0, 0] }));
    download(C.threeMF(objs, { title: "Lattice-spring test coupons" }), `${tag}.3mf`, "model/3mf");
  } else {
    const files = built.flatMap((b) => [{ name: `${b.name}.stl`, data: C.stl({ name: b.name, ...b.data }) },
      ...(b.ringMod ? [{ name: `${b.name}-cura-ring-modifier.stl`, data: C.stl({ name: b.name + " rings", ...b.ringMod }) }] : [])]);
    files.push({ name: `${tag}.json`, data: new TextEncoder().encode(JSON.stringify({ coupon: { ...C.COUPON, scale: coupon.scale ? C.SCALE : null, height: C.couponHeight(coupon.scale) }, variable: coupon.variable, values: coupon.values, material: spec.material, shoreA: spec.shoreA, printer }, null, 2)) });
    download(C.zip(files), `${tag}-stl.zip`, "application/zip");
  }
}

function renderSlicer() {
  const segs = spec.segments.map((s, i) => ({ s, i, label: `Segment ${i + 1}`, type: C.getType(s.type) })).filter((x) => x.type.kind === "slicer");
  if (coupon.variable === "infill") couponSpecs().forEach((sp, i) => segs.push({ s: sp.segments[0], i, label: `Test coupon #${i + 1}`, type: C.getType(sp.segments[0].type) }));
  $("slicerPanel").hidden = !segs.length;
  if (!segs.length) return;
  const which = renderSlicer.which || "orca";
  const tabs = el("div", { class: "tabs", role: "tablist" }, ...["orca", "prusa", "cura"].map((k) =>
    el("button", { type: "button", role: "tab", "aria-selected": k === which ? "true" : "false", onclick: () => { renderSlicer.which = k; renderSlicer(); } },
      { orca: "OrcaSlicer", prusa: "PrusaSlicer", cura: "Cura" }[k])));
  $("slicer").replaceChildren(el("p", { class: "note" }, t("slicer.intro")), tabs, ...segs.map(({ s, label, type }) => {
    const r = type.slicerSettings(s, { D_o: spec.D_o }, printer);
    const sl = r[which];
    return el("div", {},
      el("h3", { style: "margin-top:12px" }, `${label} — ${sl.name}`),
      el("p", { class: "note" }, t("slicer.global")),
      el("table", { class: "recipe" }, ...sl.global.map(([k, v]) => el("tr", {}, el("td", {}, k), el("td", {}, v)))),
      el("p", { class: "note" }, el("b", {}, t("slicer.rings") + ": "), sl.rings),
      el("p", { class: "note" }, t("slicer.ringHeights", { b: r.rings.bottom, t0: r.rings.total - r.rings.top, t1: r.rings.total })));
  }), el("p", { class: "note" }, t("slicer.untested")));
}

// ---- 3D view ----------------------------------------------------------------
const view = $("view");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
view.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 1, 10000);
camera.up.set(0, 0, 1);
const controls = new THREE.OrbitControls(camera, renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x666655, 0.75));
const sun = new THREE.DirectionalLight(0xffffff, 0.7); sun.position.set(1, -1.5, 2); scene.add(sun);
const group = new THREE.Group(); scene.add(group);
const helpers = new THREE.Group(); scene.add(helpers);
let showBattery = true;
// A 10 mm floor grid and an AA battery (Ø 14.5 × 50.5 mm) beside the spring, for scale.
function renderHelpers() {
  helpers.children.forEach((c) => { c.geometry?.dispose(); c.children?.forEach((k) => k.geometry?.dispose()); });
  helpers.clear();
  const R = spec.D_o / 2, span = Math.ceil((2 * R + 60) / 20) * 20;
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const grid = new THREE.GridHelper(span, span / 10, dark ? 0x56625e : 0xb9c2be, dark ? 0x3a4441 : 0xd3d9d6);
  grid.rotation.x = Math.PI / 2; grid.position.set(span / 2 - R - 10, 0, -0.05);
  helpers.add(grid);
  if (showBattery) {
    const bat = new THREE.Group(), mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.3 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(7.25, 7.25, 49.5, 48), mat(0x30343a)); body.position.y = 24.75;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(7.3, 7.3, 12, 48), mat(0xc9a23a)); band.position.y = 43;
    const nub = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.75, 1, 24), mat(0xbfc3c7)); nub.position.y = 50;
    bat.add(body, band, nub); bat.rotation.x = Math.PI / 2; bat.position.set(R + 7.25 + 10, 0, 0);
    helpers.add(bat);
  }
}
const batToggle = el("label", { style: "position:absolute;right:10px;top:40px;font-size:12px;display:flex;gap:6px;align-items:center;background:var(--panel);padding:3px 8px;border-radius:5px;border:1px solid var(--line)" },
  el("input", { type: "checkbox", checked: true, onchange: (e) => { showBattery = e.target.checked; renderHelpers(); } }), t("view.battery"));
view.append(batToggle);
let explode = 0;
function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(view);
(function loop() { requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); })();
const bg = () => getComputedStyle(document.documentElement).getPropertyValue("--grid").trim();
scene.background = new THREE.Color(bg());
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => (scene.background = new THREE.Color(bg())));

let framedFor = "";
function showMeshes(built) {
  group.children.forEach((c) => c.geometry.dispose());
  group.clear();
  built.forEach((b, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(b.data.positions, 3));
    g.setIndex(new THREE.BufferAttribute(b.data.indices, 1));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: SEG_COLORS[i % SEG_COLORS.length], roughness: 0.55, metalness: 0.05, flatShading: true }));
    m.position.z = b.stackZ + (b.offsetX == null ? i * explode : 0);
    m.position.x = b.offsetX || 0;
    group.add(m);
  });
  if (viewMode === "coupons") {
    helpers.clear();
    $("viewDims").textContent = `${built.length} test coupons · ${t("samples.dims", { D: C.COUPON.D_o, L: C.couponHeight(coupon.scale) }) + (coupon.scale ? " + scale posts" : "")}`;
    const W = built[built.length - 1].offsetX + C.COUPON.D_o, key = "c" + built.length + coupon.scale;
    if (key !== framedFor) {
      framedFor = key;
      controls.target.set(W / 2 - C.COUPON.D_o / 2, 0, C.couponHeight(coupon.scale) / 2);
      const dist = 0.62 * W / Math.tan(camera.fov * Math.PI / 360);
      camera.position.set(W / 2 + dist * 0.1, -dist * 0.9, dist * 0.55);
      camera.near = dist / 100; camera.far = dist * 20; camera.updateProjectionMatrix();
    }
    return;
  }
  renderHelpers();
  const L = analysis.totalLength;
  $("viewDims").textContent = t("samples.dims", { D: spec.D_o, L }) + (built.length > 1 ? ` · ${built.length} segments` : "");
  $("viewDims").title = t("view.grid");
  const H = L + explode * (built.length - 1), R = spec.D_o / 2;
  const key = `${Math.round(H)}|${R}`;
  if (key !== framedFor) {
    framedFor = key;
    controls.target.set(showBattery ? 12 : 0, 0, Math.max(H, 50) / 2);
    const dist = 0.8 * Math.max(H, 2 * R + 40, 55) / Math.tan(camera.fov * Math.PI / 360);
    camera.position.set(dist * 0.55, -dist * 0.8, H / 2 + dist * 0.25);
    camera.near = dist / 100; camera.far = dist * 20; camera.updateProjectionMatrix();
  }
}
const exToggle = el("label", { style: "position:absolute;right:10px;top:8px;font-size:12px;display:flex;gap:6px;align-items:center;background:var(--panel);padding:3px 8px;border-radius:5px;border:1px solid var(--line)" },
  el("input", { type: "checkbox", onchange: (e) => { explode = e.target.checked ? Math.max(10, 0.6 * spec.D_o) : 0; framedFor = ""; if (lastBuilt && viewMode === "spring") showMeshes(lastBuilt); } }), "Exploded");
view.append(exToggle);

// ---- build (debounced after every edit) -------------------------------------
let wasm = null, lastBuilt = null, buildTimer = 0, buildSeq = 0;
async function initWasm() {
  const b64 = $("wasm-b64").textContent.trim();
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  wasm = await window.ManifoldModule({ wasmBinary: bin });
  wasm.setup();
}
function scheduleBuild() {
  clearTimeout(buildTimer);
  buildTimer = setTimeout(build, 350);
}
async function build() {
  if (!wasm) return;
  if (viewMode === "spring" && !analysis.ok) { $("stale").textContent = t("export.blocked"); setExport(false); return; }
  const seq = ++buildSeq;
  $("busy").hidden = false;
  await new Promise((r) => setTimeout(r, 20)); // let "Building…" paint
  if (seq !== buildSeq) return;
  const t0 = performance.now();
  try {
    if (viewMode === "coupons") {
      const built = buildCouponMeshes();
      showMeshes(built);
      $("viewNote").textContent = `${built.reduce((a, b) => a + b.tris, 0).toLocaleString()} triangles · built in ${((performance.now() - t0) / 1000).toFixed(2)} s`;
      return;
    }
    const segs = C.buildStack(wasm, spec);
    const built = segs.map((s) => {
      const out = { name: s.name, stackZ: s.stackZ, kind: C.getType(s.type).kind, data: C.meshData(s.mesh), tris: s.mesh.numTri() };
      out.ringMod = s.ringModifier ? C.meshData(s.ringModifier) : null;
      s.mesh.delete(); if (s.ringModifier) s.ringModifier.delete();
      return out;
    });
    lastBuilt = built;
    showMeshes(built);
    const ms = performance.now() - t0;
    $("viewNote").textContent = `${built.reduce((a, b) => a + b.tris, 0).toLocaleString()} triangles · built in ${(ms / 1000).toFixed(2)} s`;
    $("stale").textContent = "";
    setExport(true);
  } catch (e) {
    console.error(e);
    $("stale").textContent = "Build failed: " + e.message;
    setExport(false);
  } finally { $("busy").hidden = true; }
}
function setExport(on) { $("dlStl").disabled = !on; $("dl3mf").disabled = !on; }

// ---- export -----------------------------------------------------------------
const slug = () => (spec.name || "spring").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "spring";
function download(bytes, name, mime) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = el("a", { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
$("dlStl").textContent = t("export.stl");
$("dl3mf").textContent = t("export.3mf");
$("note3mf").textContent = t("export.note3mf");
$("dlStl").addEventListener("click", () => {
  const files = [];
  lastBuilt.forEach((b) => {
    files.push({ name: `${slug()}-${b.name}.stl`, data: C.stl({ name: b.name, ...b.data }) });
    if (b.ringMod) files.push({ name: `${slug()}-${b.name}-cura-ring-modifier.stl`, data: C.stl({ name: b.name + " rings", ...b.ringMod }) });
  });
  files.push({ name: `${slug()}.json`, data: new TextEncoder().encode(JSON.stringify(spec, null, 2)) });
  download(C.zip(files), `${slug()}-stl.zip`, "application/zip");
});
$("dl3mf").addEventListener("click", () => {
  const offs = C.layoutRow(lastBuilt.map(() => spec.D_o / 2));
  const objs = lastBuilt.map((b, i) => ({ name: `${b.name} (${spec.segments[i].type})`, ...b.data, offset: offs[i] }));
  download(C.threeMF(objs, { title: spec.name }), `${slug()}.3mf`, "model/3mf");
});

// ---- presets ----------------------------------------------------------------
const pick = $("presetPick");
pick.replaceChildren(el("option", { value: "" }, "Built-in presets…"), ...PRESETS.map((p, i) => (p.sample ? null : el("option", { value: i }, p.name))).filter(Boolean));

function sampleRate(p) {
  const sp = sanitize(structuredClone(p));
  const { material: m, E } = C.materialE(sp, MATERIALS);
  const r = C.stackRate(sp, E);
  if (!r) return null;
  return el("span", { class: "rate" }, el("b", {}, `≈ ${kFmt(r.k)} N/mm`), ` in ${m.name}`, p.typical ? ` · stock ${p.typical.rate[0]}–${p.typical.rate[1]} N/mm` : "");
}
// Sample springs: a feel for what size a spring for each use is.
function renderSamples() {
  const cur = JSON.stringify(spec);
  $("samples").replaceChildren(...PRESETS.filter((p) => p.sample).map((p) => {
    const L = p.segments.reduce((a, g) => a + g.L, 0), n = p.segments.length;
    const same = JSON.stringify(sanitize(structuredClone(p))) === cur;
    return el("button", { type: "button", class: "sample", "aria-pressed": same ? "true" : "false", title: p.description, onclick: () => setSpec(p) },
      el("b", {}, p.name),
      el("span", { class: "dims" }, t("samples.dims", { D: p.D_o, L }) + (n > 1 ? ` · ${n} segments` : "") + ` · bore Ø ${num(p.D_o - 2 * Math.max(...p.segments.map((g) => g.t_r)))}`),
      sampleRate(p),
      el("small", {}, p.description));
  }), el("p", { class: "note", style: "grid-column:1/-1;margin:0" }, t("samples.note")));
}
pick.addEventListener("change", () => { if (pick.value === "") return; setSpec(PRESETS[+pick.value]); pick.value = ""; });
$("presetSave").textContent = t("preset.save");
$("presetLoadBtn").textContent = t("preset.load");
$("presetReset").textContent = t("preset.reset");
$("presetSave").addEventListener("click", () => {
  const name = prompt("Preset name", spec.name || "My spring");
  if (name === null) return;
  spec.name = name; save();
  download(new TextEncoder().encode(JSON.stringify(spec, null, 2)), `${slug()}.json`, "application/json");
});
$("presetLoadBtn").addEventListener("click", () => $("presetFile").click());
$("presetFile").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { setSpec(JSON.parse(await f.text())); } catch (err) { alert("Not a preset file: " + err.message); }
  e.target.value = "";
});
$("presetReset").addEventListener("click", () => setSpec(PRESETS[0] || C.defaultSpec()));
function setSpec(s) {
  setViewSpring();
  spec = sanitize(structuredClone(s));
  renderSpring(); renderSegments(); changed();
}

$("addGyroid").addEventListener("click", () => { spec.segments.push(C.newSegment("infill:gyroid")); renderSegments(); changed(); });
$("addRhombic").addEventListener("click", () => { spec.segments.push(C.newSegment("rhombic")); renderSegments(); changed(); });
$("generate").textContent = "Rebuild now";
$("generate").addEventListener("click", build);

function changed() { save(); renderAnalysis(); renderSamples(); scheduleBuild(); }
function setViewSpring() { if (viewMode !== "spring") { viewMode = "spring"; framedFor = ""; renderCoupons(); } }

// ---- assumptions and sources ---------------------------------------------------
function renderAbout() {
  const refs = TXT["about.refs"], order = [];
  for (const it of TXT["about.items"]) for (const r of it.refs) if (!order.includes(r)) order.push(r);
  const linkify = (txt) => txt.split(/(github\.com\/[\w./-]*[\w/])/).map((part, i) => i % 2 ? el("a", { href: "https://" + part.replace(/\.$/, ""), target: "_blank", rel: "noopener" }, part) : part);
  $("about").replaceChildren(
    el("h2", { id: "assumptions" }, t("about.title")),
    el("p", { class: "note" }, t("about.intro")),
    el("p", { class: "note" }, ...linkify(t("about.contribute"))),
    el("div", { class: "items" }, ...TXT["about.items"].map((it) => el("div", {},
      el("h3", {}, it.title),
      el("p", {}, it.text, ...it.refs.map((r) => el("sup", {}, el("a", { href: `#ref-${r}` }, `[${order.indexOf(r) + 1}]`))))))),
    el("h3", {}, "Sources"),
    el("ol", { class: "refs" }, ...order.map((r) => el("li", { id: `ref-${r}` }, refs[r].cite, refs[r].url ? [" ", el("a", { href: refs[r].url, target: "_blank", rel: "noopener" }, refs[r].url)] : null))));
}
renderAbout();

// Hook for the headless test scripts (camera placement); not used by the page.
window.__lsl = { camera, controls, get spec() { return spec; }, setSpec };

renderSpring(); renderPrinter(); renderSegments(); renderAnalysis(); renderSamples(); resize();
initWasm().then(build).catch((e) => { $("stale").textContent = "Could not start the geometry engine: " + e.message; });
})();
