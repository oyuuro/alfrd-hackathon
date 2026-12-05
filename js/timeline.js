// Updates timeline: entries with stable ids, newest first. No page code here, so test.html can check it.
(function (root) {
  "use strict";
  const F = root.Forecast;
  const T = {};
  const day = (s) => F.toDate(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const month = (s) => F.toDate(s).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  // Rounded for headlines ("about £12,200"); details use exact figures.
  T.about = (n) => { const r = Math.round(Math.abs(n) / 100) * 100; return (n < 0 && r ? "−£" : "£") + r.toLocaleString("en-GB"); };
  T.sort = (list) => list.slice().sort((a, b) => (a.t < b.t ? 1 : a.t > b.t ? -1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // Add an entry, or replace the entry with the same id. Never duplicates.
  T.upsert = (list, entry) => T.sort(list.filter((e) => e.id !== entry.id).concat([entry]));
  T.replay = (list, events) => events.reduce(T.upsert, list);
  const iso = (h) => { const d = h && new Date(h.value); return d && !isNaN(d) ? d.toISOString() : ""; };

  // Real events from the files, oldest first.
  // facts: { owner, buyer, now (ISO, fixed the first time the replay runs), analysis: { headline, body, sources }, needs: { count, body } }
  T.replayEvents = function (pack, facts) {
    const ev = [], me = pack.monthEnds;
    if (me.length > 1) {
      const a = me[0], b = me[me.length - 1];
      ev.push({ id: "bank-balances", t: b.date + "T23:59:00.000Z", dateOnly: true, type: "files", kind: "balances",
        headline: `Balance ${b.balance < a.balance ? "fell" : "rose"} from ${F.money0(a.balance)} to ${F.money0(b.balance)} since ${month(a.date)}`,
        body: "Month-end balances from the bank statements: " + me.map((m) => `${day(m.date)} ${F.money(m.balance)}`).join(", ") + ".",
        sources: me.map((m) => m.source) });
    }
    for (const s of pack.spotted) {
      const r = s.request;
      ev.push({ id: "spotted-" + s.id, t: r.iso || iso(r.date), type: "needs", kind: "spotted",
        headline: "Possible fake request to change bank details",
        body: `An email from ${s.lookalikeDomain} asks for payments to go to a new bank account. The supplier normally writes from ${s.usualDomain}. ${facts.accountant} is checking it before anything is paid.`,
        sources: [r.from.source].concat(r.details || []) });
    }
    const o = pack.offer, m = pack.offerMeta;
    ev.push({ id: "offer-" + pack.files.offer, t: (m && m.iso) || o.sentOn.value + "T00:00:00.000Z", dateOnly: !(m && m.iso), type: "files", kind: "offer",
      headline: `${facts.owner} forwarded ${facts.buyer}'s offer${o.comment ? `: “${o.comment.value}”` : ""}`,
      body: `About ${o.kgPerMonth.value.toLocaleString("en-GB")} kg a month, weekly from ${day(o.startDate.value)}, paid ${o.termsDays.value} days from invoice.` + (o.replyBy ? ` Reply needed by ${day(o.replyBy.value)}.` : ""),
      sources: [o.comment && o.comment.source, o.kgPerMonth.source, o.startDate.source, o.termsDays.source, o.replyBy && o.replyBy.source].filter(Boolean) });
    ev.push({ id: "analysis", t: facts.now, type: "calc", kind: "analysis", headline: facts.analysis.headline, body: facts.analysis.body, sources: facts.analysis.sources || [] });
    if (facts.needs.count) ev.push({ id: "needs-fiona", t: new Date(Date.parse(facts.now) + 1000).toISOString(), type: "needs", kind: "needs",
      headline: `Needs ${facts.accountant}: ${facts.needs.count} assumption${facts.needs.count > 1 ? "s" : ""} to check`, body: facts.needs.body, sources: [] });
    return ev.sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  };
  root.Timeline = T;
})(typeof window !== "undefined" ? window : globalThis);
