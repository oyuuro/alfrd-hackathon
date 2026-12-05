// Steamline cash forecast: reads the Keane & Keith pack zip in the browser and builds a weekly forecast.
// No libraries and no uploads. Works in any modern browser (uses DecompressionStream).
(function (root) {
  "use strict";
  const F = {};

  // ---------- Dates (all as "YYYY-MM-DD" strings, UTC maths) ----------
  const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  F.toDate = (s) => new Date(s + "T00:00:00Z");
  F.iso = (d) => d.toISOString().slice(0, 10);
  F.addDays = (s, n) => { const d = F.toDate(s); d.setUTCDate(d.getUTCDate() + n); return F.iso(d); };
  F.daysBetween = (a, b) => Math.round((F.toDate(b) - F.toDate(a)) / 86400000);
  F.nextWorkingDay = (s, holidays) => {
    let d = s;
    while ([0, 6].includes(F.toDate(d).getUTCDay()) || (holidays && holidays.has(d))) d = F.addDays(d, 1);
    return d;
  };
  F.prettyDate = (s) => F.toDate(s).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  F.money = (n) => (n < 0 ? "−£" : "£") + Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  F.money0 = (n) => (n < 0 ? "−£" : "£") + Math.round(Math.abs(n)).toLocaleString("en-GB");
  const num = (s) => parseFloat(String(s).replace(/[^\d.\-]/g, ""));
  const src = (file, line, note) => ({ file, line, note });

  // ---------- Zip reading ----------
  F.readZip = function (buf) {
    const v = new DataView(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
      if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("This does not look like a zip file.");
    const count = v.getUint16(eocd + 10, true);
    let p = v.getUint32(eocd + 16, true);
    const dec = new TextDecoder();
    const entries = {};
    for (let n = 0; n < count; n++) {
      const method = v.getUint16(p + 10, true);
      const compSize = v.getUint32(p + 20, true);
      const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true);
      const offset = v.getUint32(p + 42, true);
      const name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
      if (!name.endsWith("/")) entries[name] = { name, method, compSize, offset };
      p += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  };

  async function inflate(bytes, format) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  F.zipBytes = async function (buf, entry) {
    const v = new DataView(buf);
    const start = entry.offset + 30 + v.getUint16(entry.offset + 26, true) + v.getUint16(entry.offset + 28, true);
    const data = new Uint8Array(buf, start, entry.compSize);
    if (entry.method === 0) return data;
    if (entry.method === 8) return inflate(data, "deflate-raw");
    throw new Error("Unsupported zip compression in " + entry.name);
  };

  // ---------- Bank CSV (Format A, Windows-1252) ----------
  F.parseBankCsv = function (text, file) {
    const lines = text.split(/\r?\n/);
    const header = lines[0].split(",");
    const col = (n) => header.indexOf(n);
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      const c = lines[i].split(",");
      const [dd, mm, yyyy] = c[col("Transaction Date")].split("/");
      rows.push({
        file, line: i + 1, date: `${yyyy}-${mm}-${dd}`, type: c[col("Transaction Type")],
        desc: c[col("Transaction Description")],
        debit: c[col("Debit Amount")] ? num(c[col("Debit Amount")]) : 0,
        credit: c[col("Credit Amount")] ? num(c[col("Credit Amount")]) : 0,
        balance: num(c[col("Balance")]),
      });
    }
    return rows;
  };

  // ---------- Email (quoted-printable) ----------
  // Returns logical lines, each remembering which raw file lines it came from.
  F.emailLines = function (raw) {
    const rawLines = raw.split(/\r?\n/);
    const out = [];
    let cur = null;
    rawLines.forEach((l, i) => {
      if (!cur) cur = { text: "", start: i + 1, end: i + 1 };
      cur.end = i + 1;
      if (l.endsWith("=")) { cur.text += l.slice(0, -1); return; }
      cur.text += l;
      out.push(cur);
      cur = null;
    });
    if (cur) out.push(cur);
    out.forEach((o) => { o.text = o.text.replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); });
    return out;
  };

  function findInLines(lines, re, file) {
    for (const l of lines) {
      const m = l.text.match(re);
      if (m) return { m, source: src(file, l.start === l.end ? `${l.start}` : `${l.start}–${l.end}`, l.text.trim()) };
    }
    return null;
  }

  F.parseOfferEmail = function (raw, file) {
    const lines = F.emailLines(raw);
    const need = (re, what) => {
      const r = findInLines(lines, re, file);
      if (!r) throw new Error(`Could not find ${what} in ${file}`);
      return r;
    };
    const dateHdr = need(/^Date:\s*\w{3},\s*(\d{1,2})\s+(\w{3})\s+(\d{4})/, "the email date");
    const emailYear = +dateHdr.m[3];
    const emailMonth = MONTHS.findIndex((m) => m.startsWith(dateHdr.m[2].toLowerCase()));
    const kg = need(/about\s+([\d,]+)\s*kg\s+a\s+month/i, "the monthly kg");
    const start = need(/from\s+(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)/i, "the start date");
    const terms = need(/(\d+)\s+days\s+from\s+invoice/i, "the payment terms");
    const weekly = need(/delivered\s+weekly/i, "the delivery frequency");
    const cafes = findInLines(lines, /all\s+(\d+)\s+\w+\s+cafes/i, file);
    const startMonth = MONTHS.indexOf(start.m[2].toLowerCase());
    const startYear = startMonth < emailMonth ? emailYear + 1 : emailYear;
    const replyBy = findInLines(lines, /\bby\s+(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\b/i, file);
    const dateOf = (r) => { const mo = MONTHS.indexOf(r.m[2].toLowerCase()); return `${mo < emailMonth ? emailYear + 1 : emailYear}-${String(mo + 1).padStart(2, "0")}-${String(+r.m[1]).padStart(2, "0")}`; };
    // the forwarder's own words: first text after the headers, before the forwarded message
    const bodyStart = lines.findIndex((l) => l.text.trim() === "") + 1;
    const fwdAt = lines.findIndex((l, i) => i >= bodyStart && /forwarded message/i.test(l.text));
    const own = lines.slice(bodyStart, fwdAt < 0 ? bodyStart + 1 : fwdAt).filter((l) => l.text.trim());
    const fromHdr = (i0) => lines.slice(i0).find((l) => /^From:\s*/i.test(l.text));
    const forwarder = fromHdr(0), original = fwdAt >= 0 ? fromHdr(fwdAt) : null;
    const lineSrc = (l) => src(file, l.start === l.end ? `${l.start}` : `${l.start}–${l.end}`, l.text.trim());
    return {
      comment: own.length ? { value: own.map((l) => l.text.trim()).join(" "), source: lineSrc(own[0]) } : null,
      forwardedBy: forwarder ? { value: forwarder.text.replace(/^From:\s*/i, "").replace(/<.*>/, "").trim(), source: lineSrc(forwarder) } : null,
      originalFrom: original ? { value: original.text.replace(/^From:\s*/i, "").replace(/<.*>/, "").trim(), source: lineSrc(original) } : null,
      sentOn: { value: `${emailYear}-${String(emailMonth + 1).padStart(2, "0")}-${String(+dateHdr.m[1]).padStart(2, "0")}`, source: dateHdr.source },
      replyBy: replyBy ? { value: dateOf(replyBy), source: replyBy.source } : null,
      kgPerMonth: { value: num(kg.m[1]), source: kg.source },
      startDate: { value: `${startYear}-${String(startMonth + 1).padStart(2, "0")}-${String(+start.m[1]).padStart(2, "0")}`, source: start.source },
      termsDays: { value: +terms.m[1], source: terms.source },
      weekly: { value: true, source: weekly.source },
      cafes: cafes ? { value: +cafes.m[1], source: cafes.source } : null,
    };
  };

  // ---------- PROFILE.md ----------
  F.parseProfile = function (text, file) {
    const lines = text.split(/\r?\n/);
    const find = (re, what) => {
      for (let i = 0; i < lines.length; i++) { const m = lines[i].match(re); if (m) return { m, source: src(file, `${i + 1}`, lines[i].trim()) }; }
      throw new Error(`Could not find ${what} in ${file}`);
    };
    const rent = find(/£([\d,.]+)\/month standing order on the (\d+)/i, "the rent");
    const loan = find(/£([\d,.]+)\/month Direct Debit on the (\d+)/i, "the loan payment");
    const terms = find(/Green coffee.*?(\d+) days/i, "supplier terms");
    return {
      rent: { value: num(rent.m[1]), day: +rent.m[2], source: rent.source },
      loan: { value: num(loan.m[1]), day: +loan.m[2], source: loan.source },
      supplierTermsDays: { value: +terms.m[1], source: terms.source },
    };
  };

  // ---------- PDF text (ReportLab style: ASCII85 + Flate content streams) ----------
  function ascii85(str) {
    str = str.replace(/\s+/g, "").replace(/^<~/, "").replace(/~>.*$/, "");
    const out = [];
    let group = [];
    for (const ch of str) {
      if (ch === "z" && group.length === 0) { out.push(0, 0, 0, 0); continue; }
      group.push(ch.charCodeAt(0) - 33);
      if (group.length === 5) {
        let n = 0; for (const g of group) n = n * 85 + g;
        out.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
        group = [];
      }
    }
    if (group.length) {
      const k = group.length;
      while (group.length < 5) group.push(84);
      let n = 0; for (const g of group) n = n * 85 + g;
      out.push(...[(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].slice(0, k - 1));
    }
    return new Uint8Array(out);
  }

  function unescapePdf(s) {
    return s.replace(/\\(\d{1,3}|.)/g, (_, e) => {
      if (/^\d+$/.test(e)) return String.fromCharCode(parseInt(e, 8));
      return { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" }[e] ?? e;
    });
  }

  // Returns every text string in drawing order. "text item N" in sources counts from 1.
  F.pdfTextItems = async function (bytes) {
    const s = new TextDecoder("latin1").decode(bytes);
    const items = [];
    const re = /\/Filter\s*\[\s*\/ASCII85Decode\s*\/FlateDecode\s*\][\s\S]*?stream\r?\n([\s\S]*?)endstream/g;
    let m;
    while ((m = re.exec(s))) {
      const content = new TextDecoder("latin1").decode(await inflate(ascii85(m[1]), "deflate"));
      for (const t of content.matchAll(/\(((?:[^()\\]|\\[\s\S])*)\)\s*Tj/g)) items.push(unescapePdf(t[1]).replace(/[\x00-\x1f]/g, "").trim());
    }
    return items;
  };

  const MONEY_ITEM = /^[^\d\s]?([\d,]+\.\d{2})$/;

  F.parsePriceList = function (items, file, codeRe) {
    const rows = [];
    items.forEach((t, i) => {
      if (codeRe.test(t) && MONEY_ITEM.test(items[i + 2] || "")) {
        rows.push({ code: t, description: items[i + 1], price: num(items[i + 2].match(MONEY_ITEM)[1]), source: src(file, `text item ${i + 1}–${i + 3}`, `${t} ${items[i + 1]} ${items[i + 2].replace(/^[^\d]/, "£")}`) });
      }
    });
    const findItem = (re) => {
      // search the joined text so phrases split across items are still found
      let joined = "", starts = [];
      items.forEach((t) => { starts.push(joined.length); joined += t + " "; });
      const m = joined.match(re);
      if (!m) return null;
      const idx = starts.filter((p) => p <= m.index).length;
      return { m, source: src(file, `text item ${idx}`, m[0]) };
    };
    const valid = findItem(/(?:from|between)\s+\d{1,2}\s+\w+\s+\d{4}\s+(?:to|and)\s+(\d{1,2})\s+(\w+)\s+(\d{4})/i);
    const vat = findItem(/exclude UK VAT at (\d+)%/i);
    const terms = findItem(/Payment terms:\s*(\d+) days/i);
    return {
      rows,
      validTo: valid ? { value: `${valid.m[3]}-${String(MONTHS.indexOf(valid.m[2].toLowerCase()) + 1).padStart(2, "0")}-${valid.m[1].padStart(2, "0")}`, source: valid.source } : null,
      vatPct: vat ? { value: +vat.m[1], source: vat.source } : null,
      termsDays: terms ? { value: +terms.m[1], source: terms.source } : null,
    };
  };

  // Current café price for a product, from the most recent sales invoice that sells it.
  F.findInvoicePrice = function (invoices, productRe) {
    let best = null;
    for (const inv of invoices) {
      if (!inv.items.includes("GBP")) continue;
      // invoice line layout: description, quantity ("24 kg"), unit price
      const i = inv.items.findIndex((t, k) => productRe.test(t) && /^\d+(\.\d+)?\s*kg$/i.test(inv.items[k + 1] || "") && MONEY_ITEM.test(inv.items[k + 2] || ""));
      if (i < 0) continue;
      const j = i + 2;
      if (!best || inv.file > best.source.file) {
        best = { value: num(inv.items[j].match(MONEY_ITEM)[1]), source: src(inv.file, `text item ${i + 1}–${j + 1}`, `${inv.items[i]} … ${inv.items[j].replace(/^[^\d]/, "£")}`) };
      }
    }
    return best;
  };

  // ---------- Emails: spot bank-detail change requests from look-alike domains ----------
  const lineSpec = (l) => (l.start === l.end ? `${l.start}` : `${l.start}–${l.end}`);
  F.parseEml = function (raw, file) {
    const lines = F.emailLines(raw);
    const blank = lines.findIndex((l) => l.text.trim() === "");
    const head = lines.slice(0, blank < 0 ? lines.length : blank);
    const hdr = (name) => { const l = head.find((x) => new RegExp(`^${name}:`, "i").test(x.text)); return l ? { value: l.text.replace(/^[^:]+:\s*/, "").trim(), source: src(file, lineSpec(l), l.text.trim()) } : null; };
    const from = hdr("From"), date = hdr("Date"), subject = hdr("Subject");
    const address = from ? ((from.value.match(/<([^>]+)>/) || [null, from.value])[1]).trim().toLowerCase() : "";
    const d = date ? new Date(date.value) : null;
    // body text only: skip MIME headers and base64 attachment lines
    const body = lines.slice(blank + 1).filter((l) => l.text.trim() && !/^[A-Za-z0-9+/=]{40,}$/.test(l.text.trim()) && !/^(--|Content-|MIME-Version)/i.test(l.text.trim()));
    return { file, from, subject, date, address, domain: address.split("@")[1] || "", name: from ? from.value.replace(/<.*>/, "").replace(/"/g, "").trim() : "",
      iso: d && !isNaN(d) ? d.toISOString() : "", body, line: (l) => src(file, lineSpec(l), l.text.trim()) };
  };

  F.editDistance = function (a, b) {
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return dp[a.length][b.length];
  };

  const BANK_CHANGE = /\b(update|change|new|amend)\w*\b.{0,60}\b(bank|payment|account)\s+details\b/i;
  const ACCOUNT_LINE = /\b(sort\s*code|account\s*(number|no)|iban)\b/i;
  const PHONE = /(?:\+44\s?\d{2,4}|\b0\d{2,4})[\s-]?\d{3,4}[\s-]?\d{3,4}\b/;

  // A request to change bank details, sent from a domain 1-2 characters away from a domain that wrote earlier.
  F.findLookalikeBankChanges = function (emails) {
    const domains = [...new Set(emails.map((e) => e.domain).filter(Boolean))];
    const out = [];
    for (const e of emails) {
      const ask = e.body.find((l) => BANK_CHANGE.test(l.text));
      const details = e.body.filter((l) => ACCOUNT_LINE.test(l.text));
      if (!ask || !details.length || !e.domain) continue;
      for (const d of domains) {
        const distance = F.editDistance(d, e.domain);
        if (d === e.domain || distance < 1 || distance > 2) continue;
        const earlier = emails.filter((x) => x.domain === d && x.iso && x.iso < e.iso).sort((a, b) => (a.iso < b.iso ? 1 : -1));
        if (!earlier.length) continue;
        const withPhone = earlier.find((x) => x.body.some((l) => PHONE.test(l.text)));
        const genuine = withPhone || earlier[0];
        const phoneLine = withPhone ? withPhone.body.find((l) => PHONE.test(l.text)) : null;
        const usual = earlier.map((x) => { const l = x.body.find((y) => ACCOUNT_LINE.test(y.text)); return l ? x.line(l) : null; }).find(Boolean);
        out.push({
          id: `${e.file}|${d}`, lookalikeDomain: e.domain, usualDomain: d, distance,
          request: { file: e.file, name: e.name, from: e.from, subject: e.subject, date: e.date, ask: e.line(ask), details: details.map(e.line) },
          genuine: { file: genuine.file, name: genuine.name, from: genuine.from, subject: genuine.subject, date: genuine.date },
          phone: phoneLine ? { value: phoneLine.text.match(PHONE)[0], source: withPhone.line(phoneLine) } : null,
          usualDetails: usual || null,
        });
      }
    }
    return out;
  };

  // ---------- Load everything from the pack zip ----------
  F.config = (client) => {
    const cfg = typeof client === "object" && client ? client : (root.CLIENT_CONFIGS || {})[client || root.DEFAULT_CLIENT];
    if (!cfg) throw new Error("No client settings found. Make sure js/config.js is loaded before js/forecast.js.");
    return cfg;
  };

  // A file source is { names: [...], has(name), bytes(name) -> Uint8Array }: either the pack zip, or files served next to the page.
  F.zipSource = function (buf) {
    const z = F.readZip(buf);
    return { names: Object.keys(z), has: (n) => !!z[n], bytes: (n) => F.zipBytes(buf, z[n]) };
  };
  F.urlSource = async function (base) {
    const list = await (await fetch(base + "manifest.json", { cache: "no-cache" })).json();
    const files = {};
    await Promise.all(list.map(async (n) => {
      const r = await fetch(base + n.split("/").map(encodeURIComponent).join("/"));
      if (!r.ok) throw new Error("Could not load " + n);
      files[n] = new Uint8Array(await r.arrayBuffer());
    }));
    return { names: Object.keys(files), has: (n) => n in files, bytes: async (n) => files[n] };
  };

  F.loadPack = async function (input, client) {
    const cfg = F.config(client);
    const P = cfg.paths;
    const fsrc = input instanceof ArrayBuffer ? F.zipSource(input) : input;
    const names = fsrc.names;
    const z = Object.fromEntries(names.map((n) => [n, true]));
    const text = async (n, enc = "utf-8") => new TextDecoder(enc).decode(await fsrc.bytes(n));
    const pick = (re) => names.filter((n) => re.test(n)).sort();
    const need = (re, what) => { const p = pick(re); if (!p.length) throw new Error(`Could not find ${what} in the zip`); return p; };

    // Bank CSVs
    const bankFiles = need(P.bank, "the bank CSVs");
    const bankRows = [];
    for (const f of bankFiles) bankRows.push(...F.parseBankCsv(await text(f, "windows-1252"), f));
    bankRows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const monthEnds = bankFiles.map((f) => { const r = bankRows.filter((x) => x.file === f); const last = r[r.length - 1]; return { file: f, date: last.date, balance: last.balance, source: src(f, `${last.line}`, "Balance column, last row") }; });
    const lastRow = bankRows[bankRows.length - 1];

    // Profile, offer email, price lists, invoices, bank holidays
    if (!z[P.profile]) throw new Error(`Could not find ${P.profile} in the zip`);
    const profileFile = P.profile;
    const profile = F.parseProfile(await text(profileFile), profileFile);
    const emailFile = need(P.offerEmail, `the ${cfg.buyer} email`)[0];
    const offer = F.parseOfferEmail(await text(emailFile), emailFile);

    const priceFiles = need(P.priceLists, "the price lists");
    const greenFile = priceFiles.find((n) => cfg.green.file.test(n));
    const packFile = priceFiles.find((n) => cfg.packaging.file.test(n));
    if (!greenFile || !packFile) throw new Error("Could not find both price lists (green coffee and packaging) in the zip");
    const green = F.parsePriceList(await F.pdfTextItems(await fsrc.bytes(greenFile)), greenFile, cfg.green.code);
    const packaging = F.parsePriceList(await F.pdfTextItems(await fsrc.bytes(packFile)), packFile, cfg.packaging.code);

    const invoices = [];
    for (const f of pick(P.salesInvoices)) invoices.push({ file: f, items: await F.pdfTextItems(await fsrc.bytes(f)) });
    const archRivalPrice = F.findInvoicePrice(invoices, cfg.productInvoiceLine);

    const emails = [];
    for (const f of pick(P.emails)) emails.push(F.parseEml(await text(f), f));
    const spotted = F.findLookalikeBankChanges(emails);

    let holidays = new Set(), holidaySource = null;
    if (P.bankHolidays && z[P.bankHolidays]) {
      const j = JSON.parse(await text(P.bankHolidays));
      holidays = new Set(j[cfg.holidayRegion].events.map((e) => e.date));
      holidaySource = src(P.bankHolidays, `${cfg.holidayRegion} events`);
    }

    // Suggested baseline: average weekly money in / out over the bank CSVs, leaving out rent and loan (modelled separately).
    const isRent = (r) => cfg.bank.rent.test(r.desc) && r.debit > 0;
    const isLoan = (r) => cfg.bank.loan.test(r.desc) && r.debit > 0;
    const weeks = (F.daysBetween(bankRows[0].date, lastRow.date) + 1) / 7;
    const totalIn = bankRows.reduce((a, r) => a + r.credit, 0);
    const totalOut = bankRows.filter((r) => !isRent(r) && !isLoan(r)).reduce((a, r) => a + r.debit, 0);
    const rentRows = bankRows.filter(isRent), loanRows = bankRows.filter(isLoan);
    const range = bankFiles.map((f) => f.split("/").pop()).join(", ");

    return {
      client: cfg.id, config: cfg, files: { profile: profileFile, offer: emailFile, green: greenFile, packaging: packFile, invoices: invoices.map((i) => i.file), emails: emails.map((e) => e.file) },
      spotted, bankFiles, bankRows, monthEnds, holidays, holidaySource, profile, offer, green, packaging, archRivalPrice,
      rentRows, loanRows,
      opening: { value: lastRow.balance, date: lastRow.date, source: src(lastRow.file, `${lastRow.line}`, "Balance after the last transaction") },
      baseline: {
        weeks,
        weeklyIn: { value: totalIn / weeks, source: src(range, "all rows", `all money in ÷ ${weeks.toFixed(0)} weeks (${bankRows[0].date} to ${lastRow.date})`) },
        weeklyOut: { value: totalOut / weeks, source: src(range, "all rows except rent and loan", `money out except rent & loan ÷ ${weeks.toFixed(0)} weeks`) },
      },
    };
  };

  // ---------- The cash model ----------
  // inputs: plain numbers/dates (see defaultInputs). scenario: { deal: bool, termsDays: number }
  F.buildEvents = function (inp, scenario) {
    const ev = [];
    // payments are made in whole pence, so daily balances (rounded to pence in forecast()) don't drift
    const add = (date, amount, kind, label, source) => ev.push({ date, amount: Math.round(amount * 100) / 100, kind, label, source });
    const end = inp.horizonEnd;

    // Baseline: same money in and out every week (assumption), on the first day of each week.
    for (let d = inp.startDate; d <= end; d = F.addDays(d, 7)) {
      add(d, inp.baselineWeeklyIn, "baseline-in", "Usual weekly money in (assumption)", "assumption");
      add(d, -inp.baselineWeeklyOut, "baseline-out", "Usual weekly costs (assumption)", "assumption");
    }
    // Rent and loan on their fixed day each month, moved to the next working day.
    const [y0, m0] = inp.startDate.split("-").map(Number);
    for (let k = 0; ; k++) {
      const y = y0 + Math.floor((m0 - 1 + k) / 12), m = ((m0 - 1 + k) % 12) + 1;
      const first = `${y}-${String(m).padStart(2, "0")}-01`;
      if (first > end) break;
      for (const [item, label] of [[inp.rent, "Rent"], [inp.loan, "Loan repayment"]]) {
        const due = F.nextWorkingDay(`${y}-${String(m).padStart(2, "0")}-${String(item.day).padStart(2, "0")}`, inp.holidays);
        if (due >= inp.startDate && due <= end) add(due, -item.amount, label.toLowerCase().split(" ")[0], label, item.source);
      }
    }
    if (!scenario.deal) return ev.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

    // Steamline: weekly deliveries; supplier payments depend only on delivery dates, never on Steamline's terms.
    const kgWeek = (inp.kgPerMonth * 12) / 52;
    const greenKg = kgWeek / (1 - inp.roastLossPct / 100);
    const bags = kgWeek / inp.bagKg;
    const cartons = kgWeek / inp.kgPerCarton;
    const packagingCost = ((bags * inp.bagPricePer1000) / 1000 + (cartons * inp.cartonPricePer100) / 100) * (1 + inp.packagingVatPct / 100);
    // deliveries just after the horizon can still have bills due inside it (forecast() drops events after the horizon)
    for (let d = inp.dealStart; d <= F.addDays(end, Math.max(0, inp.buyDaysBefore)); d = F.addDays(d, 7)) {
      const invoice = F.addDays(d, inp.invoiceDelayDays);
      add(F.addDays(invoice, scenario.termsDays), kgWeek * inp.pricePerKg, "steamline-receipt",
        `Steamline pays for ${F.prettyDate(d)} delivery (${kgWeek.toFixed(1)} kg × ${F.money(inp.pricePerKg)}), ${scenario.termsDays} days after invoice`, "calc");
      const bought = F.addDays(d, -inp.buyDaysBefore);
      const paid = F.addDays(bought, inp.supplierTermsDays);
      add(paid, -greenKg * inp.greenPricePerKg, "supplier-green",
        `Green coffee for ${F.prettyDate(d)} delivery (${greenKg.toFixed(1)} kg × ${F.money(inp.greenPricePerKg)}), paid ${inp.supplierTermsDays} days after buying`, "calc");
      add(paid, -packagingCost, "supplier-packaging",
        `Bags & cartons for ${F.prettyDate(d)} delivery (incl. ${inp.packagingVatPct}% VAT), paid ${inp.supplierTermsDays} days after buying`, "calc");
      add(d, -kgWeek * inp.otherCostPerKg, "supplier-other",
        `Other costs for ${F.prettyDate(d)} delivery (${kgWeek.toFixed(1)} kg × ${F.money(inp.otherCostPerKg)})`, "calc");
    }
    return ev.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  };

  F.forecast = function (inp, scenario) {
    const events = F.buildEvents(inp, scenario).filter((e) => e.date >= inp.startDate && e.date <= inp.horizonEnd);
    const weeks = [];
    let bal = inp.openingBalance;
    for (let s = inp.startDate; s <= inp.horizonEnd; s = F.addDays(s, 7)) {
      const e = F.addDays(s, 6);
      const items = events.filter((x) => x.date >= s && x.date <= e);
      const moneyIn = items.filter((x) => x.amount > 0).reduce((a, x) => a + x.amount, 0);
      const moneyOut = items.filter((x) => x.amount < 0).reduce((a, x) => a + x.amount, 0);
      // lowest end-of-day balance inside the week (a bill can land before a receipt in the same week)
      let low = Infinity, lowDate = e;
      for (const day of [...new Set(items.map((x) => x.date))].sort()) {
        bal = Math.round((bal + items.filter((x) => x.date === day).reduce((a, x) => a + x.amount, 0)) * 100) / 100;
        if (bal < low) { low = bal; lowDate = day; }
      }
      if (low === Infinity) low = bal;
      weeks.push({ start: s, end: e, moneyIn, moneyOut, closing: bal, low, lowDate, items });
    }
    const lowest = weeks.reduce((lo, w) => (w.low < lo.low ? w : lo), weeks[0]);
    const firstReceipt = events.find((x) => x.kind === "steamline-receipt");
    return { scenario, weeks, lowest, firstReceipt: firstReceipt ? firstReceipt.date : null };
  };

  F.packagingRow = (pack, re) => {
    const r = pack.packaging.rows.find((x) => re.test(x.code));
    if (!r) throw new Error("Could not find packaging line " + re + " in the Pressmark price list");
    return r;
  };

  // Turn a loaded pack + assumptions into model inputs. Horizon runs 4 weeks past the later first payment.
  F.makeInputs = function (pack, a) {
    const termsMax = Math.max(pack.offer.termsDays.value, 30);
    const startDate = F.addDays(pack.opening.date, 1);
    const firstPay = F.addDays(F.addDays(pack.offer.startDate.value, a.invoiceDelayDays), termsMax);
    const weeksNeeded = Math.ceil((F.daysBetween(startDate, firstPay) + 1) / 7) + 4;
    return {
      startDate, horizonEnd: F.addDays(startDate, weeksNeeded * 7 - 1), openingBalance: pack.opening.value, holidays: pack.holidays,
      rent: { amount: pack.profile.rent.value, day: pack.profile.rent.day, source: pack.profile.rent.source },
      loan: { amount: pack.profile.loan.value, day: pack.profile.loan.day, source: pack.profile.loan.source },
      supplierTermsDays: pack.profile.supplierTermsDays.value,
      kgPerMonth: pack.offer.kgPerMonth.value, dealStart: pack.offer.startDate.value,
      bagKg: 1,
      bagPricePer1000: F.packagingRow(pack, pack.config.packaging.bag).price,
      cartonPricePer100: F.packagingRow(pack, pack.config.packaging.carton).price,
      packagingVatPct: pack.packaging.vatPct.value,
      ...a,
    };
  };

  root.Forecast = F;
  if (typeof module !== "undefined") module.exports = F;
})(typeof window !== "undefined" ? window : globalThis);
