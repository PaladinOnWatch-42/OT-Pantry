# stock

The 404 puzzle for ot-advisories.com. This branch has no shared history with `main` on purpose:
the nightly ingest clones `main` only (shallow), and the Obsidian vault lives on `main`. Keep it
that way. Nothing here belongs in `clippings/`.

**Never commit the codes, the answer or the claim code.** They live in the password manager. The
generator asks for them at the prompt and writes none of them to disk.

## How the puzzle works

- **Phone scenes (16, picked at random per load).** Tapping a scene's "404" plate opens a QR:
  `Sector order: X — but only once you see the bigger picture.`
- **Banner (screens 1200 px and wider).** Tapping one of the six workers' flashlights opens a QR:
  `X · goto /<take it from the top, lights all around><vignettes in sector order>/`
- **Answer:** the six flashlight codes clockwise from Unit 404 (Unit, Line, Tower, Combine,
  Valve, Locomotive), then the 16 scene codes in CISA sector order (Chemical … Water, the order of
  `SCENES` in `make_plates.py`). 22 characters. Case and punctuation in the path are ignored.
- **Server check (since 2026-12-13):** the page no longer derives a key from the path. A plausible path is POSTed to a Pages Function (`arcana_function.js`, route `/api/h`) that compares an HMAC against a secret and, only if right, returns the key for `plates.bin`. Wrong and throttled answers get the same empty reply. Throttle: a Durable Object counter (`arcana_rl_worker.js`), 20 per IP and 600 total per hour. Secrets `AR_K`/`AR_V` are printed once by the generator and set on the Pages project; never commit them.
- **No hotspot map in the page (since 2026-12-15):** `viewer.js` is ~4 KB and holds no boxes, layers or ids. A tap POSTs the scene key (empty for the banner) and its position (percent of the image) to a Pages Function (`arcana_plate.js`, route `/api/p`), which hit-tests against `viewer.json` (KV key `p`) and returns the plate's QR path and box only on a hit; a miss, bad input or a throttled request gets the same `{}`. Click throttle in the same Durable Object, 1000 per IP and 30,000 total per hour. There is no `plates.svg`, no XOR layer pair and no decoy layer any more: nothing to dump. Page behaviour: taps are never dropped while a request is out, the first hit opens the plate and later replies are ignored, the plate stays up until the close button or Esc (backdrop taps are ignored for 500 ms), and a found plate reopens from a client cache with no request.
- **Answer check:** the page POSTs its path to `/api/h` on every 404 load (no length or alphabet test in the client); the function normalises, drops anything outside 12-64 letters/digits before throttling, and compares an HMAC (`AR_V`). Only a right answer gets `plates.bin` (KV key `b`) and the key (`x-k`). Throttle 20 per IP / 3000 total per hour.
- **KV and secrets:** namespace bound as `REWARD` (keys `p`, `b`), Durable Object binding `RL`, secrets `AR_K`/`AR_V`; none of it is in a repo.
- **No acknowledgement anywhere.** No decoys, no dead-end pages. Wrong is just "no result".

## What a source reader sees, and why it doesn't help

- `viewer.js`: the click handler and the answer fetch. No hotspots, QR data, plate ids, hash, salt,
  length or alphabet; `make_plates.py --check` greps for each.
- `/api/p` answers only for a real hit and is throttled; probing a grid of positions is a few
  hundred requests an hour per address against about 16 scenes of 1000 cells each.
- `plates.bin` is served only for the right path, after the throttle, and is encrypted anyway.

## Running it

Needs `segno` and `cryptography`; the check also needs `zxing-cpp`, `Pillow`, Node and Playwright.

```
python3 -m pip install segno cryptography zxing-cpp pillow
python3 make_plates.py --reward-dir ~/reward --out out --check ~/OT-ad-visories
```

`--reward-dir` holds `preview`, `desktop`, `phone`, `meeting` (`.png`, `.webp` or `.jpg`).
`--demo` uses random codes and placeholder images and prints the answer, for testing only.

The check builds a 404-only site from the OT-ad-visories checkout with the real
Content-Security-Policy, taps every target in Chromium, decodes each QR off the screen, confirms
the real Pages Functions (run against a stub KV) answer, checks misses, quick repeat taps, Esc and the close button, opens the reward with the answer and confirms a near miss shows nothing.
It writes screenshots into `out/` (the reward one shows the claim code: do not share or commit).

Then copy `out/viewer.js` (not `viewer.json` or `plates.bin`: upload them to KV keys `p` and `b`) into
`OT-ad-visories/docs/site-assets/404/plates/` and commit there. The build links the script only when it is present (`_not_found_extras_present` in `scripts/build_site.py`). Removing them reverts
the 404 page; nothing secret is ever in that repo's history.

**Regenerating** (a scene changes, a box is off, new reward art) changes the QR paths and the keys,
so the same codes still work but viewer.js (unchanged unless the template is), viewer.json and plates.bin are redone. Re-measure a moved plate in `SCENES` or
`LIGHTS` (percentages of the image).

## Before real use

- Reward wording (`REWARD_HTML`, `REWARD_TITLE`) is a draft: owner to approve every line.
- Reward art: the lit plant ("Unit 200"), in four sizes.
- Changelog: no entry at launch; on the first valid claim, the owner's wording:
  "Change: Someone solved the ARG puzzle and claimed the reward. Congratulations."
