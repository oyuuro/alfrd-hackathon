// Cashflow Check: the guided page. Reads the pack with forecast.js and never changes its calculations.
(function () {
  "use strict";
  const F = window.Forecast;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = F.money0;
  const day = (s) => F.toDate(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const longDay = (s) => F.toDate(s).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const time = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  let pack, cfg, source, state, A = {}, results, inp, chart;
  const fileCache = {};

  // ---------- Source links and the side panel ----------
  const REG = [];
  const reg = (item) => (REG.push(item), REG.length - 1);
  const shortLoc = (line) => { const s = String(line || ""); return /^\d/.test(s) ? (/[–-]/.test(s) ? "lines " : "line ") + s : s.replace(/^text item/, "item"); };
  function badge(source) {
    if (!source) return "";
    const name = String(source.file).split("/").pop();
    const loc = shortLoc(source.line);
    return `<button type="button" class="src" data-src="${reg({ type: "file", source })}" aria-label="Source: ${esc(name)} ${esc(loc)}. Opens the original text.">${esc(name)}${loc ? ", " + esc(loc) : ""}</button>`;
  }
  const calcBadge = (title, html) => `<button type="button" class="src calc" data-src="${reg({ type: "calc", title, html })}" aria-label="How this was worked out: ${esc(title)}">how it's worked out</button>`;
  const assumeBadge = '<span class="tag">Assumption</span>';
  const srcAny = (s) => !s ? "" : s === "assumption" ? assumeBadge : s === "calc" ? '<span class="tag plain">Calculated</span>' : badge(s);
  const ICON = {
    check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    alert: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 4.5v4.5M8 11.2v.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    draft: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2.4"/></svg>',
  };
  let selected = "t60";

  let lastFocus = null;
  async function openPanel(item) {
    $("panelKind").textContent = item.type === "file" ? "Original text from the file" : "How this was worked out";
    if (item.type === "file") {
      const s = item.source;
      $("panelTitle").textContent = s.file;
      $("panelBody").innerHTML = `<p class="xs muted">${esc(shortLoc(s.line))}</p><div id="fileView">Reading…</div>`;
      $("fileView").innerHTML = await fileView(s);
    } else {
      $("panelTitle").textContent = item.title;
      $("panelBody").innerHTML = item.html;
    }
    $("scrim").hidden = false; $("panel").hidden = false;
    $("panelClose").focus();
  }
  function closePanel() {
    $("scrim").hidden = true; $("panel").hidden = true;
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-src]");
    if (b) { if ($("panel").hidden) lastFocus = b; openPanel(REG[+b.dataset.src]); }
  });
  $("panelClose").addEventListener("click", closePanel);
  $("scrim").addEventListener("click", closePanel);
  document.addEventListener("keydown", (e) => {
    if ($("panel").hidden) return;
    if (e.key === "Escape") closePanel();
    if (e.key === "Tab") { // keep keyboard focus inside the panel
      const f = [...$("panel").querySelectorAll("button, [href], input, [tabindex]:not([tabindex='-1'])")];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  async function fileView(s) {
    const entry = source && source.has(s.file);
    const note = s.note ? `<p class="xs"><b>What was taken:</b> <span class="quote">${esc(s.note)}</span></p>` : "";
    if (!entry) return `${note}<p class="xs muted">This figure combines several files (${esc(s.file)}).</p>`;
    const m = String(s.line || "").match(/(\d+)(?:\s*[–-]\s*(\d+))?/);
    const [a, b] = m ? [+m[1], +(m[2] || m[1])] : [0, 0];
    let rows, label;
    if (/\.pdf$/i.test(s.file)) {
      rows = fileCache[s.file] || (fileCache[s.file] = await F.pdfTextItems(await source.bytes(s.file)));
      label = "Text pieces read from the PDF (numbered in reading order):";
    } else {
      if (!fileCache[s.file]) fileCache[s.file] = new TextDecoder(/\.csv$/i.test(s.file) ? "windows-1252" : "utf-8").decode(await source.bytes(s.file)).split(/\r?\n/);
      rows = fileCache[s.file];
      label = "Exactly as written in the file (highlighted line" + (b > a ? "s" : "") + " used):";
    }
    const from = a ? Math.max(1, a - 3) : 1, to = a ? Math.min(rows.length, b + 3) : Math.min(rows.length, 8);
    let out = "";
    for (let i = from; i <= to; i++) out += `<span class="l${i >= a && i <= b ? " hit" : ""}"><span class="ln">${i}</span>${esc(rows[i - 1])}</span>`;
    return `${note}<p class="xs muted">${label}</p><pre class="file">${out}</pre>`;
  }

  // ---------- Saved decisions (this browser only) ----------
  const KEY = () => `cashflow-check:v1:${cfg.id}`;
  function loadState() {
    try { state = JSON.parse(localStorage.getItem(KEY())); } catch (e) { state = null; }
    state = state && typeof state === "object" ? state : {};
    state.values = state.values || {}; state.confirmed = state.confirmed || {}; state.log = state.log || []; state.spotted = state.spotted || {};
    importLegacy();
  }
  // Decisions saved by the earlier version of this page ({ confirmed: { key: value }, log: [...] }) are copied in once.
  function importLegacy() {
    if (!cfg.legacyCheckKey || state.legacyImported) return;
    let old = null;
    try { old = JSON.parse(localStorage.getItem(cfg.legacyCheckKey)); } catch (e) { old = null; }
    state.legacyImported = true;
    if (!old || typeof old.confirmed !== "object" || !Array.isArray(old.log)) { save(); return; }
    for (const e of old.log) if (e && e.time && e.label) state.log.push({ t: e.time, text: `${e.action} "${e.label}" (${e.value}) – earlier version of the page` });
    for (const [key, value] of Object.entries(old.confirmed)) {
      if (typeof value !== "number") continue;
      const last = old.log.filter((e) => e.key === key && e.action === "Confirmed").pop();
      state.values[key] = value;
      state.confirmed[key] = { t: last ? last.time : new Date().toISOString(), value };
    }
    state.log.sort((a, b) => (a.t < b.t ? -1 : 1));
    save();
  }
  const save = () => { try { localStorage.setItem(KEY(), JSON.stringify(state)); } catch (e) { /* storage may be off */ } };
  function log(text) { state.log.push({ t: new Date().toISOString(), text }); save(); renderLog(); }

  // ---------- Assumptions: every number that is NOT in the files ----------
  function defs() {
    const d = cfg.assumptionDefaults, g = pack.green.rows[0], who = cfg.owner, buyer = cfg.buyer;
    return [
      { key: "pricePerKg", ask: (v) => `Will ${who} quote ${F.money(v)}/kg? ${buyer} wants one price fixed for 12 months, so a bulk discount or a cost rise hits every week.`, name: "the price per kg", label: `Price per kg ${who} will offer ${buyer}`, unit: "£/kg", def: pack.archRivalPrice ? pack.archRivalPrice.value : 0, step: 0.05, min: 0,
        reason: `Starting value: what cafés pay now for ${cfg.product}.`, src: pack.archRivalPrice && pack.archRivalPrice.source },
      { key: "greenPricePerKg", ask: (v) => `Is ${F.money(v)}/kg right for the green beans in ${cfg.product} from January?`, name: "the green coffee cost", label: "Green (unroasted) coffee cost per kg", unit: "£/kg", def: g.price, step: 0.05, min: 0,
        reason: `Starting value: the cheapest lot on the price list (${g.code}). The ${cfg.product} recipe is not in the files.`, src: g.source },
      { key: "roastLossPct", ask: (v) => `Does ${cfg.product} lose about ${v}% of its weight when roasted?`, name: "the roasting loss", label: "Weight lost in roasting", unit: "%", def: d.roastLossPct, step: 0.5, min: 0, max: 99, impactAbs: 2,
        reason: "Not in the files. 1 kg of roasted coffee needs 1 ÷ (1 − loss) kg of green beans." },
      { key: "otherCostPerKg", ask: (v) => `What does each extra kg really cost in gas/electricity, staff time and delivery? (using ${F.money(v)}/kg)`, name: "the other cost per kg", label: "Other cost per roasted kg (energy, extra hours, delivery)", unit: "£/kg", def: d.otherCostPerKg, step: 0.1, min: 0,
        reason: "Not in the files. Paid in the week of each delivery." },
      { key: "kgPerCarton", ask: (v) => `How many 1 kg bags fit in one shipping carton? (using ${v})`, name: "the number of bags per carton", label: "1 kg bags per shipping carton", unit: "bags", def: d.kgPerCarton, step: 1, min: 1, impactAbs: 2,
        reason: "Not in the files. Used with the carton price." },
      { key: "buyDaysBefore", ask: (v) => `How far ahead does ${who} buy green coffee and bags? (using ${v} days)`, name: "the buying lead time", label: "Days before each delivery that beans and bags are bought", unit: "days", def: d.buyDaysBefore, step: 1, min: 0, impactAbs: 7,
        reason: `Not in the files. Suppliers are then paid ${pack.profile.supplierTermsDays.value} days after buying.`, src: pack.profile.supplierTermsDays.source },
      { key: "invoiceDelayDays", ask: (v) => `Will ${who} invoice every delivery on the day (using ${v} days' delay), or once a month? Monthly invoicing would push cash in later.`, name: "the invoice delay", label: `Days after each delivery that ${who} sends the invoice`, unit: "days", def: d.invoiceDelayDays, step: 1, min: 0, impactAbs: 7,
        reason: `Not in the files. ${buyer}'s payment clock starts on the invoice date.` },
      { key: "baselineWeeklyIn", ask: (v) => `Will December to March sales look like the bank statements (${F.money(v)} a week)? Christmas and January can be very different.`, name: "the usual weekly money in", label: `Usual money in per week, without ${buyer}`, unit: "£/week", def: Math.round(pack.baseline.weeklyIn.value * 100) / 100, step: 50, min: 0,
        reason: "Starting value: the weekly average of the bank statements. December to March may be different.", src: pack.baseline.weeklyIn.source },
      { key: "baselineWeeklyOut", ask: (v) => `Usual costs are averaged at ${F.money(v)} a week, so lumpy bills (VAT, the card bill, big green-coffee bills) are not on their real dates. Is that close enough?`, name: "the usual weekly cost", label: "Usual costs per week (not counting rent and loan)", unit: "£/week", def: Math.round(pack.baseline.weeklyOut.value * 100) / 100, step: 50, min: 0,
        reason: "Starting value: the weekly average of the bank statements. Lumpy bills such as VAT are spread evenly.", src: pack.baseline.weeklyOut.source },
      { key: "buffer", ask: (v) => `What is the smallest balance ${who} wants to keep for safety? (using ${money(v)})`, name: "the safety level", label: `Lowest bank balance ${who} is comfortable with`, unit: "£", def: d.buffer, step: 500, min: -Infinity, noImpact: true,
        reason: "Only used for the yes/no answer. It does not change the forecast." },
    ];
  }
  const fmtVal = (d, v) => d.unit === "£/kg" ? F.money(v) + " per kg" : d.unit === "£/week" ? money(v) + " a week" : d.unit === "£" ? money(v)
    : d.unit === "%" ? `${+v.toFixed(1)}%` : `${v} ${d.unit}`;
  const isConfirmed = (d) => !!state.confirmed[d.key] && state.confirmed[d.key].value === A[d.key];
  const allConfirmed = () => defs().every(isConfirmed);

  // ---------- Scenarios and engine helpers ----------
  const SCEN = () => [
    { key: "none", name: "No deal", deal: false, termsDays: 0 },
    { key: "t60", name: `Deal, paid in ${pack.offer.termsDays.value} days`, deal: true, termsDays: pack.offer.termsDays.value },
    { key: "t30", name: `Deal, paid in ${cfg.alternativeTermsDays} days`, deal: true, termsDays: cfg.alternativeTermsDays },
  ];
  function daily(input, events) {
    const by = {};
    for (const e of events) if (e.date >= input.startDate && e.date <= input.horizonEnd) by[e.date] = (by[e.date] || 0) + e.amount;
    const out = [];
    let bal = input.openingBalance;
    for (let d = input.startDate; d <= input.horizonEnd; d = F.addDays(d, 1)) { if (by[d]) bal = Math.round((bal + by[d]) * 100) / 100; out.push({ date: d, bal }); }
    return out;
  }
  const lowOf = (series) => series.reduce((lo, p) => (p.bal < lo.bal ? p : lo), series[0]);
  const lowest60 = (over) => F.forecast(F.makeInputs(pack, { ...A, ...over }), SCEN()[1]).lowest.low;

  // Smaller first month: first 4 weekly deliveries at kgFirst, the rest at the offered volume. Uses only F.buildEvents.
  function smallerFirstMonth(kgFirst) {
    const s = SCEN()[1], inp0 = F.makeInputs(pack, A), later = F.addDays(inp0.dealStart, 28);
    // run until 4 weeks after the first full-volume payment, so the low point isn't cut off
    const end = F.addDays(later, A.invoiceDelayDays + s.termsDays + 28);
    const base = { ...inp0, horizonEnd: end > inp0.horizonEnd ? end : inp0.horizonEnd };
    const k = (e) => `${e.date}|${e.kind}|${e.amount}`;
    const small = F.buildEvents({ ...base, kgPerMonth: kgFirst }, s);
    const left = {};
    for (const e of F.buildEvents({ ...base, kgPerMonth: kgFirst, dealStart: later }, s)) left[k(e)] = (left[k(e)] || 0) + 1;
    const firstMonth = small.filter((e) => { if (left[k(e)]) { left[k(e)]--; return false; } return true; });
    const events = F.buildEvents({ ...base, dealStart: later }, s).concat(firstMonth);
    const series = daily(base, events);
    const first = events.filter((e) => e.kind === "steamline-receipt").map((e) => e.date).sort()[0];
    return { low: lowOf(series), first, horizonEnd: base.horizonEnd };
  }

  // ---------- Voice tools: the agent only knows what these return. Every call is logged under the voice panel. ----------
  const srcText = (x) => !x ? null : typeof x === "string" ? x : `${x.file}${x.line ? ", line " + x.line : ""}`;
  function summarise(vin, scenario) {
    const events = F.buildEvents(vin, scenario).filter((e) => e.date >= vin.startDate && e.date <= vin.horizonEnd);
    const series = daily(vin, events);
    const low = series.reduce((a, p) => (p.bal < a.bal ? p : a), series[0]);
    const back = series.find((p) => p.date > low.date && p.bal >= 0);
    const first = events.filter((e) => e.kind === "steamline-receipt").map((e) => e.date).sort()[0] || null;
    const supplierBefore = events.filter((e) => e.kind.startsWith("supplier-") && (!first || e.date < first)).reduce((a, e) => a - e.amount, 0);
    return {
      lowest_balance: money(low.bal), lowest_balance_date: F.prettyDate(low.date),
      days_below_zero: series.filter((p) => p.bal < 0).length,
      largest_shortfall: money(Math.max(0, -low.bal)),
      recovery_date: low.bal >= 0 ? "not needed: never below £0" : back ? F.prettyDate(back.date) : `not within the forecast (ends ${F.prettyDate(vin.horizonEnd)})`,
      supplier_payments_before_first_steamline_payment: first ? money(supplierBefore) : "none (no deal)",
      first_steamline_payment_date: first ? F.prettyDate(first) : "none (no deal)",
    };
  }
  const unconfirmed = () => defs().filter((d) => !isConfirmed(d)).map((d) => d.label);
  const assumptionsUsed = (over) => defs().map((d) => {
    const v = over && d.key in over ? over[d.key] : A[d.key];
    return { name: d.label, value: fmtVal(d, v), source: d.src && !isConfirmed(d) ? `starting value from ${srcText(d.src)}; assumption – not confirmed by ${cfg.accountant}`
      : isConfirmed(d) ? `confirmed by ${cfg.accountant}` : `assumption – not confirmed by ${cfg.accountant}` };
  });
  function logTool(name, params, out) {
    const li = document.createElement("li");
    const pre = document.createElement("pre");
    pre.style.whiteSpace = "pre-wrap"; pre.style.fontSize = "12px";
    pre.textContent = `${new Date().toLocaleTimeString("en-GB")}  ${name}(${JSON.stringify(params || {})})\n→ ${out}`;
    li.appendChild(pre); $("voiceLog").appendChild(li);
    return out;
  }
  const NOT_LOADED = "The client files are not loaded yet. Ask the user to wait for the page to load or pick the zip file.";
  function runForecastTool(params) {
    if (!pack) return logTool("run_forecast", params, NOT_LOADED);
    const terms = Number(params && params.customer_terms_days), price = Number(params && params.price_per_kg), kg = Number(params && params.kg_per_month);
    if (!(terms >= 0 && terms <= 365) || !(price > 0 && price < 1000) || !(kg > 0 && kg < 100000))
      return logTool("run_forecast", params, "Please give customer_terms_days (0 to 365), price_per_kg in pounds (more than 0) and kg_per_month (more than 0).");
    const vin = F.makeInputs(pack, { ...A, pricePerKg: price });
    vin.kgPerMonth = kg;
    const extra = terms - Math.max(pack.offer.termsDays.value, cfg.alternativeTermsDays);
    if (extra > 0) vin.horizonEnd = F.addDays(vin.horizonEnd, Math.ceil(extra / 7) * 7);
    const out = JSON.stringify({
      inputs: { customer_terms_days: terms, price_per_kg: F.money(price), kg_per_month: kg },
      with_deal: summarise(vin, { deal: true, termsDays: terms }),
      no_deal: summarise(vin, { deal: false, termsDays: 0 }),
      assumptions_used: assumptionsUsed({ pricePerKg: price }),
      fiona_checks_still_unconfirmed: unconfirmed(),
      note: `Draft figures. ${cfg.accountant} must check them before ${cfg.owner} relies on them.`,
    });
    return logTool("run_forecast", params, out);
  }
  function getSituation() {
    if (!pack) return logTool("get_situation", {}, NOT_LOADED);
    const rows = pack.bankRows, last = rows[rows.length - 1];
    const o = pack.offer, pr = pack.profile;
    const out = JSON.stringify({
      todays_cash_balance: money(pack.opening.value), balance_date: F.prettyDate(pack.opening.date), balance_source: srcText(pack.opening.source),
      last_bank_row: `${F.prettyDate(last.date)} ${last.desc}`,
      three_months_money_in: money(rows.reduce((a, r) => a + r.credit, 0)),
      three_months_money_out: money(rows.reduce((a, r) => a + r.debit, 0)),
      three_months_period: `${F.prettyDate(rows[0].date)} to ${F.prettyDate(last.date)}`, three_months_source: pack.bankFiles.join(", "),
      steamline_offer: {
        kg_per_month: o.kgPerMonth.value, first_delivery: F.prettyDate(o.startDate.value), deliveries: "weekly",
        payment_terms_days_from_invoice: o.termsDays.value, cafes: o.cafes ? o.cafes.value : "not stated",
        source: srcText(o.termsDays.source),
      },
      supplier_payment_terms: {
        green_coffee_suppliers_days: pr.supplierTermsDays.value, source: srcText(pr.supplierTermsDays.source),
        packaging_supplier_days: pack.packaging.termsDays ? pack.packaging.termsDays.value : "not stated",
      },
      open_risks: [
        ...(pack.spotted || []).map((x) => `Possible fake request to change bank details from ${x.lookalikeDomain} (usual: ${x.usualDomain}). Status: ${(state.spotted[x.id] && state.spotted[x.id].status) || "not yet decided"} – payment held for ${cfg.accountant} to check.`),
        ...(pack.green.validTo ? [`Green-coffee prices only agreed until ${F.prettyDate(pack.green.validTo.value)}.`] : []),
        `${unconfirmed().length} of ${defs().length} assumptions not yet confirmed by ${cfg.accountant}.`,
        "Not known from the files: roasting capacity, whether Steamline can pay on time, VAT timing.",
      ],
    });
    return logTool("get_situation", {}, out);
  }
  function whatWouldChange() {
    if (!pack) return logTool("what_would_change_the_answer", {}, NOT_LOADED);
    const terms0 = pack.offer.termsDays.value;
    const low = (over, terms = terms0) => F.forecast(F.makeInputs(pack, { ...A, ...over }), { deal: true, termsDays: terms }).lowest.low;
    const solve = (key, lo, hi) => { // value where the lowest balance crosses £0
      const fl = low({ [key]: lo }), fh = low({ [key]: hi });
      if (Math.sign(fl) === Math.sign(fh)) return null;
      for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Math.sign(low({ [key]: m })) === Math.sign(fl)) lo = m; else hi = m; }
      return (lo + hi) / 2;
    };
    const cost = solve("greenPricePerKg", 0, 200), price = solve("pricePerKg", 0.01, 200);
    let maxTerms = null;
    for (let t = 0; t <= terms0; t++) if (low({}, t) >= 0) maxTerms = t;
    const out = JSON.stringify({
      current: { lowest_balance_on_offered_terms: money(low({})), price_per_kg: F.money(A.pricePerKg), green_coffee_cost_per_kg: F.money(A.greenPricePerKg), payment_terms_days: terms0 },
      green_coffee_cost_per_kg_where_lowest_balance_crosses_zero: cost == null ? "no crossing between £0 and £200" : F.money(cost),
      price_per_kg_where_lowest_balance_crosses_zero: price == null ? "no crossing between £0 and £200" : F.money(price),
      longest_payment_terms_days_that_keep_balance_above_zero: maxTerms == null ? "none: below £0 even if paid on delivery" : maxTerms,
      note: "Each figure changes one number at a time and keeps all the other assumptions as they are now.",
    });
    return logTool("what_would_change_the_answer", {}, out);
  }
  window.getSituationTool = getSituation;
  window.whatWouldChangeTool = whatWouldChange;
  window.runForecastTool = runForecastTool;
  const showVoice = () => $("voicePanel").classList.toggle("hidden", !$("agentId").value.trim());
  $("agentId").addEventListener("input", showVoice);
  showVoice();

  // ---------- Load ----------
  const PACK_URL = "https://github.com/1337Xcode/alfrd-keane-keith-pack/releases/download/v1.0/keane-keith-pack-full.zip";
  // On open: try the original pack zip; browsers usually block that (CORS), so fall back to the unchanged Larkhall files in data/.
  async function autoLoad() {
    $("loadError").textContent = ""; $("loadStatus").textContent = "Loading Larkhall's files…";
    let src = null, how = "";
    try { const r = await fetch(PACK_URL); if (!r.ok) throw new Error(r.status); src = F.zipSource(await r.arrayBuffer()); how = "the pack zip"; }
    catch (e) { try { src = await F.urlSource("data/"); how = "data/ (unchanged copies of the pack files)"; } catch (e2) { src = null; } }
    if (!src) { $("loadStatus").textContent = "Couldn't load the files automatically. Choose the pack zip below."; return; }
    await loadFrom(src, how);
  }
  $("zip").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    await loadFrom(F.zipSource(await f.arrayBuffer()), f.name);
  });
  async function loadFrom(src, how) {
    $("loadError").textContent = ""; $("loadStatus").textContent = "Reading the files…";
    try {
      source = src;
      pack = await F.loadPack(src, window.DEFAULT_CLIENT);
      cfg = pack.config;
      loadState();
      for (const d of defs()) A[d.key] = typeof state.values[d.key] === "number" ? state.values[d.key] : d.def;
      renderStatic();
      recalc();
      $("flow").classList.remove("hidden"); document.body.classList.add("loaded"); observeSteps();
      $("loadStatus").textContent = `Read ${pack.bankRows.length} bank lines, ${pack.files.emails.length} emails, 2 price lists, ${pack.files.invoices.length} sales invoices and the profile.`;
      $("loadStatus").textContent += ` (Loaded from ${how}.)`;
    } catch (err) {
      $("loadStatus").textContent = "";
      $("loadError").textContent = "Could not read the files: " + err.message;
    }
  }
  autoLoad();

  function renderStatic() {
    $("clientName").textContent = "Client: " + cfg.business;
    $("introTitle").textContent = `Can ${cfg.owner} afford it?`;
    document.querySelector(".lead").textContent = `For ${cfg.accountant}: open ${cfg.owner}'s files, check what was found, confirm the assumptions, then copy a checked answer for ${cfg.owner}.`;
    $("h1").textContent = `Question from ${cfg.owner}`;
    $("h5").textContent = `Spotted for ${cfg.accountant}`;
    $("h6").textContent = `Answer for ${cfg.owner}`;
    $("railMaya").textContent = `Answer for ${cfg.owner}`;
    renderQuestion(); renderRead(); renderSpotted(); renderOther(); renderLog();
  }

  function recalc() {
    inp = F.makeInputs(pack, A);
    results = SCEN().map((s) => ({ ...s, r: F.forecast(inp, s), events: F.buildEvents(inp, s) }));
    results.forEach((x) => { x.series = daily(inp, x.events); });
    renderStatus(); renderVerdict(); renderScenarios(); renderChart(); renderAssumptions(); renderMaya();
  }

  // Highlight the step in view (rail on desktop, stepper on mobile)
  let observer = null;
  function observeSteps() {
    if (observer || !("IntersectionObserver" in window)) return;
    const links = [...document.querySelectorAll(".rail a")];
    const mark = (id) => links.forEach((a) => (a.dataset.step === id ? a.setAttribute("aria-current", "step") : a.removeAttribute("aria-current")));
    observer = new IntersectionObserver((entries) => { entries.forEach((e) => { if (e.isIntersecting) mark(e.target.id); }); }, { rootMargin: "-30% 0px -60% 0px" });
    document.querySelectorAll("section.step").forEach((s) => observer.observe(s));
    mark("step1");
  }

  // ---------- 1. Question ----------
  function renderQuestion() {
    const o = pack.offer, kgWeek = (o.kgPerMonth.value * 12) / 52;
    const fixed = /12-month/i.test(o.termsDays.source.note) && /fixed/i.test(o.termsDays.source.note);
    $("question").innerHTML = `
      <p class="quote-maya"><q>${esc(o.comment ? o.comment.value : "")}</q>${o.comment ? badge(o.comment.source) : ""}</p>
      <p class="muted" style="max-width:44rem">Forwarded by ${esc(cfg.owner)} on <span class="tnum">${day(o.sentOn.value)}</span>${badge(o.sentOn.source)}, with an offer from ${esc(o.originalFrom ? o.originalFrom.value : cfg.buyer)}${o.originalFrom ? badge(o.originalFrom.source) : ""}.
        What ${esc(cfg.owner)} needs to know: <b style="color:var(--ink)">can the business afford to take the ${esc(cfg.buyer)} deal before ${esc(cfg.buyer)} pays?</b></p>
      <dl class="terms">
        <dt>Volume</dt><dd class="tnum">About ${o.kgPerMonth.value.toLocaleString("en-GB")} kg a month${badge(o.kgPerMonth.source)} <span class="muted xs" style="font-weight:400">(about ${Math.round(kgWeek)} kg a week,${calcBadge("Kilos per week", `<p>${o.kgPerMonth.value.toLocaleString("en-GB")} kg a month × 12 months ÷ 52 weeks = <b>${kgWeek.toFixed(1)} kg a week</b>.</p><p>${badge(o.kgPerMonth.source)}</p>`)})</span></dd>
        <dt>Deliveries</dt><dd class="tnum">Weekly from ${longDay(o.startDate.value)}${badge(o.startDate.source)}</dd>
        <dt>Payment</dt><dd class="tnum">${o.termsDays.value} days from invoice${badge(o.termsDays.source)}</dd>
        ${fixed ? `<dt>Contract</dt><dd>12 months, one price fixed for the year${badge(o.termsDays.source)}</dd>` : ""}
        ${o.cafes ? `<dt>Customer</dt><dd class="tnum">${o.cafes.value} cafés${badge(o.cafes.source)}</dd>` : ""}
        ${o.replyBy ? `<dt>Reply needed by</dt><dd class="tnum">${longDay(o.replyBy.value)}${badge(o.replyBy.source)}</dd>` : ""}
      </dl>`;
  }

  // ---------- 2. What I read ----------
  function renderRead() {
    const p = pack.profile, bag = F.packagingRow(pack, cfg.packaging.bag), carton = F.packagingRow(pack, cfg.packaging.carton);
    const item = (t) => `<span class="item tnum">${t}</span>`;
    const rows = [
      [`Bank statements (${pack.bankFiles.length} CSV files)`,
        item(`Opening balance ${money(pack.opening.value)} on ${day(pack.opening.date)}${badge(pack.opening.source)}`) +
        pack.monthEnds.map((m) => item(`${day(m.date)}: ${money(m.balance)}${badge(m.source)}`)).join("") +
        item(`Rent paid ${pack.rentRows.length} times${pack.rentRows.map((r) => badge({ file: r.file, line: `${r.line}`, note: r.desc })).join("")}`) +
        item(`Loan paid ${pack.loanRows.length} times${pack.loanRows.map((r) => badge({ file: r.file, line: `${r.line}`, note: r.desc })).join("")}`) +
        item(`Weekly averages ${money(pack.baseline.weeklyIn.value)} in, ${money(pack.baseline.weeklyOut.value)} out${calcBadge("Weekly averages", `<p>All money in, and all money out except rent and loan, across every bank statement, divided by ${pack.baseline.weeks.toFixed(1)} weeks.</p><p>Money in: <b>${money(pack.baseline.weeklyIn.value)}</b> a week. Money out: <b>${money(pack.baseline.weeklyOut.value)}</b> a week.</p><p class="muted xs">${esc(pack.baseline.weeklyIn.source.note)}</p>`)}`)],
      [pack.files.profile.split("/").pop(),
        item(`Rent ${money(p.rent.value)} on the ${p.rent.day}${p.rent.day === 1 ? "st" : "th"}${badge(p.rent.source)}`) +
        item(`Loan ${money(p.loan.value)} on the ${p.loan.day}th${badge(p.loan.source)}`) +
        item(`Supplier terms ${p.supplierTermsDays.value} days${badge(p.supplierTermsDays.source)}`)],
      [`${cfg.buyer} email`, item(`The offer terms in step 1${badge(pack.offer.kgPerMonth.source)}`)],
      [`Green coffee price list`,
        pack.green.rows.map((r) => item(`${esc(r.code)} ${F.money(r.price)}/kg${badge(r.source)}`)).join("") +
        (pack.green.validTo ? item(`Valid until ${day(pack.green.validTo.value)}${badge(pack.green.validTo.source)}`) : "")],
      [`Packaging price list`,
        item(`1 kg bags ${money(bag.price)} per 1,000${badge(bag.source)}`) + item(`Cartons ${money(carton.price)} per 100${badge(carton.source)}`) +
        (pack.packaging.vatPct ? item(`VAT ${pack.packaging.vatPct.value}%${badge(pack.packaging.vatPct.source)}`) : "") +
        (pack.packaging.termsDays ? item(`Terms ${pack.packaging.termsDays.value} days${badge(pack.packaging.termsDays.source)}`) : "")],
    ];
    if (pack.archRivalPrice) rows.push([`Sales invoice ${pack.archRivalPrice.source.file.split("/").pop()}`, item(`${esc(cfg.product)} at ${F.money(pack.archRivalPrice.value)}/kg, the latest café price of ${pack.files.invoices.length} invoices checked${badge(pack.archRivalPrice.source)}`)]);
    if (pack.holidaySource) rows.push(["Bank holidays", item(`Rent and loan move to the next working day${badge(pack.holidaySource)}`)]);
    rows.push([`${pack.files.emails.length} emails`, item("Checked for requests to change bank details (step 5)")]);
    $("read").innerHTML = rows.map(([t, what]) => `<li><div class="file">${esc(t)}</div><div class="what">${what}</div></li>`).join("");
  }

  // ---------- Check status (in the answer panel) ----------
  function renderStatus() {
    const ds = defs(), n = ds.filter(isConfirmed).length, el = $("checkStatus");
    if (n === ds.length) {
      const last = ds.map((d) => state.confirmed[d.key].t).sort().pop(), dt = new Date(last);
      const when = dt.toDateString() === new Date().toDateString() ? dt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : time(last);
      el.className = "check ok"; el.innerHTML = `${ICON.check} Checked by ${esc(cfg.accountant)} at ${esc(when)}`;
    } else {
      el.className = "check draft"; el.innerHTML = `${ICON.draft} Draft – not checked by ${esc(cfg.accountant)} (${n} of ${ds.length} confirmed)`;
    }
  }

  // ---------- 3. Answer ----------
  const gap = (low) => Math.max(0, A.buffer - low);
  const relPay = (low, first) => { const n = F.daysBetween(low, first); return n > 0 ? `${n} day${n > 1 ? "s" : ""} before` : n < 0 ? `${-n} day${n < -1 ? "s" : ""} after` : "on the day of"; };
  const dayLong = (s) => F.toDate(s).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const short = (x) => (x.deal ? `${x.termsDays} days` : "No deal");
  function lowCalc(x) {
    const w = x.r.lowest;
    const rows = w.items.map((e) => `<tr><td class="tnum">${day(e.date)}</td><td>${esc(e.label)}</td><td class="n">${money(e.amount)}</td><td>${srcAny(e.source)}</td></tr>`).join("");
    return calcBadge(`${x.name}: lowest balance`, `<p>Start: ${money(inp.openingBalance)} in the bank on ${day(pack.opening.date)}${badge(pack.opening.source)}.</p>
      <p>Every payment in and out is added day by day. The balance is lowest at the end of <b>${longDay(w.lowDate)}</b>: <b>${money(w.low)}</b>.</p>
      <p>Payments in that week:</p><div class="tablewrap"><table><tr><th>Date</th><th>What</th><th class="n">Amount</th><th>Source</th></tr>${rows}</table></div>`);
  }
  function firstCalc(x) {
    const o = pack.offer;
    return calcBadge(`${x.name}: first ${cfg.buyer} payment`, `<p>First delivery ${longDay(o.startDate.value)}${badge(o.startDate.source)}</p>
      <p>+ ${A.invoiceDelayDays} days until the invoice ${assumeBadge}</p>
      <p>+ ${x.termsDays} days to pay ${x.termsDays === o.termsDays.value ? badge(o.termsDays.source) : '<span class="tag plain">option being tested</span>'}</p>
      <p>= <b>${longDay(x.r.firstReceipt)}</b></p>`);
  }
  function renderVerdict() {
    const [, d60, d30] = results, terms = pack.offer.termsDays.value, s60 = gap(d60.r.lowest.low);
    $("verdictChip").className = "chip " + (s60 > 0 ? "bad" : "good");
    $("verdictChip").innerHTML = s60 > 0 ? `${ICON.alert} Shortfall` : `${ICON.check} Stays above ${money(A.buffer)}`;
    $("verdict").innerHTML = s60 > 0
      ? `Not on ${terms}-day terms. ${esc(cfg.owner)} would be <span class="tnum">${money(s60)}</span> short on <span class="tnum">${dayLong(d60.r.lowest.lowDate)}</span>.`
      : `Yes, on ${terms}-day terms. ${esc(cfg.owner)}'s balance stays above <span class="tnum">${money(A.buffer)}</span>.`;
    const alt = gap(d30.r.lowest.low) > 0
      ? `On ${d30.termsDays}-day terms ${esc(cfg.owner)} would still be about ${money(gap(d30.r.lowest.low))} short.`
      : `On ${d30.termsDays}-day terms the balance stays above ${money(A.buffer)}: the lowest point is ${money(d30.r.lowest.low)} on ${day(d30.r.lowest.lowDate)}.`;
    $("verdictSub").innerHTML = (s60 > 0
      ? `The lowest point comes ${relPay(d60.r.lowest.lowDate, d60.r.firstReceipt)} ${esc(cfg.buyer)}'s first payment on ${longDay(d60.r.firstReceipt)}. `
      : `The lowest point is ${money(d60.r.lowest.low)} on ${longDay(d60.r.lowest.lowDate)}. `) + alt;
  }
  function renderScenarios() {
    const sel = (x) => (x.key === selected ? " sel" : "");
    const cells = (f) => results.map((x) => `<td class="col anim${sel(x)}" data-col="${x.key}">${f(x)}</td>`).join("");
    $("scenarios").innerHTML = `<table class="scen"><thead><tr><th scope="col"><span class="muted xs" style="font-weight:400">Scenario</span></th>${results.map((x) => `<th scope="col" class="anim${sel(x)}" data-col="${x.key}"><button type="button" data-select="${x.key}" aria-pressed="${x.key === selected}">${esc(short(x))}</button></th>`).join("")}</tr></thead>
      <tbody>
        <tr><th scope="row">Lowest balance</th>${cells((x) => `<span class="big tnum${x.r.lowest.low < A.buffer ? " neg" : ""}">${money(x.r.lowest.low)}</span>${lowCalc(x)}`)}</tr>
        <tr><th scope="row">Date</th>${cells((x) => `<span class="tnum">${longDay(x.r.lowest.lowDate)}</span>`)}</tr>
        <tr><th scope="row">First ${esc(cfg.buyer)} payment</th>${cells((x) => x.r.firstReceipt ? `<span class="tnum">${longDay(x.r.firstReceipt)}</span>${firstCalc(x)}` : '<span class="muted">None</span>')}</tr>
        <tr><th scope="row">Result</th>${cells((x) => gap(x.r.lowest.low) > 0 ? `<span class="neg">Shortfall</span>` : `<span>Stays above ${money(A.buffer)}</span>`)}</tr>
      </tbody></table>`;
    $("breakEven").innerHTML = greenBreakEven();
  }
  $("scenarios").addEventListener("click", (e) => {
    if (e.target.closest("[data-src]")) return;
    const c = e.target.closest("[data-col],[data-select]");
    if (!c) return;
    selected = c.dataset.select || c.dataset.col;
    renderScenarios(); renderChart();
    const b = document.querySelector(`[data-select="${selected}"]`); if (b && e.target.closest("[data-select]")) b.focus();
  });

  // Green-coffee cost per kg at which the 60-day lowest balance first drops below £0 (higher cost = lower balance).
  function greenBreakEven() {
    const at = (greenPricePerKg) => lowest60({ greenPricePerKg });
    if (at(0) < 0) return "Even if green coffee were free, the lowest balance on 60-day terms would still be below £0.";
    let lo = 0, hi = 1000;
    if (at(hi) >= 0) return "The lowest balance on 60-day terms stays above £0 for any green-coffee cost up to £1,000 per kg.";
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (at(mid) < 0) hi = mid; else lo = mid; }
    const now = A.greenPricePerKg;
    return `On 60-day terms the lowest balance drops below £0 once green coffee costs more than about <b class="tnum">${F.money(lo)} per kg</b>` +
      (now > lo ? ` — so at the assumed ${F.money(now)} it is already below £0.` : ` (assumed: ${F.money(now)}).`);
  }

  function belowPeriods(series) {
    const below = series.filter((p) => p.bal < 0);
    return below.length ? { from: below[0].date, to: below[below.length - 1].date, days: below.length } : null;
  }
  function gapOf(x) {
    if (!x.deal || !x.r.firstReceipt) return null;
    const firstBill = x.events.filter((e) => e.kind === "supplier-green" || e.kind === "supplier-packaging").map((e) => e.date).sort()[0];
    return firstBill && firstBill < x.r.firstReceipt ? { from: firstBill, to: x.r.firstReceipt } : null;
  }
  function renderChart() {
    const labels = results[0].series.map((p) => day(p.date));
    const idx = (d) => results[0].series.findIndex((p) => p.date === d);
    const terms = pack.offer.termsDays.value;
    const look = { none: { c: "#5B6773", dash: [4, 4], w: 1.5 }, t60: { c: "#17212B", dash: [], w: 2 }, t30: { c: "#0F6B5C", dash: [], w: 2 } };
    const selX = results.find((x) => x.key === selected) || results[1], g = gapOf(selX);
    $("chartSummary").innerHTML = "<p><b>In words</b></p><ul>" + results.map((x) => {
      const b = belowPeriods(x.series);
      return `<li class="tnum"><b>${esc(x.name)}:</b> ${b ? `below £0 from ${day(b.from)} to ${day(b.to)} (${b.days} days)` : "never below £0"}; lowest ${money(x.r.lowest.low)} on ${day(x.r.lowest.lowDate)}${x.r.firstReceipt ? `; first ${esc(cfg.buyer)} payment ${day(x.r.firstReceipt)}` : ""}.</li>`;
    }).join("") + (g ? `<li>Shaded on the chart (${esc(selX.name)}): ${esc(cfg.owner)} pays suppliers from ${day(g.from)} but ${esc(cfg.buyer)} first pays on ${day(g.to)}.</li>` : "") + "</ul>";
    const weeks = results[0].r.weeks;
    $("chartTable").innerHTML = `<table><caption class="muted xs" style="text-align:left;padding-bottom:8px">Lowest balance in each week</caption>
      <tr><th>Week starting</th>${results.map((x) => `<th class="n">${esc(short(x))}</th>`).join("")}</tr>` +
      weeks.map((w, i) => `<tr><td class="tnum">${day(w.start)}</td>${results.map((x) => { const c = x.r.weeks[i];
        return `<td class="n">${money(c.low)}${x.r.lowest === c ? " (lowest)" : ""}${x.r.firstReceipt && c.start <= x.r.firstReceipt && c.end >= x.r.firstReceipt ? " (first payment)" : ""}</td>`; }).join("")}</tr>`).join("") + "</table>";
    if (!window.Chart) { $("chartBox").innerHTML = '<p class="muted">The chart could not load (it needs Chart.js from the internet). The summary and table below show the same numbers.</p>'; return; }
    const C = window.Chart;
    C.defaults.font.family = getComputedStyle(document.body).fontFamily; C.defaults.font.size = 12; C.defaults.color = "#5B6773";
    const ds = results.map((x) => ({ label: x.name, key: x.key, data: x.series.map((p) => p.bal), borderColor: look[x.key].c, borderDash: look[x.key].dash, borderWidth: look[x.key].w + (x.key === selected ? 0.5 : 0), pointRadius: 0, pointHoverRadius: 3, tension: 0, fill: false }));
    const overlay = {
      id: "overlay",
      beforeDatasetsDraw(ch) {
        const { ctx, chartArea: a, scales: { x, y } } = ch, narrow = ch.width < 520;
        ctx.save();
        if (g) {
          const x1 = x.getPixelForValue(idx(g.from)), x2 = x.getPixelForValue(idx(g.to));
          ctx.fillStyle = "#FDECEA"; ctx.fillRect(x1, a.top, Math.max(2, x2 - x1), a.bottom - a.top);
          ctx.fillStyle = "#B42318"; ctx.font = `600 12px ${C.defaults.font.family}`; ctx.textBaseline = "top";
          const txt = narrow ? "Suppliers paid first" : "Paying suppliers before Steamline pays".replace("Steamline", cfg.buyer);
          ctx.textAlign = x1 + ctx.measureText(txt).width + 6 > a.right ? "right" : "left";
          ctx.fillText(txt, ctx.textAlign === "left" ? x1 + 6 : Math.max(x2 - 6, a.left + ctx.measureText(txt).width + 4), a.top + 6);
        }
        const y0 = y.getPixelForValue(0);
        if (y0 >= a.top && y0 <= a.bottom) { ctx.strokeStyle = "#17212B"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.left, y0); ctx.lineTo(a.right, y0); ctx.stroke(); ctx.fillStyle = "#17212B"; ctx.textAlign = "left"; ctx.textBaseline = "bottom"; ctx.font = `12px ${C.defaults.font.family}`; ctx.fillText("£0", a.left + 4, y0 - 3); }
        ctx.restore();
      },
      afterDatasetsDraw(ch) {
        const { ctx, chartArea: a, scales: { x, y } } = ch, narrow = ch.width < 520;
        ctx.save(); ctx.font = `600 12px ${C.defaults.font.family}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        const ends = ch.data.datasets.map((d, i) => { const m = ch.getDatasetMeta(i).data; const p = m[m.length - 1]; return { y: p.y, x: p.x, text: short(results[i]), c: d.borderColor }; }).sort((p, q) => p.y - q.y);
        for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
        ends.forEach((e) => { ctx.fillStyle = e.c; ctx.fillText(e.text, e.x + 6, e.y); });
        const lowP = { x: x.getPixelForValue(idx(selX.r.lowest.lowDate)), y: y.getPixelForValue(selX.r.lowest.low) };
        ctx.fillStyle = "#B42318"; ctx.beginPath(); ctx.arc(lowP.x, lowP.y, 4, 0, 7); ctx.fill();
        ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(`Lowest ${money(selX.r.lowest.low)}`, Math.min(Math.max(lowP.x, a.left + 50), a.right - 50), Math.min(lowP.y + 8, a.bottom - 16));
        if (selX.r.firstReceipt) { const i = idx(selX.r.firstReceipt); const p = { x: x.getPixelForValue(i), y: y.getPixelForValue(selX.series[i].bal) }; ctx.strokeStyle = "#0F6B5C"; ctx.lineWidth = 2; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#0F6B5C"; ctx.textBaseline = "bottom"; ctx.fillText(narrow ? "First payment" : `First ${cfg.buyer} payment`, Math.min(Math.max(p.x, a.left + 60), a.right - 60), p.y - 8); }
        ctx.restore();
      },
    };
    if (chart) chart.destroy();
    chart = new C($("chart"), {
      type: "line", data: { labels, datasets: ds }, plugins: [overlay],
      options: { animation: false, responsive: true, maintainAspectRatio: false, layout: { padding: { right: 64, top: 8 } },
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${short(results[c.datasetIndex])}: ${money(c.parsed.y)}` } } },
        scales: { y: { border: { display: false }, grid: { color: "#DDE3EA", drawTicks: false }, ticks: { maxTicksLimit: 3, padding: 8, callback: (v) => money(v) } },
          x: { border: { color: "#DDE3EA" }, grid: { display: false }, ticks: { maxTicksLimit: 7, autoSkip: true, autoSkipPadding: 24, maxRotation: 0, callback(v) { const l = this.getLabelForValue(v); return $("chartBox").clientWidth < 520 ? l.replace(/ \d{4}$/, "") : l; } } } } },
    });
  }
  $("tableToggle").addEventListener("click", () => {
    const open = $("tableToggle").getAttribute("aria-expanded") === "true";
    $("tableToggle").setAttribute("aria-expanded", String(!open));
    $("tableToggle").textContent = open ? "Show as table" : "Hide table";
    $("chartTable").classList.toggle("hidden", open);
  });

  // ---------- 4. What I'm not sure about ----------
  function impacts() {
    const base = results[1].r.lowest.low;
    return defs().map((d) => {
      if (d.noImpact) return { d, impact: -1 };
      const v = A[d.key], delta = d.impactAbs || Math.abs(v) * 0.1 || d.step;
      const clamp = (x) => Math.min(d.max == null ? Infinity : d.max, Math.max(d.min, x));
      const up = lowest60({ [d.key]: clamp(v + delta) }) - base, down = lowest60({ [d.key]: clamp(v - delta) }) - base;
      return { d, impact: Math.max(Math.abs(up), Math.abs(down)), delta, up, down };
    }).sort((a, b) => b.impact - a.impact);
  }
  function breakEven(x) {
    const d = x.d, v = A[d.key], base = results[1].r.lowest.low, f = (t) => lowest60({ [d.key]: t }) - A.buffer;
    const helpsUp = x.up > x.down; // raising this number raises the lowest balance
    const short = base < A.buffer;
    const goUp = short ? helpsUp : !helpsUp;
    const far = goUp ? Math.min(d.max == null ? Infinity : d.max, Math.max(v * 10, v + x.delta * 50)) : d.min;
    if (Math.sign(f(far)) === Math.sign(f(v)) || f(far) === 0 && f(v) === 0) return `Changing this number alone can't ${short ? "close" : "open"} a gap.`;
    let lo = v, hi = far;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (Math.sign(f(mid)) === Math.sign(f(v))) lo = mid; else hi = mid; }
    const X = d.unit === "days" || d.unit === "bags" ? Math.round(hi) : hi;
    const move = goUp ? "rises above" : "falls below";
    return short
      ? `${cfg.owner} stays short unless ${d.name} ${move} ${fmtVal(d, X)} (now ${fmtVal(d, v)}).`
      : `If ${d.name} ${move} ${fmtVal(d, X)}, ${cfg.owner} runs short (now ${fmtVal(d, v)}).`;
  }
  function renderAssumptions() {
    const focused = document.activeElement && document.activeElement.id;
    const list = impacts();
    $("assumptions").innerHTML = list.map((x, i) => {
      const d = x.d, c = state.confirmed[d.key], ok = isConfirmed(d), changed = c && !ok;
      const deltaTxt = d.impactAbs ? `${d.impactAbs} ${d.unit === "%" ? "points" : d.unit}` : "10%";
      return `<div class="a-item anim${i === 0 ? " top" : ""}">
        <div>
          <div class="a-name"><label for="a_${d.key}">${esc(d.label)}</label><span class="tag">Assumption</span><span class="rank">${d.noImpact ? "Answer setting" : i === 0 ? "Biggest effect" : "#" + (i + 1)}</span></div>
          <p class="a-text" id="r_${d.key}">${esc(d.reason)}${d.src ? badge(d.src) : ""}</p>
          <p class="a-text">Question for ${esc(cfg.accountant)}: ${esc(d.ask(A[d.key]))}</p>
          ${d.noImpact ? "" : `<p class="a-text">Effect: ${deltaTxt} higher or lower moves the lowest ${pack.offer.termsDays.value}-day balance by about <b class="tnum" style="color:var(--ink)">${money(x.impact)}</b>.</p>`}
        </div>
        <div>
          <div class="a-ctrl"><input type="number" id="a_${d.key}" data-key="${d.key}" step="${d.step}" value="${A[d.key]}"${isFinite(d.min) ? ` min="${d.min}"` : ""}${d.max != null ? ` max="${d.max}"` : ""} aria-describedby="r_${d.key}">
            <span class="unit">${esc(d.unit)}</span>
            <button type="button" class="btn anim" data-confirm="${d.key}" aria-pressed="${ok}" aria-label="Confirm: ${esc(d.label)}">${ok ? "Confirmed" : "Confirm"}</button>
            <button type="button" class="btn quiet" data-change="${d.key}" aria-label="Change value: ${esc(d.label)}">Change value</button></div>
          <p class="a-state ${ok ? "ok" : changed ? "changed" : ""}">${ok ? `Confirmed by ${esc(cfg.accountant)}, ${esc(time(c.t))}` : changed ? "Changed – confirm to lock in" : "Not checked yet"}</p>
        </div>
        <span class="err-msg" id="e_${d.key}" role="alert"></span>
        ${i === 0 ? `<p class="breakeven">${esc(breakEven(x))}</p>` : ""}</div>`;
    }).join("");
    if (focused && $(focused)) $(focused).focus();
  }
  $("assumptions").addEventListener("change", (e) => {
    const el = e.target.closest("input[data-key]");
    if (!el) return;
    const d = defs().find((x) => x.key === el.dataset.key), v = parseFloat(el.value);
    const ok = !isNaN(v) && v >= d.min && (d.max == null || v <= d.max);
    el.setAttribute("aria-invalid", String(!ok));
    $("e_" + d.key).textContent = ok ? "" : `Not used: enter a number${isFinite(d.min) ? " from " + d.min : ""}${d.max != null ? " to " + d.max : ""}.`;
    if (!ok || v === A[d.key]) return;
    log(`Changed "${d.label}" from ${fmtVal(d, A[d.key])} to ${fmtVal(d, v)}`);
    A[d.key] = v; state.values[d.key] = v; delete state.confirmed[d.key]; save();
    recalc();
  });
  $("assumptions").addEventListener("click", (e) => {
    const c = e.target.closest("[data-confirm]"), ch = e.target.closest("[data-change]");
    if (c) {
      const d = defs().find((x) => x.key === c.dataset.confirm);
      const el = $("a_" + d.key), v = parseFloat(el.value);
      if (!isConfirmed(d) && (isNaN(v) || v !== A[d.key])) {
        el.setAttribute("aria-invalid", "true");
        $("e_" + d.key).textContent = "Enter a valid number (and press Enter) before confirming.";
        el.focus(); return;
      }
      if (isConfirmed(d)) { delete state.confirmed[d.key]; log(`Reopened "${d.label}"`); }
      else { state.confirmed[d.key] = { t: new Date().toISOString(), value: A[d.key] }; log(`Confirmed "${d.label}" = ${fmtVal(d, A[d.key])}`); }
      save(); recalc();
      const again = document.querySelector(`[data-confirm="${d.key}"]`); if (again) again.focus();
    }
    if (ch) {
      const d = defs().find((x) => x.key === ch.dataset.change);
      log(`Asked to change "${d.label}" (now ${fmtVal(d, A[d.key])})`);
      const el = $("a_" + d.key); el.focus(); el.select();
    }
  });
  function renderOther() {
    const o = pack.offer, items = [];
    if (pack.green.validTo) items.push(`The green-coffee prices are only agreed until ${day(pack.green.validTo.value)} ${badge(pack.green.validTo.source)}, but ${esc(cfg.buyer)} starts ${day(o.startDate.value)} and wants one price for 12 months ${badge(o.termsDays.source)}.`);
    if (pack.packaging.validTo) items.push(`Packaging prices are only agreed until ${day(pack.packaging.validTo.value)} ${badge(pack.packaging.validTo.source)}.`);
    items.push(`The profile gives ${pack.profile.supplierTermsDays.value}-day terms for green-coffee suppliers ${badge(pack.profile.supplierTermsDays.source)}. Check this matches the supplier actually used.`);
    if (pack.packaging.vatPct) items.push(`Packaging VAT (${pack.packaging.vatPct.value}%) is counted as cash going out ${badge(pack.packaging.vatPct.source)}; getting it back on the VAT return is not included, so the forecast is slightly cautious.`);
    items.push(`Can the roastery actually make about ${o.kgPerMonth.value.toLocaleString("en-GB")} kg a month on top of current orders? ${badge(o.kgPerMonth.source)}`);
    $("other").innerHTML = items.map((t) => `<li>${t}</li>`).join("");
  }
  function renderLog() {
    $("log").innerHTML = state.log.slice().reverse().map((l) => `<li><span class="muted">${esc(time(l.t))}</span> – ${esc(l.text)}</li>`).join("") || '<li class="muted">No decisions yet.</li>';
    $("logBox").querySelector("summary").textContent = `Decision log (${state.log.length})`;
  }
  $("resetBtn").addEventListener("click", () => {
    if (!window.confirm("Clear every confirmation, change and decision saved in this browser?")) return;
    state = { values: {}, confirmed: {}, log: [], spotted: {}, legacyImported: true }; save();
    if (cfg.legacyCheckKey) try { localStorage.removeItem(cfg.legacyCheckKey); } catch (e) { /* storage may be off */ }
    for (const d of defs()) A[d.key] = d.def;
    renderStatic(); recalc();
  });

  // ---------- 5. Spotted ----------
  function markDiff(a, b) {
    let p = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++;
    let s = 0; while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
    return esc(a.slice(0, p)) + (a.length - s > p ? `<mark>${esc(a.slice(p, a.length - s))}</mark>` : "<mark>&#8203;</mark>") + esc(a.slice(a.length - s));
  }
  function renderSpotted() {
    const list = pack.spotted;
    if (!list.length) { $("spotted").innerHTML = `<p class="row">Nothing spotted. ${pack.files.emails.length} emails checked for bank-detail change requests from look-alike addresses.</p>`; return; }
    $("spotted").innerHTML = list.map((s, i) => {
      const st = state.spotted[s.id], r = s.request, g = s.genuine;
      const rw = r.name.split(/\s+/), gw = g.name.split(/\s+/);
      let n = 0; while (n < rw.length && n < gw.length && rw[n].toLowerCase() === gw[n].toLowerCase()) n++;
      const supplier = n ? gw.slice(0, n).join(" ") : g.name;
      const when = (h) => { const d = h && new Date(h.value); return d && !isNaN(d) ? time(d.toISOString()) : h ? h.value : ""; };
      return `<div class="spot" role="group" aria-labelledby="sp${i}">
        <h3 id="sp${i}">Possible fake request to change bank details</h3>
        <p>An email asks ${esc(cfg.owner)} to pay <b>${esc(supplier)}</b> into a new bank account, but it came from a web address ${s.distance} character${s.distance > 1 ? "s" : ""} different from the one they normally use.</p>
        <div class="domains">
          <div><div class="lbl">Usual address${badge(g.from.source)}</div><div class="domain">${esc(s.usualDomain)}</div></div>
          <div><div class="lbl">This request came from${badge(r.from.source)}</div><div class="domain">${markDiff(s.lookalikeDomain, s.usualDomain)}</div></div>
        </div>
        <dl>
          <dt>The request</dt><dd><span class="tnum">${esc(when(r.date))}</span>, “${esc(r.subject ? r.subject.value : "")}”<br>“${esc(r.ask.note)}”${badge(r.ask)}</dd>
          <dt>New details</dt><dd>${r.details.map((x) => `“${esc(x.note)}”${badge(x)}`).join("<br>")}</dd>
          <dt>Earlier genuine email</dt><dd><span class="tnum">${esc(when(g.date))}</span>, “${esc(g.subject ? g.subject.value : "")}”${badge(g.from.source)}
            ${s.usualDetails ? `<br>Usual details: “${esc(s.usualDetails.note)}”${badge(s.usualDetails)}` : ""}</dd>
          ${s.phone ? `<dt>Phone number</dt><dd class="tnum"><b>${esc(s.phone.value)}</b>${badge(s.phone.source)}</dd>` : ""}
        </dl>
        <p class="hold">Hold – call the supplier on the number from the earlier genuine email${s.phone ? ` (${esc(s.phone.value)})` : ""} before changing any payment details.</p>
        <div class="actions">
          <button type="button" class="btn quiet anim" data-spot="${i}" data-status="Held" aria-pressed="${!!st && st.status === "Held"}">Held</button>
          <button type="button" class="btn quiet anim" data-spot="${i}" data-status="Verified safe" aria-pressed="${!!st && st.status === "Verified safe"}">Verified safe</button>
          <span class="xs muted">Status: ${st ? `${esc(st.status)} (${esc(time(st.t))})` : "not decided"}</span>
        </div></div>`;
    }).join("");
  }
  $("spotted").addEventListener("click", (e) => {
    const b = e.target.closest("[data-spot]");
    if (!b) return;
    const s = pack.spotted[+b.dataset.spot];
    state.spotted[s.id] = { status: b.dataset.status, t: new Date().toISOString() };
    log(`Marked the bank-details request from ${s.lookalikeDomain} as "${b.dataset.status}"`);
    renderSpotted();
    const again = document.querySelector(`[data-spot="${b.dataset.spot}"][data-status="${b.dataset.status}"]`); if (again) again.focus();
  });

  // ---------- 6. Answer for the client ----------
  function renderMaya() {
    const ds = defs(), left = ds.filter((d) => !isConfirmed(d)).length;
    if (left) {
      $("mayaAnswer").innerHTML = `<p class="locked">This appears once ${esc(cfg.accountant)} has confirmed all ${ds.length} assumptions in step 4 (${left} still to check). Nothing here is sent anywhere.</p>`;
      return;
    }
    const focused = document.activeElement && document.activeElement.id;
    const [, d60, d30] = results, o = pack.offer, who = cfg.owner, buyer = cfg.buyer;
    const kgDefault = Math.round((o.kgPerMonth.value * cfg.smallerFirstMonthShare) / 10) * 10;
    const kg = typeof state.values.firstMonthKg === "number" ? state.values.firstMonthKg : kgDefault;
    const sm = smallerFirstMonth(kg);
    // all three options over the same dates (the smaller start needs a longer window to reach its low point)
    const win = { ...F.makeInputs(pack, A), horizonEnd: sm.horizonEnd };
    const w60 = F.forecast(win, SCEN()[1]).lowest, w30 = F.forecast(win, SCEN()[2]).lowest;
    const s60 = gap(w60.low), s30 = gap(w30.low), sS = gap(sm.low.bal);
    const p1 = `Hi ${who}, ${cfg.accountant} has checked the numbers for the ${buyer} offer.`;
    const p2 = s60 > 0
      ? `If you accept ${o.termsDays.value}-day terms, your bank balance would drop to about ${money(w60.low)} on ${day(w60.lowDate)}, ${relPay(w60.lowDate, d60.r.firstReceipt)} ${buyer}'s first payment on ${day(d60.r.firstReceipt)}, so you would need about ${money(s60)} of extra cash, such as an overdraft, to cover the gap.`
      : `If you accept ${o.termsDays.value}-day terms, your balance stays above ${money(A.buffer)}; the lowest point is about ${money(w60.low)} on ${day(w60.lowDate)}.`;
    const p3 = `If ${buyer} agree to pay in ${d30.termsDays} days, your lowest balance would be about ${money(w30.low)} on ${day(w30.lowDate)}${s30 > 0 ? `, still about ${money(s30)} short` : ""}.`;
    const p4 = `Starting with a smaller first month of ${kg.toLocaleString("en-GB")} kg (on ${o.termsDays.value}-day terms), your lowest balance would be about ${money(sm.low.bal)} on ${day(sm.low.date)}${sS > 0 ? `, about ${money(sS)} short` : ""}.`;
    const opts = [
      `Accept ${o.termsDays.value} days: ${s60 > 0 ? `about ${money(s60)} short on ${day(w60.lowDate)}` : `no extra cash needed (lowest ${money(w60.low)} on ${day(w60.lowDate)})`}`,
      `Ask for ${d30.termsDays} days: lowest balance ${money(w30.low)} on ${day(w30.lowDate)}${s30 > 0 ? ` (about ${money(s30)} short)` : ""}`,
      `Smaller first month (${kg.toLocaleString("en-GB")} kg): lowest balance ${money(sm.low.bal)} on ${day(sm.low.date)}${sS > 0 ? ` (about ${money(sS)} short)` : ""}`,
    ];
    const text = `${p1} ${p2} ${p3} ${p4}\n\nYour options:\n${opts.map((t, i) => `${i + 1}. ${t}`).join("\n")}\n\nThese figures use the assumptions ${cfg.accountant} confirmed; they are a forecast up to ${day(sm.horizonEnd)}, not a guarantee.`;
    const smCalc = calcBadge("Smaller first month", `<p>The first 4 weekly deliveries use ${kg.toLocaleString("en-GB")} kg a month; from ${day(F.addDays(o.startDate.value, 28))} the offered ${o.kgPerMonth.value.toLocaleString("en-GB")} kg a month ${badge(o.kgPerMonth.source)}. Paid in ${o.termsDays.value} days. Everything else is the same as the ${o.termsDays.value}-day scenario.</p><p>Lowest balance <b>${money(sm.low.bal)}</b> on ${longDay(sm.low.date)}.</p>`);
    $("mayaAnswer").innerHTML = `<div class="maya">
      <ol class="opts">
        <li>${esc(opts[0])} ${lowCalc({ name: d60.name, r: { lowest: w60 } })}</li>
        <li>${esc(opts[1])} ${lowCalc({ name: d30.name, r: { lowest: w30 } })}</li>
        <li>${esc(opts[2])} ${smCalc}</li>
      </ol>
      <div class="inline-field"><label for="firstMonthKg"><b>Smaller first month</b> (kg, set by ${esc(cfg.accountant)})</label>
        <input type="number" id="firstMonthKg" min="0" max="${o.kgPerMonth.value}" step="50" value="${kg}"></div>
      <label for="mayaText" class="xs muted">Message for ${esc(who)} (you can edit it before copying)</label>
      <textarea id="mayaText">${esc(text)}</textarea>
      <div class="actions"><button type="button" class="btn" id="copyBtn">Copy answer</button><span id="copyMsg" class="xs" role="status" aria-live="polite"></span>
        <span class="xs muted">Nothing is sent – paste it into your own email.</span></div></div>`;
    if (focused && $(focused)) $(focused).focus();
  }
  $("mayaAnswer").addEventListener("change", (e) => {
    if (e.target.id !== "firstMonthKg") return;
    const v = parseFloat(e.target.value), max = pack.offer.kgPerMonth.value;
    if (isNaN(v) || v < 0 || v > max) { e.target.setAttribute("aria-invalid", "true"); return; }
    log(`Set the smaller first month to ${v.toLocaleString("en-GB")} kg`);
    state.values.firstMonthKg = v; save(); renderMaya();
  });
  $("mayaAnswer").addEventListener("click", async (e) => {
    if (e.target.id !== "copyBtn") return;
    const t = $("mayaText");
    try { await navigator.clipboard.writeText(t.value); } catch (err) { t.select(); document.execCommand("copy"); }
    $("copyMsg").textContent = "Copied.";
    log(`Copied the answer for ${cfg.owner}`);
  });
})();
