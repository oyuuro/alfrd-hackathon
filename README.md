# alfrd-hackathon

**Team name:** _[your team name here]_

Our entry for the Alfrd x Cognition hackathon (Agents in the Middle).

- **Route:** Advise
- **Client:** Larkhall Coffee Roasters (Maya), checked by her accountant Fiona
- **Level reached:** Level 1 (one question answered, numbers traced to file and line, assumptions stated, honest limits).
  Level 2 (voice what-ifs) is built and wired to an ElevenLabs agent, but it did not work reliably in our final tests, so it is not shown in the demo video.
- **What it does:** a phone-style "Cashflow Check" app. Maya gets a live **Updates** timeline answering *"Can I afford
  the Steamline deal before they pay me?"*, can **Ask** follow-ups, and Fiona works through a **review queue**. Everything
  stays marked **Draft – not checked by Fiona** until Fiona approves every assumption. It also flags a suspicious
  bank-details change email.
- **What is mocked / assumed:** the data is Keane & Keith's synthetic pack. Numbers that are not in the files (Steamline
  price per kg, green-coffee cost, roasting loss, other costs, carton size, buying and invoicing timing, usual weekly sales
  and costs) are yellow *assumption* boxes. Nothing is sent or decided automatically; Fiona's decisions are saved in the
  browser only (localStorage).
- **Demo video:** _[Loom / YouTube link]_
- **How Devin was used:** Devin wrote and tested the forecast, the Fiona check, the voice tool and this README from our
  plain-English instructions, committing after each step and opening the pull request. Claude Code did the final visual design pass.
- **Credit:** Keane & Keith synthetic data, Alfrd
- **Next:** an Open Banking feed, not built yet. Another client can be added in `js/config.js`.

## Open the app

- **Online:** https://oyuuro.github.io/alfrd-hackathon/
- It loads Larkhall's files from `data/` straight away; there is nothing to upload. They are byte-for-byte copies of
  the pack files (listed in `data/manifest.json`), so source links still point to the original file and line.
- **On your computer:** browsers block a double-clicked page from reading `data/`. Run `python3 -m http.server` in
  the repo folder and open http://localhost:8000, or use **Open data pack (.zip)** at the bottom of Updates.

## How it works

- **Guide** (shown on first open, re-open from the header): 3 short screens for Maya. "Connect Keane & Keith" is a demo
  button; it uses the files already in the app. Maya picks text updates or "read updates aloud" (the browser's own voice).
- **Updates:** "Where things stand" is pinned at the top and always recalculated. Below it is a timeline, newest first.
  **Play this week** replays real events from the files in time order, one every 3 seconds. Replaying twice never
  duplicates entries. When Fiona changes a number, a **Correction** entry says what changed and what the shortfall is now.
- **Ask:** questions are answered only by fixed functions, never by an AI: `run_scenario(termsDays, firstMonthKg,
  costPerKg)`, `explain_figure(id)`, `latest_update()` and `ask_fiona(question)`. Tax, legal or other advice questions go
  to Fiona's list. If Maya types a new amount (e.g. "coffee costs £8 a kilo"), the app reads it back and, if she agrees,
  sends it to Fiona as a proposed change.
- **Fiona:** the review queue, with proposed changes, questions, the bank-details warning and the assumptions. Each has
  Approve / Change / Hold (Reply / Hold for questions, Hold / Verified safe for the warning), saved with the time in the
  decision log. Once every assumption is approved, the "Answer for Maya" box appears; **Publish to Maya** posts it to
  Updates, and nothing leaves the app.
- **Voice (optional, Ask tab):** the public ElevenLabs agent ID is pre-filled (it is an ID, not a secret key). The agent
  gets the same functions as the Ask tab, all from `window.cashflowTools`: `run_scenario`, `explain_figure`,
  `latest_update`, `ask_fiona`, `run_forecast`, `get_situation` and `what_would_change_the_answer`. Every voice tool call
  is written to the tool log under the voice panel.
- Visual design: a clean, mobile-first fintech look (Inter, card layout, one accent colour, tabular numbers, motion only on user actions, respects reduced motion). All styles are in `css/app.css`, with colours and sizes as variables.
- Client-specific settings are in `js/config.js`, the calculations in `js/forecast.js` (unchanged), the timeline rules in
  `js/timeline.js` and the app in `js/app.js`.
- `test.html` checks that switching 60 to 30 days moves only Steamline's payments (on sample numbers, the files in `data/` and,
  optionally, the zip), and that replaying the timeline twice gives the same entries.
- `files.html` lists every file in a pack zip.

## Get the data pack (optional, for the Python starter scripts)

```bash
curl -L -o pack.zip https://github.com/1337Xcode/alfrd-keane-keith-pack/releases/download/v1.0/keane-keith-pack-full.zip
unzip pack.zip -d pack
python3 pack/starter/hello_world.py larkhall
python3 pack/starter/check.py
```

`pack/` and `pack.zip` are listed in `.gitignore`, so the 40 MB of data is never committed.

---

Credit: Keane & Keith synthetic data, Alfrd (CC BY 4.0)
