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
- **No static reward:** `plates.bin` is not a site file; it lives in a KV key (`REWARD`, key `b`) and the function returns it with the key in an `x-k` header only for a right answer. The client has no length, alphabet, salt or hash; it only sends paths of 12-64 letters/digits.
- **Source-only decoys:** the SVG has 3 shared layers that pair with several plates plus unused pairs, 26 decoy clues in all, planned so that with the real codes every one of the 36 characters A-Z, 0-9 leads at least one clue (the 22-character alphabet is not visible). Types: wrong character, character poison, ordering poison, four rabbit holes with a leader. Opaque layer ids. Only the hotspot table says which pair is real.
- **Reward (old note, before the server check):** visiting `/<answer>/` loads the normal 404 page; `plates.js` derives a key from the
  path (PBKDF2-SHA256, 600,000 rounds), and if it matches, decrypts `plates.bin` (AES-256-GCM) and
  turns the page into the reward: preview, three downloads, claim code. Any other path is an
  ordinary 404, with no sign anything was checked.
- **No acknowledgement anywhere.** No decoys, no dead-end pages. Wrong is just "no result".

## What a source reader sees, and why it doesn't help

- `plates.svg`: 44 layers of random squares. Each QR is two layers; neither scans on its own
  (the check proves it). The page stacks the pair with `mix-blend-mode: difference`, which XORs
  them into the real code on screen.
- Sprite ids are misleading: phone layers carry sector names assigned as a derangement (no scene
  has its own sector's name); banner layers carry clock labels (`c12`, `c2` …) assigned so that
  reading them in label order is wrong from any start, in either direction, with no correct
  neighbouring pair. Tables and symbols are shuffled.
- `plates.bin`: random bytes without the answer. Even with all 22 codes and the wrong order the
  search space is about 10^16 orders at 600,000 PBKDF2 rounds each.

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
no layer scans alone, opens the reward with the answer and confirms a near miss shows nothing.
It writes screenshots into `out/` (the reward one shows the claim code: do not share or commit).

Then copy `out/plates.js` and `out/plates.svg` (not `plates.bin`: upload it to the KV key above) into
`OT-ad-visories/docs/site-assets/404/plates/` and commit there. The build links them only when all
three are present (`_not_found_extras_present` in `scripts/build_site.py`). Removing them reverts
the 404 page; nothing secret is ever in that repo's history.

**Regenerating** (a scene changes, a box is off, new reward art) changes every layer and the salt,
so the same codes still work but all three files change. Re-measure a moved plate in `SCENES` or
`LIGHTS` (percentages of the image).

## Before real use

- Reward wording (`REWARD_HTML`, `REWARD_TITLE`) is a draft: owner to approve every line.
- Reward art: the lit plant ("Unit 200"), in four sizes.
- Changelog: no entry at launch; on the first valid claim, the owner's wording:
  "Change: Someone solved the ARG puzzle and claimed the reward. Congratulations."
