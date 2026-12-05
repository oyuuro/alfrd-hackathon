// Cashflow Check app: Updates, Ask and Fiona tabs. Reads the files with forecast.js and never changes its calculations.
(function () {
  "use strict";
  const F = window.Forecast, T = window.Timeline;
  const $ = (id) => document.getElementById(id);

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = F.money0;
  const day = (s) => F.toDate(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const longDay = (s) => F.toDate(s).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const time = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  let pack, cfg, SRC, state, A = {}, results, inp, chart;
  const fileCache = {};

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
  const assumeBadge = '<span class="tag assume">Assumption</span>';
  const srcAny = (s) => !s ? "" : s === "assumption" ? assumeBadge : s === "calc" ? '<span class="tag t-calc">Calculated</span>' : badge(s);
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
    const entry = SRC && SRC.has(s.file);
    const note = s.note ? `<p class="xs"><b>What was taken:</b> <span class="quote">${esc(s.note)}</span></p>` : "";
    if (!entry) return `${note}<p class="xs muted">This figure combines several files (${esc(s.file)}).</p>`;
    const m = String(s.line || "").match(/(\d+)(?:\s*[–-]\s*(\d+))?/);
    const [a, b] = m ? [+m[1], +(m[2] || m[1])] : [0, 0];
    let rows, label;
    if (/\.pdf$/i.test(s.file)) {
      rows = fileCache[s.file] || (fileCache[s.file] = await F.pdfTextItems(await SRC.bytes(s.file)));
      label = "Text pieces read from the PDF (numbered in reading order):";
    } else {
      if (!fileCache[s.file]) fileCache[s.file] = new TextDecoder(/\.csv$/i.test(s.file) ? "windows-1252" : "utf-8").decode(await SRC.bytes(s.file)).split(/\r?\n/);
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
    state.timeline = state.timeline || []; state.proposals = state.proposals || []; state.questions = state.questions || []; state.held = state.held || {};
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
  function smallerFirstMonth(kgFirst, s = SCEN()[1], over = {}) {
    const inp0 = F.makeInputs(pack, { ...A, ...over }), later = F.addDays(inp0.dealStart, 28);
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
  const NOT_LOADED = "The client files are not loaded yet. Ask the user to wait a moment for the page to finish loading.";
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
    const look = { none: { c: "#6B7280", dash: [4, 4], w: 1.5 }, t60: { c: "#111827", dash: [], w: 2 }, t30: { c: "#0F4C81", dash: [], w: 2 } };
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
    C.defaults.font.family = getComputedStyle(document.body).fontFamily; C.defaults.font.size = 12; C.defaults.color = "#6B7280";
    const ds = results.map((x) => ({ label: x.name, key: x.key, data: x.series.map((p) => p.bal), borderColor: look[x.key].c, borderDash: look[x.key].dash, borderWidth: look[x.key].w + (x.key === selected ? 0.5 : 0), pointRadius: 0, pointHoverRadius: 3, tension: 0, fill: false }));
    const overlay = {
      id: "overlay",
      beforeDatasetsDraw(ch) {
        const { ctx, chartArea: a, scales: { x, y } } = ch, narrow = ch.width < 520;
        ctx.save();
        if (g) {
          const x1 = x.getPixelForValue(idx(g.from)), x2 = x.getPixelForValue(idx(g.to));
          ctx.fillStyle = "rgba(180,35,24,.08)"; ctx.fillRect(x1, a.top, Math.max(2, x2 - x1), a.bottom - a.top);
          ctx.fillStyle = "#B42318"; ctx.font = `600 12px ${C.defaults.font.family}`; ctx.textBaseline = "top";
          const txt = narrow ? "Suppliers paid first" : "Paying suppliers before Steamline pays".replace("Steamline", cfg.buyer);
          ctx.textAlign = x1 + ctx.measureText(txt).width + 6 > a.right ? "right" : "left";
          ctx.fillText(txt, ctx.textAlign === "left" ? x1 + 6 : Math.max(x2 - 6, a.left + ctx.measureText(txt).width + 4), a.top + 6);
        }
        const y0 = y.getPixelForValue(0);
        if (y0 >= a.top && y0 <= a.bottom) { ctx.strokeStyle = "#111827"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.left, y0); ctx.lineTo(a.right, y0); ctx.stroke(); ctx.fillStyle = "#111827"; ctx.textAlign = "left"; ctx.textBaseline = "bottom"; ctx.font = `12px ${C.defaults.font.family}`; ctx.textAlign = "right"; ctx.fillText("£0", a.right - 4, y0 - 3); ctx.textAlign = "left"; }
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
        if (selX.r.firstReceipt) { const i = idx(selX.r.firstReceipt); const p = { x: x.getPixelForValue(i), y: y.getPixelForValue(selX.series[i].bal) }; ctx.strokeStyle = "#0F4C81"; ctx.lineWidth = 2; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#0F4C81"; ctx.textBaseline = "bottom"; ctx.fillText(narrow ? "First payment" : `First ${cfg.buyer} payment`, Math.min(Math.max(p.x, a.left + 60), a.right - 60), p.y - 8); }
        ctx.restore();
      },
    };
    if (chart) chart.destroy();
    chart = new C($("chart"), {
      type: "line", data: { labels, datasets: ds }, plugins: [overlay],
      options: { animation: false, responsive: true, maintainAspectRatio: false, layout: { padding: { right: 64, top: 8 } },
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${short(results[c.datasetIndex])}: ${money(c.parsed.y)}` } } },
        scales: { y: { border: { display: false }, grid: { color: "#E5E7EB", drawTicks: false }, ticks: { maxTicksLimit: 3, padding: 8, callback: (v) => money(v) } },
          x: { border: { color: "#E5E7EB" }, grid: { display: false }, ticks: { maxTicksLimit: 7, autoSkip: true, autoSkipPadding: 24, maxRotation: 0, callback(v) { const l = this.getLabelForValue(v); return $("chartBox").clientWidth < 520 ? l.replace(/ \d{4}$/, "") : l; } } } } },
    });
  }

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

  function markDiff(a, b) {
    let p = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++;
    let s = 0; while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
    return esc(a.slice(0, p)) + (a.length - s > p ? `<mark>${esc(a.slice(p, a.length - s))}</mark>` : "<mark>&#8203;</mark>") + esc(a.slice(a.length - s));
  }

  function renderMaya() {
    const ds = defs(), left = ds.filter((d) => !isConfirmed(d)).length;
    if (left) {
      $("mayaAnswer").innerHTML = `<p class="locked">This appears once ${esc(cfg.accountant)} has confirmed all ${ds.length} assumptions in the list above (${left} still to check). Nothing here is sent anywhere.</p>`;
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
      <div class="actions"><button type="button" class="btn" id="publishBtn">Publish to ${esc(who)}</button><button type="button" class="btn quiet" id="copyBtn">Copy answer</button><span id="copyMsg" class="xs" role="status" aria-live="polite"></span>
        <span class="xs muted">Publish posts it to the Updates tab in this app. Nothing is sent anywhere.</span></div></div>`;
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
    if (e.target.id === "publishBtn") {
      const t = new Date().toISOString();
      post({ id: "answer-" + t, t, type: "answer", kind: "answer", headline: `${cfg.accountant}'s answer on the ${cfg.buyer} offer`, body: $("mayaText").value, sources: [] });
      log(`Published the answer to ${cfg.owner}'s Updates`); renderTimeline();
      $("copyMsg").textContent = "Published to Updates.";
      return;
    }
    if (e.target.id !== "copyBtn") return;
    const t = $("mayaText");
    try { await navigator.clipboard.writeText(t.value); } catch (err) { t.select(); document.execCommand("copy"); }
    $("copyMsg").textContent = "Copied.";
    log(`Copied the answer for ${cfg.owner}`);
  });
  // ---------- Tabs ----------
  const TABS = ["updates", "ask", "fiona"];
  function showTab(name, focus) {
    TABS.forEach((t) => { const on = t === name; $("t-" + t).setAttribute("aria-selected", String(on)); $("t-" + t).tabIndex = on ? 0 : -1; $("tab-" + t).hidden = !on; });
    if (focus) $("t-" + name).focus();
    window.scrollTo(0, 0);
  }
  document.querySelector(".tabs").addEventListener("click", (e) => { const b = e.target.closest("[role=tab]"); if (b) showTab(b.id.slice(2)); });
  document.querySelector(".tabs").addEventListener("keydown", (e) => {
    const i = TABS.indexOf(document.activeElement.id.slice(2));
    if (i < 0 || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
    e.preventDefault(); showTab(TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length], true);
  });
  document.addEventListener("click", (e) => {
    const t = e.target.closest("#tableToggle");
    if (t) {
      const open = t.getAttribute("aria-expanded") === "true";
      t.setAttribute("aria-expanded", String(!open)); t.textContent = open ? "Show as table" : "Hide table";
      $("chartTable").classList.toggle("hidden", open);
    }
    const g = e.target.closest("[data-goto]");
    if (g) showTab(g.dataset.goto, true);
  });

  // ---------- Preferences and onboarding (this browser only) ----------
  const PREFS = "cashflow-check:prefs";
  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(PREFS)) || {}; } catch (e) { prefs = {}; }
  const savePrefs = () => { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch (e) { /* storage may be off */ } };
  const canSpeak = "speechSynthesis" in window;
  function applyPrefs() { $("readAloud").classList.toggle("hidden", prefs.updates !== "voice" || !canSpeak); }
  function speak(text) {
    if (prefs.updates !== "voice" || !canSpeak) return;
    const u = new SpeechSynthesisUtterance(text); u.lang = "en-GB"; window.speechSynthesis.speak(u);
  }
  $("readAloud").addEventListener("click", () => {
    if (!canSpeak) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(`${$("pinVerdict").textContent} ${$("pinStatus").textContent}`); u.lang = "en-GB"; window.speechSynthesis.speak(u);
  });
  const ob = $("onboard");
  function obScreen(n) {
    ob.querySelectorAll("[data-screen]").forEach((s) => { s.hidden = s.dataset.screen !== String(n); });
    const h = ob.querySelector(`[data-screen="${n}"] h2`); h.tabIndex = -1; h.focus();
  }
  function openGuide() {
    if (typeof ob.showModal !== "function") return;
    ob.querySelectorAll("input[name=pref]").forEach((r) => { r.checked = r.value === (prefs.updates || "text"); });
    if (!ob.open) ob.showModal();
    obScreen(1);
  }
  ob.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ob]");
    if (!b) return;
    const v = b.dataset.ob;
    if (v === "close" || v === "start") {
      if (v === "start") prefs.updates = ob.querySelector("input[name=pref]:checked").value;
      prefs.onboarded = true; savePrefs(); ob.close(); applyPrefs(); $("guideBtn").focus();
      return;
    }
    if (b.id === "obConnect") { prefs.connected = true; savePrefs(); }
    obScreen(+v);
  });
  ob.addEventListener("close", () => { prefs.onboarded = true; savePrefs(); });
  $("guideBtn").addEventListener("click", openGuide);
  const base = (f) => String(f).split("/").pop();
  function renderObFiles() {
    const p = pack, inv = p.archRivalPrice ? [p.archRivalPrice.source.file] : [];
    const groups = [["Bank statements", p.bankFiles], ["Business profile", [p.files.profile]], ["Price lists", [p.files.green, p.files.packaging]],
      ["Sales invoice", inv], [`${cfg.buyer} offer email`, [p.files.offer]], [`Emails (${p.files.emails.length})`, p.files.emails], ["Bank holidays", p.holidaySource ? [p.holidaySource.file] : []]];
    $("obFiles").innerHTML = groups.filter(([, f]) => f.length).map(([t, f]) =>
      `<li><b>${esc(t)}</b>: ${esc(f.length > 4 ? f.slice(0, 3).map(base).join(", ") + ` and ${f.length - 3} more` : f.map(base).join(", "))}</li>`).join("");
  }

  // ---------- Loading: demo files on page load, or a zip the user opens ----------
  async function loadDemo() {
    $("loadStatus").textContent = "Reading the demo files…";
    try {
      await start(await F.urlSource("data/"), "Using the demo files in data/: unchanged copies of the client's files from the data pack.");
    } catch (err) {
      $("loadStatus").textContent = "";
      $("pinVerdict").textContent = "The demo files could not be read.";
      $("loadError").textContent = (location.protocol === "file:" ? "Browsers block this when the page is opened by double-click. Use the GitHub Pages link, or “Open data pack (.zip)” at the bottom of Updates. " : "") + "Details: " + err.message;
    }
  }
  $("zip").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    $("loadError").textContent = ""; $("loadStatus").textContent = "Reading the zip…";
    try { await start(F.zipSource(await f.arrayBuffer()), `Using ${f.name}, read on this device only.`); }
    catch (err) { $("loadStatus").textContent = ""; $("loadError").textContent = "Could not read the zip: " + err.message; }
  });
  async function start(source, note) {
    const p = await F.loadPack(source, window.DEFAULT_CLIENT);
    SRC = source; pack = p; cfg = p.config;
    for (const k of Object.keys(fileCache)) delete fileCache[k];
    loadState(); A = {};
    for (const d of defs()) A[d.key] = typeof state.values[d.key] === "number" ? state.values[d.key] : d.def;
    document.querySelectorAll(".acct").forEach((el) => { el.textContent = cfg.accountant; });
    $("mayaTitle").textContent = `Answer for ${cfg.owner}`;
    $("sourceNote").textContent = note;
    renderChips(); renderObFiles(); renderOther(); renderLog();
    recalc();
    $("loadStatus").textContent = "";
    $("sourceNote").textContent = `${note} Read ${p.bankRows.length} bank lines, ${p.files.emails.length} emails, 2 price lists, ${p.files.invoices.length} sales invoice${p.files.invoices.length > 1 ? "s" : ""} and the profile.`;
  }
  function recalc() {
    inp = F.makeInputs(pack, A);
    results = SCEN().map((s) => ({ ...s, r: F.forecast(inp, s), events: F.buildEvents(inp, s) }));
    results.forEach((x) => { x.series = daily(inp, x.events); });
    renderPinned(); renderTimeline(); renderQueue(); renderMaya();
  }

  // ---------- Where things stand (pinned, always live) ----------
  const hm = (iso) => { const d = new Date(iso); return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : time(iso); };
  function status() {
    const ds = defs(), n = ds.filter(isConfirmed).length;
    if (n === ds.length) return { ok: true, text: `Checked by ${cfg.accountant} at ${hm(ds.map((d) => state.confirmed[d.key].t).sort().pop())}` };
    return { ok: false, text: `Draft – not checked by ${cfg.accountant} (${n} of ${ds.length} assumptions confirmed)` };
  }
  function verdictText() {
    const d60 = results[1], terms = pack.offer.termsDays.value, s60 = gap(d60.r.lowest.low);
    return s60 > 0 ? `Not on ${terms}-day terms: ${cfg.owner} would be about ${T.about(s60)} short on ${dayLong(d60.r.lowest.lowDate)}.`
      : `Yes on ${terms}-day terms: ${cfg.owner}'s balance stays above ${money(A.buffer)} (lowest about ${T.about(d60.r.lowest.low)}).`;
  }
  function renderPinned() {
    const st = status(), [none, d60, d30] = results;
    $("pinStatus").className = "check " + (st.ok ? "ok" : "draft");
    $("pinStatus").innerHTML = (st.ok ? ICON.check : ICON.draft) + esc(st.text);
    $("pinVerdict").textContent = verdictText();
    $("pinBullets").innerHTML = [
      `On ${d60.termsDays}-day terms the lowest balance is <b class="tnum">${money(d60.r.lowest.low)}</b> on ${longDay(d60.r.lowest.lowDate)}, ${relPay(d60.r.lowest.lowDate, d60.r.firstReceipt)} ${esc(cfg.buyer)}'s first payment (${day(d60.r.firstReceipt)}). <span class="tag t-calc">Calculated</span>${lowCalc(d60)}`,
      `If ${esc(cfg.buyer)} pays in ${d30.termsDays} days: lowest <b class="tnum">${money(d30.r.lowest.low)}</b> on ${day(d30.r.lowest.lowDate)}. <span class="tag t-calc">Calculated</span>${lowCalc(d30)}`,
      `Without the deal: lowest <b class="tnum">${money(none.r.lowest.low)}</b> on ${day(none.r.lowest.lowDate)}, starting from ${money(pack.opening.value)} in the bank${badge(pack.opening.source)}`,
    ].map((t) => `<li>${t}</li>`).join("");
  }

  // ---------- Updates timeline ----------
  const typeLabel = (t) => ({ files: "From your files", calc: "Calculated", needs: `Needs ${cfg.accountant}`, correction: "Correction", checked: `Checked by ${cfg.accountant}`, answer: `From ${cfg.accountant}` }[t] || t);
  const typeClass = { calc: "t-calc", needs: "t-needs", correction: "t-correction", checked: "t-fiona", answer: "t-fiona" };
  const newIds = new Set(), openIds = new Set();
  const when = (e) => {
    if (e.dateOnly) return new Date(e.t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    const d = new Date(e.t);
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + "\n" + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  };
  function post(entry) { state.timeline = T.upsert(state.timeline, entry); newIds.add(entry.id); save(); }
  function renderTimeline() {
    const list = state.timeline;
    if (!list.length) { $("timeline").innerHTML = '<li class="empty">No updates yet. Press “Play this week” to replay what happened in the files.</li>'; return; }
    $("timeline").innerHTML = list.map((e) => {
      const srcs = (e.sources || []).filter(Boolean), open = openIds.has(e.id);
      return `<li class="entry${newIds.has(e.id) ? " fresh" : ""}">
        <time datetime="${esc(e.t)}">${esc(when(e))}</time>
        <div class="ebody">
        <p class="ekind"><span class="tag ${typeClass[e.type] || ""}">${esc(typeLabel(e.type))}</span>${newIds.has(e.id) ? '<span class="new">New</span>' : ""}</p>
        <h3>${esc(e.headline)}</h3>
        ${e.body ? `<p>${esc(e.body).replace(/\n/g, "<br>")}</p>` : ""}
        ${srcs.length ? `<p class="xs">Source:${badge(srcs[0])}</p>` : e.type === "calc" || e.type === "correction" ? '<p class="xs muted">Calculated from the files and the assumptions.</p>' : ""}
        <details data-details="${esc(e.id)}"${open ? " open" : ""}><summary>Details</summary><div class="det">${open ? detailsHtml(e) : ""}</div></details>
        </div>
      </li>`;
    }).join("");
    if (openIds.has("analysis") && $("chart")) renderChart();
  }
  $("timeline").addEventListener("toggle", (e) => {
    const d = e.target.closest && e.target.closest("details[data-details]");
    if (!d) return;
    const id = d.dataset.details, entry = state.timeline.find((x) => x.id === id);
    if (d.open && entry) { openIds.add(id); d.querySelector(".det").innerHTML = detailsHtml(entry); if (entry.kind === "analysis") renderChart(); }
    else openIds.delete(id);
  }, true);
  function scenarioTable() {
    return `<div class="tablewrap"><table><tr><th>Option</th><th class="n">Lowest balance</th><th>Date</th><th>First ${esc(cfg.buyer)} payment</th></tr>${results.map((x) =>
      `<tr><td>${esc(x.name)}</td><td class="n${x.r.lowest.low < A.buffer ? " neg" : ""}">${money(x.r.lowest.low)}${lowCalc(x)}</td><td>${day(x.r.lowest.lowDate)}</td><td>${x.r.firstReceipt ? day(x.r.firstReceipt) + firstCalc(x) : "None"}</td></tr>`).join("")}</table></div>`;
  }
  function detailsHtml(e) {
    const all = (e.sources || []).filter(Boolean);
    const list = all.length ? `<p class="xs"><b>Sources</b></p><ul class="xs">${all.map((s) => `<li>${esc(s.note || base(s.file))}${badge(s)}</li>`).join("")}</ul>` : "";
    const queue = `<button type="button" class="link" data-goto="fiona">Open ${esc(cfg.accountant)}'s queue</button>`;
    if (e.kind === "analysis") {
      const selX = results.find((x) => x.key === selected) || results[1];
      const below = belowPeriods(selX.series);
      const takeaway = below ? `${cfg.owner} runs out of cash on ${day(below.from)} (${selX.name})` : `${cfg.owner} never goes below £0 (${selX.name})`;
      return `<p class="xs muted">The chart and table use the latest figures.</p>
      <div class="charthead"><p class="ctitle">${esc(takeaway)}</p><p class="csub">Daily bank balance, £</p></div>
      <div class="chartbox" id="chartBox"><canvas id="chart" role="img" aria-label="Daily bank balance for the three options. The summary below gives the same information in words."></canvas></div>
      <p class="csrc">Chart: calculated in this browser from the bank statements, price lists and the offer email.</p>
      <div id="chartSummary" class="xs"></div>
      <button type="button" class="btn quiet" id="tableToggle" aria-expanded="false" aria-controls="chartTable">Show as table</button>
      <div id="chartTable" class="tablewrap hidden"></div>${scenarioTable()}<p class="xs">${greenBreakEven()}</p>${list}`;
    }
    if (e.kind === "balances") return `<table><tr><th>Month end</th><th class="n">Balance</th><th>Source</th></tr>${pack.monthEnds.map((m) => `<tr><td>${day(m.date)}</td><td class="n">${F.money(m.balance)}</td><td>${badge(m.source)}</td></tr>`).join("")}</table>`;
    if (e.kind === "spotted") { const s = pack.spotted.find((x) => "spotted-" + x.id === e.id), st = s && state.spotted[s.id];
      return `${list}<p class="xs">${esc(cfg.accountant)}'s decision: ${st ? `${esc(st.status)} (${esc(time(st.t))})` : "not decided yet"}</p>${queue}`; }
    if (e.kind === "needs") return `<ol class="xs">${impacts().filter((x) => !isConfirmed(x.d)).map((x) => `<li>${esc(x.d.label)}: ${esc(fmtVal(x.d, A[x.d.key]))} <span class="tag assume">Assumption</span></li>`).join("") || "<li>All confirmed.</li>"}</ol>${queue}`;
    if (e.detail) return `<p class="xs">${esc(e.detail)}</p>${list}`;
    return list || '<p class="xs muted">No more details.</p>';
  }

  // "Play this week": real events from the files, in time order. Stable ids, so replaying never duplicates.
  let replayTimer = null;
  function replayEvents() {
    if (!state.replayAt) { state.replayAt = new Date().toISOString(); save(); }
    const d60 = results[1], d30 = results[2], g = gapOf(d60);
    const open = defs().filter((d) => !isConfirmed(d)).length;
    const top = impacts().filter((x) => !x.d.noImpact && !isConfirmed(x.d)).slice(0, 3).map((x) => x.d.name.replace(/^the /, ""));
    return T.replayEvents(pack, {
      owner: cfg.owner, buyer: cfg.buyer, accountant: cfg.accountant, now: state.replayAt,
      analysis: { headline: verdictText(), sources: [pack.opening.source, pack.offer.termsDays.source],
        body: `${g ? `${cfg.owner} would pay suppliers from ${day(g.from)}, but ${cfg.buyer}'s first payment only arrives on ${day(g.to)}. ` : ""}If ${cfg.buyer} paid in ${d30.termsDays} days, the lowest balance would be about ${T.about(d30.r.lowest.low)}.` },
      needs: { count: open, body: `${top.length ? `The ones that matter most: ${top.join(", ")}. ` : ""}The answer stays a draft until ${cfg.accountant} confirms them.` },
    });
  }
  function stopReplay() { clearTimeout(replayTimer); replayTimer = null; $("playBtn").disabled = false; $("skipBtn").classList.add("hidden"); }
  $("playBtn").addEventListener("click", () => {
    if (!pack) return;
    stopReplay(); newIds.clear();
    const ev = replayEvents();
    let i = 0;
    $("playBtn").disabled = true; $("skipBtn").classList.remove("hidden");
    const step = () => {
      const e = ev[i++];
      post(e); renderTimeline(); speak(`${e.headline}. ${e.body || ""}`);
      if (i < ev.length) replayTimer = setTimeout(step, 3000); else { stopReplay(); $("playBtn").focus(); }
    };
    step();
  });
  $("skipBtn").addEventListener("click", () => {
    const ev = replayEvents();
    ev.forEach(post); stopReplay(); renderTimeline(); $("playBtn").focus();
  });

  // ---------- Fiona's review queue ----------
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function applyChange(d, v, by) {
    const old = A[d.key], before = F.forecast(F.makeInputs(pack, A), SCEN()[1]).lowest;
    A[d.key] = v; state.values[d.key] = v; delete state.confirmed[d.key];
    const after = F.forecast(F.makeInputs(pack, A), SCEN()[1]).lowest, t = new Date().toISOString(), s = gap(after.low), name = d.name.replace(/^the /, "");
    post({ id: "corr-" + t + "-" + d.key, t, type: "correction", kind: "correction", headline: `${cap(name)} changed to ${fmtVal(d, v)}`,
      body: `Updated ${hm(t)}: ${name} changed from ${fmtVal(d, old)} to ${fmtVal(d, v)} by ${by}. ${s > 0 ? `Shortfall now about ${T.about(s)}.` : `No shortfall now: the lowest balance is about ${T.about(after.low)}.`}`,
      detail: `On ${pack.offer.termsDays.value}-day terms. Before: lowest ${F.money(before.low)} on ${day(before.lowDate)}. After: lowest ${F.money(after.low)} on ${day(after.lowDate)}.`, sources: d.src ? [d.src] : [] });
    log(`Changed "${d.label}" from ${fmtVal(d, old)} to ${fmtVal(d, v)}${by === cfg.accountant ? "" : ` (${by})`}`);
  }
  function postCheck() {
    const ds = defs(), n = ds.filter(isConfirmed).length, t = new Date().toISOString();
    post({ id: "fiona-check", t, type: "checked", kind: "check",
      headline: n === ds.length ? `Checked by ${cfg.accountant} at ${hm(t)}` : `${cfg.accountant} has confirmed ${n} of ${ds.length} assumptions`,
      body: n === ds.length ? `All ${ds.length} assumptions are confirmed. ${verdictText()}` : `The answer stays a draft until all ${ds.length} are confirmed.`, sources: [] });
  }
  const waiting = () => defs().filter((d) => !isConfirmed(d)).length + state.proposals.filter((p) => p.status !== "approved").length
    + state.questions.filter((q) => q.status !== "answered").length + pack.spotted.filter((s) => !state.spotted[s.id]).length;
  function renderQueue() {
    renderProposals(); renderQuestions(); renderSpotted(); renderAssumptions();
    const n = waiting();
    $("queueSummary").textContent = n ? `${n} item${n > 1 ? "s" : ""} waiting for ${cfg.accountant}. Every decision is saved with its time in the decision log.` : `Nothing waiting for ${cfg.accountant}.`;
    $("fionaCount").textContent = n; $("fionaCount").classList.toggle("hidden", !n);
    $("t-fiona").setAttribute("aria-label", `${cfg.accountant}, ${n} item${n === 1 ? "" : "s"} waiting`);
  }
  const keepFocus = (sel) => { const el = sel && document.querySelector(sel); if (el) el.focus(); };

  function renderAssumptions() {
    const focused = document.activeElement && document.activeElement.id;
    $("qAssumptions").innerHTML = impacts().map((x, i) => {
      const d = x.d, c = state.confirmed[d.key], ok = isConfirmed(d), held = !ok && state.held[d.key];
      const deltaTxt = d.impactAbs ? `${d.impactAbs} ${d.unit === "%" ? "points" : d.unit}` : "10%";
      return `<div class="q${i === 0 ? " top" : ""}" role="group" aria-labelledby="l_${d.key}">
        <p><b id="l_${d.key}">${esc(d.label)}</b> <span class="tag assume">Assumption</span> <span class="xs muted">${d.noImpact ? "Answer setting" : i === 0 ? "Biggest effect" : "#" + (i + 1)}</span></p>
        <div class="row"><label for="a_${d.key}" class="sr">${esc(d.label)}</label>
          <input type="number" id="a_${d.key}" data-key="${d.key}" step="${d.step}" value="${A[d.key]}"${isFinite(d.min) ? ` min="${d.min}"` : ""}${d.max != null ? ` max="${d.max}"` : ""} aria-describedby="r_${d.key}">
          <span class="xs muted">${esc(d.unit)}</span></div>
        <p class="xs muted" id="r_${d.key}">${esc(d.reason)}${d.src ? badge(d.src) : ""}</p>
        <p class="xs">Question: ${esc(d.ask(A[d.key]))}</p>
        ${d.noImpact ? "" : `<p class="xs muted">${deltaTxt} higher or lower moves the lowest ${pack.offer.termsDays.value}-day balance by about <b class="tnum">${money(x.impact)}</b>.</p>`}
        <span class="err-msg" id="e_${d.key}" role="alert"></span>
        <div class="actions">
          <button type="button" class="btn" data-approve="${d.key}" aria-pressed="${ok}" aria-label="Approve: ${esc(d.label)}">${ok ? "Approved" : "Approve"}</button>
          <button type="button" class="btn quiet" data-change="${d.key}" aria-label="Change: ${esc(d.label)}">Change</button>
          <button type="button" class="btn quiet" data-hold="${d.key}" aria-pressed="${!!held}" aria-label="Hold: ${esc(d.label)}">Hold</button></div>
        <p class="state${ok ? " ok" : ""}">${ok ? `Approved by ${esc(cfg.accountant)}, ${esc(time(c.t))}` : held ? `On hold since ${esc(time(state.held[d.key]))}` : c ? "Changed – approve to lock in" : "Not checked yet"}</p>
        ${i === 0 ? `<p class="breakeven">${esc(breakEven(x))}</p>` : ""}</div>`;
    }).join("");
    if (focused && $(focused)) $(focused).focus();
  }
  $("qAssumptions").addEventListener("change", (e) => {
    const el = e.target.closest("input[data-key]");
    if (!el) return;
    const d = defs().find((x) => x.key === el.dataset.key), v = parseFloat(el.value);
    const ok = !isNaN(v) && v >= d.min && (d.max == null || v <= d.max);
    el.setAttribute("aria-invalid", String(!ok));
    $("e_" + d.key).textContent = ok ? "" : `Not used: enter a number${isFinite(d.min) ? " from " + d.min : ""}${d.max != null ? " to " + d.max : ""}.`;
    if (!ok || v === A[d.key]) return;
    applyChange(d, v, cfg.accountant); save(); recalc();
  });
  $("qAssumptions").addEventListener("click", (e) => {
    const a = e.target.closest("[data-approve]"), ch = e.target.closest("[data-change]"), h = e.target.closest("[data-hold]");
    if (a) {
      const d = defs().find((x) => x.key === a.dataset.approve), el = $("a_" + d.key), v = parseFloat(el.value);
      if (!isConfirmed(d) && (isNaN(v) || v !== A[d.key])) {
        el.setAttribute("aria-invalid", "true");
        $("e_" + d.key).textContent = "Enter a valid number (and press Enter) before approving.";
        el.focus(); return;
      }
      if (isConfirmed(d)) { delete state.confirmed[d.key]; log(`Reopened "${d.label}"`); }
      else { state.confirmed[d.key] = { t: new Date().toISOString(), value: A[d.key] }; delete state.held[d.key]; log(`Approved "${d.label}" = ${fmtVal(d, A[d.key])}`); }
      postCheck(); save(); recalc(); keepFocus(`[data-approve="${d.key}"]`);
    }
    if (ch) { const d = defs().find((x) => x.key === ch.dataset.change), el = $("a_" + d.key); el.focus(); el.select(); }
    if (h) {
      const d = defs().find((x) => x.key === h.dataset.hold);
      if (state.held[d.key]) { delete state.held[d.key]; log(`Took "${d.label}" off hold`); }
      else {
        const was = isConfirmed(d);
        state.held[d.key] = new Date().toISOString(); delete state.confirmed[d.key];
        log(`Put "${d.label}" on hold${was ? " (approval withdrawn)" : ""}`);
        if (was) postCheck();
      }
      save(); recalc(); keepFocus(`[data-hold="${d.key}"]`);
    }
  });

  function renderProposals() {
    const ps = state.proposals.filter((p) => p.status !== "approved");
    $("qProposals").innerHTML = ps.length ? ps.map((p) => {
      const d = defs().find((x) => x.key === p.key);
      return `<div class="q" role="group" aria-labelledby="pl_${p.id}">
        <p id="pl_${p.id}">${esc(cfg.owner)} proposed <b>${esc(d.label)}</b>: ${esc(fmtVal(d, p.value))} (now ${esc(fmtVal(d, A[d.key]))}). <span class="tag assume">Proposed change</span></p>
        <p class="xs muted">From the Ask tab, ${esc(time(p.t))}: “${esc(p.said)}”</p>
        <div class="row"><label for="pv_${p.id}" class="xs">Value to use (${esc(d.unit)})</label><input type="number" id="pv_${p.id}" step="${d.step}" value="${p.value}"></div>
        <span class="err-msg" id="pe_${p.id}" role="alert"></span>
        <div class="actions"><button type="button" class="btn" data-pact="approve" data-pid="${p.id}">Approve</button>
          <button type="button" class="btn quiet" data-pact="change" data-pid="${p.id}">Change</button>
          <button type="button" class="btn quiet" data-pact="hold" data-pid="${p.id}" aria-pressed="${p.status === "held"}">Hold</button></div>
        <p class="state">${p.status === "held" ? "On hold" : "Waiting for a decision"}</p></div>`;
    }).join("") : '<p class="xs muted">None.</p>';
  }
  $("qProposals").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pact]");
    if (!b) return;
    const p = state.proposals.find((x) => x.id === b.dataset.pid), d = defs().find((x) => x.key === p.key), el = $("pv_" + p.id);
    if (b.dataset.pact === "change") { el.focus(); el.select(); return; }
    if (b.dataset.pact === "hold") { p.status = p.status === "held" ? "open" : "held"; log(`${p.status === "held" ? "Put on hold" : "Took off hold"}: ${cfg.owner}'s proposed ${d.name}`); save(); renderQueue(); keepFocus(`[data-pid="${p.id}"][data-pact="hold"]`); return; }
    const v = parseFloat(el.value);
    if (isNaN(v) || v < d.min || (d.max != null && v > d.max)) { el.setAttribute("aria-invalid", "true"); $("pe_" + p.id).textContent = "Enter a valid number first."; el.focus(); return; }
    if (v !== A[d.key]) applyChange(d, v, `${cfg.accountant} (proposed by ${cfg.owner})`);
    state.confirmed[d.key] = { t: new Date().toISOString(), value: v }; p.status = "approved"; p.decided = new Date().toISOString();
    log(`Approved ${cfg.owner}'s proposed ${d.name}: ${fmtVal(d, v)}`);
    postCheck(); save(); recalc();
  });

  function renderQuestions() {
    const qs = state.questions.filter((q) => q.status !== "answered");
    $("qQuestions").innerHTML = qs.length ? qs.map((q) => `<div class="q" role="group" aria-labelledby="ql_${q.id}">
        <p id="ql_${q.id}">“${esc(q.q)}”</p><p class="xs muted">${esc(cfg.owner)} asked in the Ask tab, ${esc(time(q.t))}</p>
        <label for="qa_${q.id}" class="xs">Your reply to ${esc(cfg.owner)}</label><textarea id="qa_${q.id}" style="min-height:5rem"></textarea>
        <span class="err-msg" id="qe_${q.id}" role="alert"></span>
        <div class="actions"><button type="button" class="btn" data-qact="reply" data-qid="${q.id}">Reply</button>
          <button type="button" class="btn quiet" data-qact="hold" data-qid="${q.id}" aria-pressed="${q.status === "held"}">Hold</button></div>
        <p class="state">${q.status === "held" ? "On hold" : "Waiting for a reply"}</p></div>`).join("") : '<p class="xs muted">None.</p>';
  }
  $("qQuestions").addEventListener("click", (e) => {
    const b = e.target.closest("[data-qact]");
    if (!b) return;
    const q = state.questions.find((x) => x.id === b.dataset.qid);
    if (b.dataset.qact === "hold") { q.status = q.status === "held" ? "open" : "held"; log(`${q.status === "held" ? "Put on hold" : "Took off hold"}: question “${q.q}”`); save(); renderQueue(); keepFocus(`[data-qid="${q.id}"][data-qact="hold"]`); return; }
    const text = $("qa_" + q.id).value.trim();
    if (!text) { $("qe_" + q.id).textContent = "Write a reply first."; $("qa_" + q.id).focus(); return; }
    const t = new Date().toISOString();
    q.status = "answered"; q.answer = text; q.answered = t;
    post({ id: "reply-" + q.id, t, type: "answer", kind: "answer", headline: `${cfg.accountant} answered: “${q.q}”`, body: text, sources: [] });
    log(`Answered ${cfg.owner}'s question “${q.q}”`); save(); renderQueue(); renderTimeline();
  });

  const whenHdr = (h) => { const d = h && new Date(h.value); return d && !isNaN(d) ? time(d.toISOString()) : h ? h.value : ""; };
  function renderSpotted() {
    if (!pack.spotted.length) { $("qSpotted").innerHTML = `<p class="xs muted">Nothing spotted. ${pack.files.emails.length} emails checked for bank-detail change requests from look-alike addresses.</p>`; return; }
    $("qSpotted").innerHTML = pack.spotted.map((s, i) => {
      const st = state.spotted[s.id], r = s.request, g = s.genuine;
      const rw = r.name.split(/\s+/), gw = g.name.split(/\s+/);
      let n = 0; while (n < rw.length && n < gw.length && rw[n].toLowerCase() === gw[n].toLowerCase()) n++;
      const supplier = n ? gw.slice(0, n).join(" ") : g.name;
      return `<div class="q warnrow" role="group" aria-labelledby="sp${i}">
        <p id="sp${i}"><b>Possible fake request to change bank details</b> <span class="tag t-correction">Warning</span></p>
        <p>An email asks ${esc(cfg.owner)} to pay <b>${esc(supplier)}</b> into a new bank account, but it came from a web address ${s.distance} character${s.distance > 1 ? "s" : ""} different from the one they normally use.</p>
        <dl class="kv">
          <dt>Usual address</dt><dd><span class="domain">${esc(s.usualDomain)}</span>${badge(g.from.source)}</dd>
          <dt>This email</dt><dd><span class="domain">${markDiff(s.lookalikeDomain, s.usualDomain)}</span>${badge(r.from.source)}</dd>
          <dt>The request</dt><dd>${esc(whenHdr(r.date))}: “${esc(r.ask.note)}”${badge(r.ask)}</dd>
          <dt>New details</dt><dd>${r.details.map((x) => `“${esc(x.note)}”${badge(x)}`).join("<br>")}</dd>
          <dt>Earlier genuine email</dt><dd>${esc(whenHdr(g.date))}, “${esc(g.subject ? g.subject.value : "")}”${badge(g.from.source)}${s.usualDetails ? `<br>Usual details: “${esc(s.usualDetails.note)}”${badge(s.usualDetails)}` : ""}</dd>
          ${s.phone ? `<dt>Phone</dt><dd><b class="tnum">${esc(s.phone.value)}</b>${badge(s.phone.source)}</dd>` : ""}
        </dl>
        <p class="hold">Hold – call the supplier on the number from the earlier genuine email${s.phone ? ` (${esc(s.phone.value)})` : ""} before changing any payment details.</p>
        <div class="actions">
          <button type="button" class="btn quiet" data-spot="${i}" data-status="Held" aria-pressed="${!!st && st.status === "Held"}">Hold</button>
          <button type="button" class="btn quiet" data-spot="${i}" data-status="Verified safe" aria-pressed="${!!st && st.status === "Verified safe"}">Verified safe</button></div>
        <p class="state">Status: ${st ? `${esc(st.status)} (${esc(time(st.t))})` : "not decided"}</p></div>`;
    }).join("");
  }
  $("qSpotted").addEventListener("click", (e) => {
    const b = e.target.closest("[data-spot]");
    if (!b) return;
    const s = pack.spotted[+b.dataset.spot], t = new Date().toISOString(), held = b.dataset.status === "Held";
    state.spotted[s.id] = { status: b.dataset.status, t };
    log(`Marked the bank-details request from ${s.lookalikeDomain} as "${b.dataset.status}"`);
    post({ id: "spot-decision-" + s.id, t, type: "checked", kind: "check",
      headline: held ? `${cfg.accountant} is holding the bank-details change` : `${cfg.accountant} verified the bank-details change`,
      body: held ? `No payment details change until the supplier has been called on the number from their earlier genuine email.` : `${cfg.accountant} marked the request from ${s.lookalikeDomain} as verified safe.`, sources: [s.request.from.source] });
    renderQueue(); renderTimeline(); keepFocus(`[data-spot="${b.dataset.spot}"][data-status="${b.dataset.status}"]`);
  });

  $("resetBtn").addEventListener("click", () => {
    if (!window.confirm("Clear every confirmation, change, question, update and decision saved in this browser?")) return;
    state = { values: {}, confirmed: {}, log: [], spotted: {}, timeline: [], proposals: [], questions: [], held: {}, legacyImported: true }; save();
    if (cfg.legacyCheckKey) try { localStorage.removeItem(cfg.legacyCheckKey); } catch (e) { /* storage may be off */ }
    for (const d of defs()) A[d.key] = d.def;
    newIds.clear(); renderLog(); recalc();
  });

  // ---------- Ask tab: answers only from deterministic functions ----------
  const statusPlain = () => (allConfirmed() ? `${cfg.accountant} has checked the assumptions.` : `Draft: ${cfg.accountant} has not checked all the assumptions yet.`);
  const kgDefault = () => (typeof state.values.firstMonthKg === "number" ? state.values.firstMonthKg : Math.round((pack.offer.kgPerMonth.value * cfg.smallerFirstMonthShare) / 10) * 10);
  const pick = (...xs) => xs.find((x) => x !== undefined && x !== null && x !== "");
  function run_scenario(a, b, c) {
    const p = typeof a === "object" && a ? a : { termsDays: a, firstMonthKg: b, costPerKg: c };
    if (!pack) return { text: "The files are still being read.", sources: [] };
    const terms = Number(pick(p.termsDays, p.terms_days, pack.offer.termsDays.value));
    let kg = pick(p.firstMonthKg, p.first_month_kg);
    const cost = pick(p.costPerKg, p.cost_per_kg);
    if (p.smaller && kg === undefined) kg = kgDefault();
    if (!(terms >= 0 && terms <= 365)) return { text: "Payment terms need to be between 0 and 365 days.", sources: [] };
    if (kg !== undefined && !(+kg > 0 && +kg <= pack.offer.kgPerMonth.value)) return { text: `The first month needs to be more than 0 and at most ${pack.offer.kgPerMonth.value.toLocaleString("en-GB")} kg.`, sources: [] };
    if (cost !== undefined && !(+cost >= 0 && +cost < 100)) return { text: "The coffee cost needs to be between £0 and £100 per kg.", sources: [] };
    const over = cost !== undefined ? { greenPricePerKg: +cost } : {};
    const s = { key: "ask", name: "", deal: true, termsDays: terms };
    let low, lowDate, first;
    if (kg !== undefined) { const r = smallerFirstMonth(+kg, s, over); low = r.low.bal; lowDate = r.low.date; first = r.first; }
    else {
      const vin = F.makeInputs(pack, { ...A, ...over });
      const extra = terms - Math.max(pack.offer.termsDays.value, cfg.alternativeTermsDays);
      if (extra > 0) vin.horizonEnd = F.addDays(vin.horizonEnd, Math.ceil(extra / 7) * 7);
      const r = F.forecast(vin, s); low = r.lowest.low; lowDate = r.lowest.lowDate; first = r.firstReceipt;
    }
    const short = gap(low);
    const what = [`If ${cfg.buyer} pays in ${terms} days`, kg !== undefined ? `with a first month of ${(+kg).toLocaleString("en-GB")} kg` : "", cost !== undefined ? `with green coffee at ${F.money(+cost)} per kg` : ""].filter(Boolean).join(", ");
    return {
      text: `${what}: the lowest balance is about ${T.about(low)} on ${day(lowDate)}. ${short > 0 ? `That is about ${T.about(short)} short.` : `It stays above ${money(A.buffer)}.`} First ${cfg.buyer} payment: ${first ? day(first) : "not within the forecast"}. Exact lowest balance: ${F.money(low)}. ${statusPlain()}`,
      sources: [pack.opening.source, terms === pack.offer.termsDays.value ? pack.offer.termsDays.source : null].filter(Boolean),
      data: { terms_days: terms, first_month_kg: kg !== undefined ? +kg : null, green_cost_per_kg: cost !== undefined ? +cost : A.greenPricePerKg, lowest_balance: Math.round(low * 100) / 100, lowest_date: lowDate, first_payment: first || null, shortfall: Math.round(short * 100) / 100, checked_by_accountant: allConfirmed() },
    };
  }
  function FIGS() {
    const p = pack, o = p.offer, pr = p.profile, g = p.green.rows[0], ord = (n) => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");
    return {
      opening_balance: { v: p.opening.value, re: /opening|starting balance|bank balance|in the bank|balance now/, source: p.opening.source,
        text: () => `${F.money(p.opening.value)} is the bank balance after the last transaction in the bank statements, on ${day(p.opening.date)}. The forecast starts from this figure.` },
      rent: { v: pr.rent.value, re: /\brent\b/, source: pr.rent.source, text: () => `Rent is ${F.money(pr.rent.value)} a month, due on the ${ord(pr.rent.day)}, from the business profile. The bank statements show it paid ${p.rentRows.length} times.` },
      loan: { v: pr.loan.value, re: /\bloan\b/, source: pr.loan.source, text: () => `The loan repayment is ${F.money(pr.loan.value)} a month, due on the ${ord(pr.loan.day)}, from the business profile. The bank statements show it paid ${p.loanRows.length} times.` },
      supplier_terms: { v: pr.supplierTermsDays.value, re: /supplier/, source: pr.supplierTermsDays.source, text: () => `Suppliers are paid ${pr.supplierTermsDays.value} days after buying, from the business profile.` },
      offer_volume: { v: o.kgPerMonth.value, re: /kg a month|volume|how much coffee/, source: o.kgPerMonth.source, text: () => `${cfg.buyer} asks for about ${o.kgPerMonth.value.toLocaleString("en-GB")} kg a month, from their email.` },
      offer_terms: { v: o.termsDays.value, re: /payment terms|their terms/, source: o.termsDays.source, text: () => `${cfg.buyer} would pay ${o.termsDays.value} days from invoice, from their email.` },
      first_delivery: { v: null, re: /first delivery|start date|when do deliveries/, source: o.startDate.source, text: () => `Weekly deliveries would start on ${longDay(o.startDate.value)}, from ${cfg.buyer}'s email.` },
      price_per_kg: { v: p.archRivalPrice && p.archRivalPrice.value, re: /price per kg|selling price|what (do|would) i charge/, source: p.archRivalPrice && p.archRivalPrice.source,
        text: () => `${F.money(p.archRivalPrice.value)} per kg is what cafés pay now for ${cfg.product}, from invoice ${base(p.archRivalPrice.source.file)}. The forecast uses ${F.money(A.pricePerKg)} per kg for ${cfg.buyer} (an assumption ${cfg.accountant} confirms).` },
      green_cost: { v: g.price, re: /green|beans|coffee cost|cost per kg/, source: g.source, text: () => `${F.money(g.price)} per kg is the cheapest green coffee on the supplier price list (${g.code}). The forecast uses ${F.money(A.greenPricePerKg)} per kg (an assumption ${cfg.accountant} confirms).` },
      weekly_in: { v: p.baseline.weeklyIn.value, re: /money in|sales|takings/, source: p.baseline.weeklyIn.source, text: () => `${F.money(p.baseline.weeklyIn.value)} a week is the average of all money in across the bank statements. The forecast uses ${F.money(A.baselineWeeklyIn)} a week (an assumption).` },
      weekly_out: { v: p.baseline.weeklyOut.value, re: /usual costs|money out|weekly costs/, source: p.baseline.weeklyOut.source, text: () => `${F.money(p.baseline.weeklyOut.value)} a week is the average of all money out across the bank statements, except rent and loan. The forecast uses ${F.money(A.baselineWeeklyOut)} a week (an assumption).` },
      lowest_balance: { v: results[1].r.lowest.low, re: /lowest|shortfall|\bshort\b/, calc: true,
        text: () => `On ${pack.offer.termsDays.value}-day terms the lowest balance is ${F.money(results[1].r.lowest.low)} on ${longDay(results[1].r.lowest.lowDate)}. It is worked out day by day from the opening balance, regular costs, supplier bills and ${cfg.buyer}'s payments.` },
    };
  }
  function matchFigure(s) {
    const figs = FIGS(), nums = (s.match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => +n.replace(/,/g, ""));
    for (const [id, f] of Object.entries(figs)) if (f.v != null && nums.some((n) => Math.abs(n - Math.abs(f.v)) <= Math.max(0.5, Math.abs(f.v) * 0.005))) return id;
    for (const [id, f] of Object.entries(figs)) if (f.re.test(s)) return id;
    return null;
  }
  function explain_figure(id) {
    if (!pack) return { text: "The files are still being read.", sources: [] };
    const figs = FIGS(), f = figs[id];
    if (!f) return { text: `I can explain these figures: ${Object.keys(figs).join(", ")}.`, sources: [] };
    return { text: f.text(), sources: f.source ? [f.source] : [], calc: f.calc ? lowCalc(results[1]) : "", data: { id, value: f.v } };
  }
  function latest_update() {
    if (!pack) return { text: "The files are still being read.", sources: [] };
    const e = state.timeline[0];
    return { text: `${verdictText()} ${statusPlain()}${e ? ` Latest update (${when(e)}): ${e.headline}.` : ""}`, sources: e && e.sources && e.sources[0] ? [e.sources[0]] : [] };
  }
  function ask_fiona(question) {
    const q = String(question || "").trim().slice(0, 500);
    if (!q) return { text: "What would you like to ask?", sources: [] };
    if (!pack) return { text: "The files are still being read.", sources: [] };
    const t = new Date().toISOString();
    state.questions.push({ id: "q" + Date.parse(t) + "_" + state.questions.length, q, t, status: "open" });
    log(`${cfg.owner} asked ${cfg.accountant}: “${q}”`); save(); renderQueue();
    return { text: `That's one for ${cfg.accountant} – I've added it to her list.`, sources: [] };
  }
  function whatToAsk() {
    const r60 = run_scenario({}).data, r30 = run_scenario({ termsDays: cfg.alternativeTermsDays }).data, sm = run_scenario({ smaller: true }).data;
    const tail = (r) => (r.shortfall > 0 ? `about ${T.about(r.shortfall)} short` : "no shortfall");
    return { text: `As offered (${r60.terms_days} days) the forecast is ${tail(r60)}. Two things you could ask ${cfg.buyer} for, each worked out by the forecast: 1) payment in ${r30.terms_days} days: lowest balance about ${T.about(r30.lowest_balance)}, ${tail(r30)}. 2) a smaller first month of ${sm.first_month_kg.toLocaleString("en-GB")} kg: lowest balance about ${T.about(sm.lowest_balance)}, ${tail(sm)}. ${statusPlain()} ${cfg.accountant} should confirm before you reply.`,
      sources: [pack.offer.termsDays.source, pack.offer.kgPerMonth.source] };
  }
  const pending = {};
  function proposeFromText(q, s, v) {
    const key = /green|beans|cost|buy/.test(s) ? "greenPricePerKg" : /charge|sell|price|quote|offer/.test(s) ? "pricePerKg" : /coffee/.test(s) ? "greenPricePerKg" : null;
    if (!key) return ask_fiona(q);
    const d = defs().find((x) => x.key === key), id = "pend" + Object.keys(pending).length + "_" + Date.now();
    pending[id] = { key, value: v, said: q };
    return { text: `You said ${F.money(v)} per kg for ${d.name.replace(/^the /, "")} (the forecast uses ${fmtVal(d, A[key])}). Propose this change to ${cfg.accountant}?`, sources: d.src ? [d.src] : [],
      actions: `<div class="actions"><button type="button" class="btn" data-propose="${id}">Propose change</button><button type="button" class="btn quiet" data-cancel="${id}">Cancel</button></div>` };
  }
  const ADVICE = /\b(tax|taxes|corporation|vat return|vat registration|legal|lawyer|solicitor|sue|company|limited|ltd|incorporat\w*|director|dividend|pension|mortgage|invest\w*|insurance|employ\w*|hmrc)\b/;
  function route(q) {
    const { run_scenario, explain_figure, latest_update, ask_fiona } = window.cashflowTools;
    const s = q.toLowerCase();
    if (ADVICE.test(s)) return ask_fiona(q);
    const amt = s.match(/£\s*(\d+(?:\.\d+)?)\s*(?:a|an|per|\/|for a|for each)?\s*(?:kilo|kilogram|kg)\b/);
    if (amt) return proposeFromText(q, s, +amt[1]);
    if (/where does|come from|explain|how did you get|why is/.test(s)) { const id = matchFigure(s); if (id) return explain_figure(id); }
    if (/\bask\b.*\bfor\b|negotiat/.test(s)) return whatToAsk();
    if (/smaller|first month|less coffee|start small/.test(s)) {
      const kg = s.match(/(\d[\d,]*)\s*(?:kg|kilos?)/), days = s.match(/(\d{1,3})\s*days?/);
      return run_scenario({ ...(kg ? { firstMonthKg: +kg[1].replace(/,/g, "") } : { smaller: true }), ...(days ? { termsDays: +days[1] } : {}) });
    }
    const d = s.match(/(\d{1,3})\s*days?/);
    if (d && /pay|terms|if/.test(s)) return run_scenario({ termsDays: +d[1] });
    if (/latest|news|update|where (do )?things stand|status|what's new|what happened/.test(s)) return latest_update();
    const id = matchFigure(s);
    if (id && /what|where|how|which|explain/.test(s)) return explain_figure(id);
    return ask_fiona(q);
  }
  function say(who, html) { const li = document.createElement("li"); li.className = who; li.innerHTML = `<span class="who">${who === "me" ? "You" : "Answer"}</span>` + html; $("chat").appendChild(li); }
  const answerHtml = (r) => {
    const srcs = (r.sources || []).filter(Boolean);
    return `<p>${esc(r.text)}</p>${srcs.length ? `<p class="xs">Source:${srcs.map(badge).join("")}</p>` : ""}${r.calc ? `<p class="xs"><span class="tag t-calc">Calculated</span>${r.calc}</p>` : ""}${r.actions || ""}`;
  };
  function ask(q) {
    say("me", `<p>${esc(q)}</p>`);
    say("bot", pack ? answerHtml(route(q)) : "<p>Still reading the files. Try again in a moment.</p>");
    $("chat").lastElementChild.scrollIntoView({ block: "nearest" });
  }
  function renderChips() {
    const chips = [`What if they pay in ${cfg.alternativeTermsDays} days?`, "What if the first month is smaller?", `Where does ${money(pack.opening.value)} come from?`, `What should I ask ${cfg.buyer} for?`];
    $("chips").innerHTML = chips.map((c) => `<button type="button" class="chip">${esc(c)}</button>`).join("");
  }
  $("chips").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (b) ask(b.textContent); });
  $("askForm").addEventListener("submit", (e) => { e.preventDefault(); const q = $("askInput").value.trim(); if (!q) return; $("askInput").value = ""; ask(q); });
  $("chat").addEventListener("click", (e) => {
    const p = e.target.closest("[data-propose]"), c = e.target.closest("[data-cancel]");
    const id = (p || c) && (p ? p.dataset.propose : c.dataset.cancel);
    if (!id || !pending[id]) return;
    const x = pending[id]; delete pending[id];
    e.target.closest(".actions").remove();
    if (c) { say("bot", "<p>OK, nothing has changed.</p>"); return; }
    const d = defs().find((y) => y.key === x.key), t = new Date().toISOString();
    state.proposals.push({ id: "p" + Date.parse(t) + "_" + state.proposals.length, key: x.key, value: x.value, said: x.said, t, status: "open" });
    log(`${cfg.owner} proposed ${d.name} = ${fmtVal(d, x.value)}`); save(); renderQueue();
    say("bot", `<p>Added to ${esc(cfg.accountant)}'s list as a proposed change. The forecast does not change until she approves it.</p>`);
  });

  // Same functions for an ElevenLabs voice agent (client tools).
  // The Ask tab and the voice agent call these same functions.
  window.cashflowTools = { run_scenario, explain_figure, latest_update, ask_fiona,
    run_forecast: runForecastTool, get_situation: getSituation, what_would_change_the_answer: whatWouldChange };
  const showVoice = () => $("voicePanel").classList.toggle("hidden", !$("agentId").value.trim());
  $("agentId").addEventListener("input", showVoice);
  showVoice(); applyPrefs();
  if (!prefs.onboarded) openGuide();
  loadDemo();

})();
