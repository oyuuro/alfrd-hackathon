# alfrd-hackathon

**Team name:** _[your team name here]_

Our entry for the Alfrd x Cognition hackathon (Agents in the Middle).

- **Route:** Advise
- **Client:** Larkhall Coffee Roasters (Maya), checked by her accountant Fiona
- **Level reached:** Level 1 (one question answered, numbers traced to file and line, assumptions stated, honest limits).
  Level 2 (voice what-ifs) is built but has not been tried with a live ElevenLabs agent yet.
- **What it does:** a guided six-step "Cashflow Check" that answers Maya's *"Can I afford the Steamline deal before they
  pay me?"*, keeps it marked **Draft – not checked by Fiona** until Fiona confirms every assumption, and flags a
  suspicious bank-details change email.
- **What is mocked / assumed:** the data is Keane & Keith's synthetic pack. Numbers that are not in the files (Steamline
  price per kg, green-coffee cost, roasting loss, other costs, carton size, buying and invoicing timing, usual weekly sales
  and costs) are yellow *assumption* boxes. Nothing is sent or decided automatically; Fiona's decisions are saved in the
  browser only (localStorage).
- **How Devin was used:** Devin wrote and tested the forecast, the Fiona check, the voice tool and this README from our
  plain-English instructions, committing after each step and opening the pull request.
- **Credit:** Keane & Keith synthetic data, Alfrd
- **Next:** an Open Banking feed, not built yet. Another client can be added in `js/config.js`.

## Open the page

- **Online:** https://oyuuro.github.io/alfrd-hackathon/ (works once GitHub Pages is switched on).
- **On your computer:** download this repo and double-click `index.html` to open it in your browser.

It opens Cashflow Check (below). The list of every file in the pack is on `files.html`, linked at the top
of the page, grouped by `clients/`, `this-week/` and `firm/`. The zip is read inside your browser only - nothing is uploaded anywhere.

## Cashflow Check (Advise route, "Deal or no deal")

Open `index.html` (or the GitHub Pages site) and pick the original pack zip. Fiona, the accountant, goes through six steps top to bottom:

1. **Question from Maya** – the Steamline offer, read from the email, each term linked to its line.
2. **What I read** – every file used and what was taken from it.
3. **Answer** – a live yes/no verdict, three scenarios (no deal / 60 days / 30 days) and a daily balance chart. Under the
   60-day card, one sentence gives the green-coffee cost per kg at which the lowest balance drops below £0.
4. **What I'm not sure about** – the assumptions, sorted by how much they move the 60-day lowest balance, with a
   break-even sentence for the top one. Each has **Confirm** / **Change** buttons, saved in this browser with a
   timestamped decision log. The header reads "Draft – not checked by Fiona" until all are confirmed.
5. **Spotted for Fiona** – any email asking to change a supplier's bank details from a look-alike web address.
6. **Answer for Maya** – appears once every assumption is confirmed. Copy the text; nothing is sent.

- Click any grey file badge to see the original line of text from the file.
- **How this works and its limits** panel: what's read from files, what's assumed, what the tool can't know (roasting
  capacity, Steamline's ability to pay, VAT timing), and that data stays in the browser.
- **Voice (optional):** paste the ID of a public ElevenLabs Conversational AI agent. The page uses the official
  `@elevenlabs/client` SDK and gives the agent one client tool, `run_forecast(customer_terms_days, price_per_kg,
  kg_per_month)`, which runs our forecast in the browser and returns the lowest balance, its date and the date the balance
  is back at £0. In the ElevenLabs dashboard, add a **client tool** named `run_forecast` with those three number
  parameters and "wait for response" on. With no agent ID the voice panel stays hidden and the rest of the page works.
- Nothing is uploaded. The page loads only the Chart.js chart library from the internet, plus the ElevenLabs SDK if you
  start a voice chat.
- Client-specific settings (file names, supplier codes, starting assumptions) are all in `js/config.js`. The
  calculations are in `js/forecast.js`, and the page itself is in `js/app.js`.
- `test.html` checks that switching 60 to 30 days moves only Steamline's payments, and leaves supplier payments on the
  same dates. It runs by itself; pick the zip to run it on the real files too.
- `files.html` lists every file in the pack.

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
