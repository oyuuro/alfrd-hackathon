# alfrd-hackathon

**Team name:** _[your team name here]_

Our entry for the Alfrd x Cognition hackathon (Agents in the Middle).

## Open the page

- **Online:** https://oyuuro.github.io/alfrd-hackathon/ (works once GitHub Pages is switched on).
- **On your computer:** download this repo and double-click `index.html` to open it in your browser.

Then click **Choose file** and pick `keane-keith-pack-full.zip`. The page lists every file, grouped by
`clients/`, `this-week/` and `firm/`. The zip is read inside your browser only - nothing is uploaded anywhere.

## Steamline cash forecast (Advise route, "Deal or no deal")

Open `steamline.html` (or click the link at the top of the pack browser) and pick the zip. It answers Maya's question
*"Can I afford to take the Steamline deal before they pay me?"* with a weekly cash forecast from 1 December for three
scenarios: no deal, deal paid in 60 days, deal paid in 30 days.

- Green **from file** tags show the file and line each figure came from.
- Yellow **assumption** boxes are numbers that are not in the files. Change them and the page recalculates.
- The **Needs Fiona's check** list is what Fiona should confirm before Maya relies on the answer.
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
