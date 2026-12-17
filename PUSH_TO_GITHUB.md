# Publish your square-cards profile

Built from the Notion template you linked, recoloured to **cream & gold**:
animated SVG cards (header pixel portrait + name, about git-log, stack tiles,
stat towers, languages grid, streak graph, link buttons, footer) in light and
dark versions. The Portfolio Website project is listed via `profile/config.json` —
add more projects there (up to 4) as they ship.

## What's here

| File | Purpose |
|---|---|
| `profile/config.json` | **The only file you edit later** — name, role, about lines, stack, links, projects, colours |
| `profile/avatar.jpg` | Your photo (cropped to a 40×40 pixel portrait automatically) |
| `profile/fetch.mjs` | Fetches real GitHub data (GraphQL with token; labelled sample data without) |
| `profile/render.mjs` | Draws all cards + generates `README.md` |
| `profile/cards/` | Generated SVGs — don't edit by hand |
| `profile/preview.html` | Local preview in light & dark (open in a browser) |
| `.github/workflows/profile-cards.yml` | Daily auto-update of your real numbers |

## Publish (repo already initialised & committed locally)

In this folder:

```powershell
git push -u origin main --force
```

`--force` replaces the old generator README currently on GitHub (that repo's only file).

Then on GitHub: **Actions tab → "Profile cards" → Run workflow** (or wait — it also
starts automatically on push). When it goes green, open your profile: the
**"Sample data"** labels will be gone and your real numbers will show.
If the run fails while pushing, set Settings → Actions → General →
Workflow permissions → **Read and write permissions**, save, and re-run.

> First-preview note: locally there is no token, so cards say "Sample data".
> That label disappears once the GitHub Actions run (which has a token) updates them.

## Update later

1. Edit only `profile/config.json`
2. `npm run build` to preview (`profile/preview.html`)
3. `git add .; git commit -m "Update profile"; git push`

The workflow refreshes numbers daily by itself. Run `git pull` before your next
edit, because the daily run adds its own commits.

## Add projects later

In `profile/config.json`, fill `"projects"` with up to 4 entries:
`{"name":"...","description":"one sentence","language":"Python","tags":["ML","API"],"url":"https://github.com/..."}` — rebuild, and the project cards appear automatically.
