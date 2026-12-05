# alfrd-hackathon

**Team name:** _[your team name here]_

Our entry for the Alfrd x Cognition hackathon (Agents in the Middle).

- **Route:** Advise
- **Client:** Larkhall Coffee Roasters (Maya), checked by her accountant Fiona
- **Level reached:** Level 1 (one question answered, numbers traced to file and line, assumptions stated, honest limits).
  Level 2 (voice what-ifs) is built but has not been tried with a live ElevenLabs agent yet.
- **What it does:** answers Maya's *"Can I afford the Steamline deal before they pay me?"* with a weekly cash forecast,
  and keeps it marked **Draft – not checked by Fiona** until Fiona confirms every assumption.
- **What is mocked / assumed:** the data is Keane & Keith's synthetic pack. Numbers that are not in the files (Steamline
  price per kg, green-coffee cost, roasting loss, other costs, carton size, buying and invoicing timing, usual weekly sales
  and costs) are yellow *assumption* boxes. Nothing is sent or decided automatically; Fiona's decisions are saved in the
  browser only (localStorage).
- **How Devin was used:** Devin wrote and tested the forecast, the Fiona check, the voice tool and this README from our
  plain-English instructions, committing after each step and opening the pull request.
- **Credit:** Keane & Keith synthetic data, Alfrd
- **Next:** config per client and an Open Banking feed, not built yet.

## Open the page

- **Online:** https://oyuuro.github.io/alfrd-hackathon/ (works once GitHub Pages is switched on).
- **On your computer:** download this repo and double-click `index.html` to open it in your browser.

It opens the Steamline cash forecast (below). The list of every file in the pack is on `files.html`, linked at the top
of the page, grouped by `clients/`, `this-week/` and `firm/`. The zip is read inside your browser only - nothing is uploaded anywhere.

## Steamline cash forecast (Advise route, "Deal or no deal")

Open `index.html` and pick the zip. It answers Maya's question
*"Can I afford to take the Steamline deal before they pay me?"* with a weekly cash forecast from 1 December for three
scenarios: no deal, deal paid in 60 days, deal paid in 30 days.

- Green **from file** tags show the file and line each figure came from.
- Yellow **assumption** boxes are numbers that are not in the files. Change them and the page recalculates.
- The **Needs Fiona's check** list is what Fiona should confirm before Maya relies on the answer.
- Under the 60-day result, one sentence gives the green-coffee cost per kg at which the lowest balance drops below £0.
- **Fiona's check:** each assumption has **Confirm** / **Change** buttons, saved in this browser with a timestamped
  decision log. The headline reads "Draft – not checked by Fiona" until all are confirmed.
- **How this works and its limits** panel: what's read from files, what's assumed, what the tool can't know (roasting
  capacity, Steamline's ability to pay, VAT timing), and that data stays in the browser.
- **Voice (optional):** paste the ID of a public ElevenLabs Conversational AI agent. The page uses the official
  `@elevenlabs/client` SDK and gives the agent one client tool, `run_forecast(customer_terms_days, price_per_kg,
  kg_per_month)`, which runs our forecast in the browser and returns the lowest balance, its date and the date the balance
  is back at £0. In the ElevenLabs dashboard, add a **client tool** named `run_forecast` with those three number
  parameters and "wait for response" on. With no agent ID the voice panel stays hidden and the rest of the page works.
- `test.html` checks that switching 60 to 30 days moves only Steamline's payments, and leaves supplier payments on the
  same dates. It runs by itself; pick the zip to run it on the real files too.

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
