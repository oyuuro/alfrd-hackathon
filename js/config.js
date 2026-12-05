// Everything specific to one client lives here. To add another client, copy this block and change the values;
// the engine (forecast.js) and the page (app.js) read only from this object.
(function (root) {
  "use strict";
  root.CLIENT_CONFIGS = {
    larkhall: {
      id: "larkhall",
      business: "Larkhall Coffee Roasters",
      owner: "Maya",
      accountant: "Fiona",
      buyer: "Steamline",
      product: "Arch Rival",
      paths: {
        bank: /^clients\/larkhall\/bank\/.*\.csv$/i,
        profile: "clients/larkhall/PROFILE.md",
        offerEmail: /^this-week\/larkhall\/email\/.*steamline.*\.eml$/i,
        priceLists: /^clients\/larkhall\/price-lists\/.*\.pdf$/i,
        salesInvoices: /^clients\/larkhall\/sales-invoices\/.*\.pdf$/i,
        emails: /^clients\/larkhall\/email\/.*\.eml$/i,
        bankHolidays: "reference/bank-holidays.json",
      },
      holidayRegion: "england-and-wales",
      bank: { rent: /STOCKWELL ARCHES.*RENT/i, loan: /ALDERWAY/i },
      green: { file: /bluebell/i, code: /^BB-[A-Z]+-[A-Z]+$/ },
      packaging: { file: /pressmark/i, code: /^PM-[A-Z0-9]+-[A-Z0-9]+$/, bag: /^PM-1KG/, carton: /^PM-SHIP/ },
      productInvoiceLine: /^Arch Rival Espresso Blend \(1 kg\)$/i,
      alternativeTermsDays: 30,
      // Starting values for numbers that are NOT in the files. Fiona confirms or changes each one.
      assumptionDefaults: { roastLossPct: 15, otherCostPerKg: 1.5, kgPerCarton: 12, buyDaysBefore: 7, invoiceDelayDays: 0, buffer: 0 },
      smallerFirstMonthShare: 0.5,
      // Fiona's decisions saved by the earlier version of the page, imported once
      legacyCheckKey: "larkhall-steamline-fiona-check-v1",
    },
  };
  root.DEFAULT_CLIENT = "larkhall";
})(typeof window !== "undefined" ? window : globalThis);
