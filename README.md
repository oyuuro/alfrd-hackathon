# alfrd-hackathon

**Team name:** _[your team name here]_

Our entry for the Alfrd x Cognition hackathon (Agents in the Middle).

## Open the page

- **Online:** https://oyuuro.github.io/alfrd-hackathon/ (works once GitHub Pages is switched on).
- **On your computer:** download this repo and double-click `index.html` to open it in your browser.

Then click **Choose file** and pick `keane-keith-pack-full.zip`. The page lists every file, grouped by
`clients/`, `this-week/` and `firm/`. The zip is read inside your browser only - nothing is uploaded anywhere.

## Cashflow Check (Advise route, "Deal or no deal")

Open `index.html` (or the GitHub Pages site) and pick the original pack zip. Fiona, the accountant, goes through six steps top to bottom:

1. **Question from Maya** – the Steamline offer, read from the email, each term linked to its line.
2. **What I read** – every file used and what was taken from it.
3. **Answer** – a live yes/no verdict, three scenarios (no deal / 60 days / 30 days) and a daily balance chart.
4. **What I'm not sure about** – the assumptions, sorted by how much they matter. Fiona confirms or changes each one. Decisions are saved in this browser with a time-stamped log.
5. **Spotted for Fiona** – any email asking to change a supplier's bank details from a look-alike web address.
6. **Answer for Maya** – appears once every assumption is confirmed. Copy the text; nothing is sent.

Click any grey file badge to see the original line of text from the file. Nothing is uploaded; the only thing loaded from the internet is the Chart.js chart library.

- Client-specific settings (file names, supplier codes, starting assumptions) are all in `js/config.js`.
- The calculations are in `js/forecast.js`, and the page itself is in `js/app.js`.
- `test.html` checks that switching 60 to 30 days moves only Steamline's payments and leaves supplier payments on the same dates.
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
