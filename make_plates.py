#!/usr/bin/env python3
"""Generate the 404 extras (plates.js, plates.svg, plates.bin) for OT-ad-visories.

Read README.md first. The codes, the answer and the claim code are typed in at the prompt and
never written to disk by this script. Copy the three output files into
OT-ad-visories/docs/site-assets/404/plates/ and commit them there.

    python3 make_plates.py --reward-dir ~/reward --out ./out --check ~/OT-ad-visories
    python3 make_plates.py --demo --out ./out --check ~/OT-ad-visories   # random codes, prints the answer

Needs: segno, cryptography. --check also needs zxing-cpp and Node with Playwright.
"""

from __future__ import annotations

import argparse
import base64
import getpass
import hmac
import json
import os
import random
import secrets
import string
import struct
import subprocess
import sys
from pathlib import Path

import segno
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

HERE = Path(__file__).resolve().parent

# Characters a code may use: one case, no look-alikes (0/O, 1/I/L, 2/Z, 5/S, 8/B, 6/G).
ALPHABET = "ACDEFHJKMNPRTUVWXY3479"
QR_MODULES = 37
DECOY_GROUPS = 3
GROUP_SIZE = 3
QR_VERSION = 5          # 37 x 37 modules; every code uses the same size so the layers line up
QR_ERROR = "m"

# What each QR says. {c} is the code.
SCENE_TEXT = "Sector order: {c} — but only once you see the bigger picture."
LIGHT_TEXT = "{c} · goto /<take it from the top, lights all around><vignettes in sector order>/"

# The 16 phone scenes in sector order (alphabetical by the labels on the site's /sectors/ page), with the plate's box as
# percentages of the image: left, top, width, height. Measured 2026-12-12 from the 640 px copies.
SCENES = [
    ("distillation", "chemical", (50, 45, 31, 16)),
    ("escalator", "commercial", (49, 64, 26, 19)),
    ("tower", "communications", (62, 42, 18, 13)),
    ("spillway", "dams", (66, 32, 23, 17)),
    ("launcher", "defense", (64, 29, 24, 15)),
    ("engine", "emergency", (45, 44, 18, 16)),
    ("turbine", "energy", (58, 41, 21, 17)),
    ("vault", "financial", (40, 36, 27, 15)),
    ("combine", "food", (70, 26, 14, 14)),
    ("session", "government", (20, 64, 32, 13)),
    ("or", "healthcare", (2, 27, 15, 16)),
    ("pager", "it", (22, 60, 32, 10)),
    ("line", "manufacturing", (50, 29, 17, 22)),
    ("reactor", "nuclear", (10, 71, 40, 23)),
    ("locomotive", "transportation", (58, 15, 27, 11)),
    ("valve", "water", (44, 44, 13, 13)),
]

# The banner's six flashlights, clockwise from Unit 404 at the top: box as percentages of the
# banner (2614 x 653), covering the worker, the lamp and the start of the beam.
LIGHTS = [
    ("unit", (48, 9, 5, 19)),
    ("line", (79.5, 4, 4.5, 18)),
    ("tower", (87, 63, 4, 18)),
    ("combine", (68.5, 78, 4.5, 18)),
    ("valve", (32.5, 79, 4.5, 18)),
    ("locomotive", (0, 60, 4, 22)),
]

# The reward files: (key in the bundle, file stem looked for in --reward-dir, download name).
REWARD_FILES = [
    ("preview", "preview", None),
    ("desktop", "desktop", "ot-advisories-unit-200-3840x2160"),
    ("phone", "phone", "ot-advisories-unit-200-phone"),
    ("meeting", "meeting", "ot-advisories-unit-200-meeting-1920x1080"),
]
MIME = {".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}

# DRAFT wording: the owner approves every reader-visible line before real use.
REWARD_HTML = """<style>
.rw{{max-width:1100px;margin:0 auto;padding:28px 18px 36px;color:#e8e0d0;}}
.rw h1{{font-size:clamp(26px,3vw,44px);font-weight:800;letter-spacing:-1px;margin:6px 0 10px;}}
.rw h1 em{{font-style:normal;color:#f0a820;text-shadow:0 0 20px rgba(240,168,32,0.45);}}
.rw img{{display:block;width:100%;height:auto;border:1px solid #333;border-radius:4px;margin:14px 0;}}
.rw p{{font-size:15px;line-height:1.6;margin:8px 0;}}
.rw-dl a{{color:#f0a820;font-weight:600;text-decoration:none;margin-right:18px;white-space:nowrap;}}
.rw-dl a:hover{{text-decoration:underline;}}
.rw code{{font-size:16px;color:#f0a820;letter-spacing:1px;}}
</style>
<div class="rw">
<div class="hero-eyebrow">200 &middot; OK</div>
<h1>Unit 200: All systems <em>nominal</em>.</h1>
<img data-f="preview" alt="The plant, running with the lights on.">
<p class="rw-dl"><a data-f="desktop">Desktop wallpaper</a><a data-f="phone">Phone wallpaper</a><a data-f="meeting">Meeting background</a></p>
<p>First to solve? Send this code through the <a href="/contact/" style="color:#f0a820">Contact page</a>: <code>{claim}</code></p>
</div>"""
REWARD_TITLE = "200 — All systems nominal"


RABBIT = "%44%69%64%20%79%6F%75%20%74%72%79%20%65%6E%63%6F%64%69%6E%67%20%69%74%3F"   # "Did you try encoding it?"
RABBIT_SCENE = "".join(f"%{b:02X}" for b in b"Did you encode it?")   # the scene clue has less room


SCENE_ORDER_POISON = [
    " — but read it backwards once you see the bigger picture.",
    " — once in each direction, but only once you see the bigger picture.",
    " — take it from the bottom, but only once you see the bigger picture.",
    " — but only once you see the bigger picture, then reverse it.",
    " — but only once you see the bigger picture. Start from the other end.",
    " — but only once you see the bigger picture, counting from Z.",
    " — but only once you see the bigger picture, reading right to left.",
]
LIGHT_ORDER_POISON = [   # each at most 5 bytes longer than the real clue (the QR is full)
    [("take it from the top", "take it from the bottom")],
    [("lights all around", "lights once each way")],
    [("lights all around", "lights the other way")],
    [("vignettes in sector order", "vignettes in reverse order")],
    [("take it from the top", "take it from the end")],
    [("take it from the top", "take it from the bottom"), ("vignettes in sector order", "vignettes in reverse order")],
]
FULL_SET = string.ascii_uppercase + string.digits   # all 36, so a source dump shows no 22-character alphabet
MIN_DECOYS = 26


def decoy_texts(real_texts: set[str], real_leaders: list[str], rng: random.Random) -> list[tuple[str, str]]:
    """Plan every decoy clue as (kind, text). Leaders are chosen so that, with the real codes, each
    of the 36 characters leads at least one clue and counts stay as even as possible. Types: exact
    template with a wrong character, character poison (two characters, or lower case), ordering
    poison, and four rabbit holes with a leader like the real clues. No text repeats."""
    counts = {c: 0 for c in FULL_SET}
    for c in real_leaders:
        counts[c] += 1
    per_kind = {k: ["rabbit"] * 2 + ["order"] * 3 + ["two"] + ["wrong"] * 7 for k in "sb"}
    per_kind["b"][-1] = "lower"
    plan = [(k, t) for k in "sb" for t in per_kind[k]]
    used = set(real_texts)
    out = []

    def build(kind: str, typ: str, c: str) -> str:
        tpl = SCENE_TEXT if kind == "s" else LIGHT_TEXT
        if typ == "wrong":
            return tpl.format(c=c)
        if typ == "two":
            return tpl.format(c=c + rng.choice(ALPHABET))
        if typ == "lower":
            return tpl.format(c=c.lower())
        if typ == "rabbit":
            return f"Sector order: {c} — {RABBIT_SCENE}" if kind == "s" else f"{c} · {RABBIT}"
        if kind == "s":
            return "Sector order: " + c + rng.choice(SCENE_ORDER_POISON)
        t = tpl.format(c=c)
        for old, new in rng.choice(LIGHT_ORDER_POISON):
            t = t.replace(old, new, 1)
        return t

    def place(kind: str, typ: str) -> None:
        order = sorted(FULL_SET, key=lambda c: (counts[c], rng.random()))
        for c in order:
            for _ in range(8):
                t = build(kind, typ, c)
                if t in used:
                    continue
                try:
                    qr_matrix(t)
                except segno.DataOverflowError:
                    continue
                used.add(t)
                counts[c] += 1
                out.append((kind, t))
                return
        raise RuntimeError("no decoy text fits")

    for kind, typ in plan:
        place(kind, typ)
    extra = 0
    while min(counts.values()) == 0 and extra < 20:
        place("sb"[extra % 2], "wrong")
        extra += 1
    rng.shuffle(out)
    return out


def ask_codes(label: str, names: list[str]) -> list[str]:
    print(f"\n{label}")
    out = []
    for name in names:
        while True:
            c = getpass.getpass(f"  {name}: ").strip().upper()
            if len(c) == 1 and c in ALPHABET:
                out.append(c)
                break
            print(f"    one character from {ALPHABET}")
    return out


def qr_matrix(text: str) -> list[list[int]]:
    q = segno.make(text, version=QR_VERSION, error=QR_ERROR, mode="byte", boost_error=False)
    return [[1 if v else 0 for v in row] for row in q.matrix]


def path_for(bits: list[list[int]]) -> str:
    """One SVG path of horizontal runs of 1s."""
    parts = []
    for y, row in enumerate(bits):
        x = 0
        while x < len(row):
            if row[x]:
                n = 1
                while x + n < len(row) and row[x + n]:
                    n += 1
                parts.append(f"M{x} {y}h{n}v1h-{n}z")
                x += n
            else:
                x += 1
    return "".join(parts)


def reward_files(reward_dir: Path | None, demo: bool) -> dict[str, tuple[bytes, str, str]]:
    out = {}
    for key, stem, download in REWARD_FILES:
        found = None
        if reward_dir:
            for ext in MIME:
                if (reward_dir / f"{stem}{ext}").is_file():
                    found = reward_dir / f"{stem}{ext}"
                    break
        if found is None:
            if not demo:
                sys.exit(f"missing {stem}.(png|webp|jpg) in {reward_dir}")
            data, ext = demo_image(key), ".png"
        else:
            data, ext = found.read_bytes(), found.suffix.lower()
        out[key] = (data, MIME[ext], (download or stem) + ext)
    return out


def demo_image(key: str) -> bytes:
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        sys.exit("--demo without --reward-dir needs Pillow for placeholder images")
    import io
    size = {"preview": (1200, 675), "desktop": (3840, 2160), "phone": (1290, 2796),
            "meeting": (1920, 1080)}[key]
    im = Image.new("RGB", size, (12, 10, 6))
    d = ImageDraw.Draw(im)
    d.rectangle([size[0] // 10, size[1] // 3, size[0] * 9 // 10, size[1] * 2 // 3], outline=(240, 168, 32), width=6)
    d.text((size[0] // 8, size[1] // 2), f"PLACEHOLDER {key} {size[0]}x{size[1]}", fill=(240, 168, 32))
    buf = io.BytesIO()
    im.save(buf, "PNG")
    return buf.getvalue()


def bundle(files: dict, claim: str) -> bytes:
    manifest = {"t": REWARD_TITLE, "h": REWARD_HTML.format(claim=claim), "f": {}}
    blobs, off = [], 0
    for key, (data, mime, name) in files.items():
        manifest["f"][key] = [off, len(data), mime, name]
        blobs.append(data)
        off += len(data)
    head = json.dumps(manifest, separators=(",", ":")).encode()
    return struct.pack(">I", len(head)) + head + b"".join(blobs)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=HERE / "out")
    ap.add_argument("--reward-dir", type=Path)
    ap.add_argument("--demo", action="store_true", help="random codes and claim code; prints the answer")
    ap.add_argument("--check", type=Path, metavar="SITE_REPO",
                    help="after generating, test the result in a browser against this OT-ad-visories checkout")
    args = ap.parse_args()

    if args.demo:
        lights = [secrets.choice(ALPHABET) for _ in LIGHTS]
        scenes = [secrets.choice(ALPHABET) for _ in SCENES]
        claim = "-".join("".join(secrets.choice(ALPHABET) for _ in range(4)) for _ in range(3))
    else:
        lights = ask_codes("Flashlight codes, clockwise from Unit 404:", [n for n, _ in LIGHTS])
        scenes = ask_codes("Scene codes, in sector order:", [f"{s} ({k})" for k, s, _ in SCENES])
        claim = getpass.getpass("\nClaim code (blank = make one and show it once): ").strip()
        if not claim:
            claim = "-".join("".join(secrets.choice(ALPHABET) for _ in range(4)) for _ in range(3))
            print(f"  claim code: {claim}   <- store it in your password manager now")
    answer = "".join(lights) + "".join(scenes)
    if args.demo:
        print(f"demo answer: /{answer}/   claim code: {claim}")

    rng = random.SystemRandom()

    # Every plate is a pair of noise layers whose XOR is its QR. Hotspot rows name the pair by
    # opaque ids; nothing in the SVG says which layers belong together.
    plates = []   # dicts: kind, key/name, box, text
    for (key, _sector, box), code in zip(SCENES, scenes):
        plates.append({"kind": "s", "key": key, "box": box, "tpl": SCENE_TEXT, "code": code})
    for (name, box), code in zip(LIGHTS, lights):
        plates.append({"kind": "b", "key": name, "box": box, "tpl": LIGHT_TEXT, "code": code})

    used = set()

    def new_id():
        while True:
            i = rng.choice(string.ascii_lowercase) + "".join(rng.choice(string.ascii_lowercase + string.digits) for _ in range(5))
            if i not in used:
                used.add(i)
                return i

    xor = lambda p, q: [[p[y][x] ^ q[y][x] for x in range(len(p[y]))] for y in range(len(p))]
    noise = lambda: [[secrets.randbits(1) for _ in range(QR_MODULES)] for _ in range(QR_MODULES)]

    # Decoy clues first (the planner needs the real texts and leaders), then the layers.
    real_texts = {p["tpl"].format(c=p["code"]) for p in plates}
    specs = decoy_texts(real_texts, [p["code"] for p in plates], rng)
    pool = {k: [t for kk, t in specs if kk == k] for k in "sb"}

    # Decoy groups: one shared layer X that pairs with the first layer of GROUP_SIZE real plates
    # and forms a valid-looking decoy QR each time.
    order = list(range(len(plates)))
    rng.shuffle(order)
    grouped = order[:DECOY_GROUPS * GROUP_SIZE]
    symbols = []
    decoy_pairs = 0
    extra_rows = []   # (kind, id, id) of decoy pairs that get a hotspot row too
    decoy_list = []   # (kind, text) of every built decoy, for the report
    for g in range(DECOY_GROUPS):
        x = noise()
        xid = new_id()
        symbols.append((xid, x))
        for idx in grouped[g * GROUP_SIZE:(g + 1) * GROUP_SIZE]:
            p = plates[idx]
            t = pool[p["kind"]].pop()
            decoy_list.append((p["kind"], t))
            p["a"] = xor(x, qr_matrix(t))
            p["xid"] = xid
            decoy_pairs += 1
    for p in plates:
        text = p["tpl"].format(c=p["code"])
        real = qr_matrix(text)
        a = p.get("a") or noise()
        b = xor(a, real)
        p["ida"], p["idb"] = new_id(), new_id()
        symbols += [(p["ida"], a), (p["idb"], b)]
    for kind in "sb":
        for t in pool[kind]:
            u = noise()
            v = xor(u, qr_matrix(t))
            uid, vid = new_id(), new_id()
            symbols += [(uid, u), (vid, v)]
            extra_rows.append((kind, uid, vid))
            decoy_list.append((kind, t))
            decoy_pairs += 1

    scene_rows = [[p["key"], *p["box"], p["ida"], p["idb"]] for p in plates if p["kind"] == "s"]
    light_rows = {p["key"]: [*p["box"], p["ida"], p["idb"]] for p in plates if p["kind"] == "b"}
    light_rows = [light_rows[n] for n, _ in LIGHTS]
    for p in plates:
        if p.get("xid"):
            extra_rows.append((p["kind"], p["xid"], p["ida"]))
    real_boxes = {k: [p["box"] for p in plates if p["kind"] == k] for k in "sb"}
    for kind, i1, i2 in extra_rows:
        w, h = rng.choice(real_boxes[kind])[2:]
        left = rng.choice([rng.uniform(130, 190), rng.uniform(-110, -50)])   # never inside a tap target
        top = rng.uniform(5, 80)
        box = [round(left, 1), round(top, 1), w, h]
        if kind == "s":
            scene_rows.append([rng.choice(SCENES)[0], *box, i1, i2])
        else:
            light_rows.append([*box, i1, i2])
    expect = {f"{p['kind']}:{p['key']}": p["tpl"].format(c=p["code"]) for p in plates}
    rng.shuffle(symbols)
    rng.shuffle(scene_rows)
    rng.shuffle(light_rows)
    light_rows_out = light_rows
    size = len(symbols[0][1])

    files = reward_files(args.reward_dir, args.demo)
    key = secrets.token_bytes(32)
    verifier = hmac.new(key, answer.encode(), "sha256").hexdigest()
    iv = secrets.token_bytes(12)
    blob = iv + AESGCM(key).encrypt(iv, bundle(files, claim), None)

    data = {
        "m": size, "v": "/404-art/plates.svg",
        "s": scene_rows, "b": light_rows_out,
        "k": ["/api/h"],
    }
    js = (HERE / "plates_template.js").read_text().replace("__DATA__", json.dumps(data, separators=(",", ":")))
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" style="display:none">'
           + "".join(f'<symbol id="{i}" viewBox="0 0 {size} {size}"><path fill="currentColor" d="{path_for(m)}"/></symbol>'
                     for i, m in symbols)
           + "</svg>\n")
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "plates.js").write_text(js)
    (args.out / "plates.svg").write_text(svg)
    (args.out / "plates.bin").write_bytes(blob)
    print(f"wrote {args.out}/plates.js, plates.svg, plates.bin ({len(blob) / 1e6:.1f} MB; {len(symbols)} layers, {decoy_pairs} decoy pairs)")
    lead = set()
    for _k, t in decoy_list:
        lead.add((t.split(": ", 1)[1] if t.startswith("Sector order: ") else t)[0].upper())
    lead |= set(scenes) | set(lights)
    print(f"decoys: {len(decoy_list)}; characters leading a clue (real + decoy): {len(lead)} of 36")
    if args.demo:
        for i, (k, t) in enumerate(decoy_list, 1):
            print(f"  decoy {i:2d} {'scene ' if k == 's' else 'banner'} {t}")
    print(f"server secrets (set on the Pages project, never in a repo):\n  AR_K={key.hex()}\n  AR_V={verifier}")

    if args.check:
        run_check(args.check.resolve(), args.out.resolve(), expect, answer, claim, key.hex(), verifier, len(plates) + decoy_pairs)


def single_layers_decoding(svg: Path) -> list[str]:
    """Ids of sprite symbols that decode as a QR by themselves (there should be none)."""
    import re
    import zxingcpp
    from PIL import Image, ImageDraw
    found = []
    for sid, size, d in re.findall(r'<symbol id="([^"]+)" viewBox="0 0 (\d+) \d+"><path fill="currentColor" d="([^"]*)"', svg.read_text()):
        n, k = int(size), 8
        im = Image.new("L", ((n + 8) * k, (n + 8) * k), 255)
        dr = ImageDraw.Draw(im)
        for x, y, w in re.findall(r"M(\d+) (\d+)h(\d+)", d):
            x, y, w = int(x) + 4, int(y) + 4, int(w)
            dr.rectangle([x * k, y * k, (x + w) * k - 1, (y + 1) * k - 1], fill=0)
        if zxingcpp.read_barcodes(im):
            found.append(sid)
    return found


def svg_layers(svg: Path) -> dict[str, list[list[int]]]:
    import re
    out = {}
    for sid, size, d in re.findall(r'<symbol id="([^"]+)" viewBox="0 0 (\d+) \d+"><path fill="currentColor" d="([^"]*)"', svg.read_text()):
        n = int(size)
        m = [[0] * n for _ in range(n)]
        for x, y, w in re.findall(r"M(\d+) (\d+)h(\d+)", d):
            for i in range(int(w)):
                m[int(y)][int(x) + i] = 1
        out[sid] = m
    return out


def decode_matrix(m: list[list[int]]) -> list[str]:
    import zxingcpp
    from PIL import Image, ImageDraw
    n, k = len(m), 6
    im = Image.new("L", ((n + 8) * k, (n + 8) * k), 255)
    dr = ImageDraw.Draw(im)
    for y, row in enumerate(m):
        for x, v in enumerate(row):
            if v:
                dr.rectangle([(x + 4) * k, (y + 4) * k, (x + 5) * k - 1, (y + 5) * k - 1], fill=0)
    return [r.text for r in zxingcpp.read_barcodes(im)]


def decodable_pairs(svg: Path) -> list[tuple[str, str, str]]:
    """Every pair of layers whose XOR is a readable QR: what someone who dumps the whole file finds."""
    layers = svg_layers(svg)
    ids = sorted(layers)
    found = []
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            m = [[layers[a][y][x] ^ layers[b][y][x] for x in range(len(layers[a][y]))] for y in range(len(layers[a]))]
            t = decode_matrix(m)
            if t:
                found.append((a, b, t[0]))
    return found


def run_check(site_repo: Path, out: Path, expect: dict, answer: str, claim: str, ar_k: str, ar_v: str, n_pairs: int) -> None:
    """Build a 404-only site with these files and drive it in a real browser: tap every target,
    decode what the screen shows, and open the reward with the answer and with a near miss."""
    import shutil
    import tempfile
    import zxingcpp
    from PIL import Image
    import io

    sys.path.insert(0, str(site_repo / "scripts"))
    import build_site  # noqa: E402
    labels = [lab for lab, *_ in build_site._SECTORS]
    if len(labels) != len(SCENES) or labels != sorted(labels, key=str.lower):
        sys.exit("check: the site's sector list is not alphabetical by label, or its length differs "
                 "from SCENES; the answer order would no longer match the /sectors/ page")
    tmp = Path(tempfile.mkdtemp(prefix="plates-check-"))
    src = tmp / "plates"
    src.mkdir()
    for n in ("plates.js", "plates.svg"):
        shutil.copy2(out / n, src / n)
    build_site._NOT_FOUND_EXTRAS_SRC = src
    site = tmp / "site"
    site.mkdir()
    page = build_site._build_404_page()
    (site / "404.html").write_text(page)
    (site / "404.js").write_text(build_site._NOT_FOUND_JS)
    build_site._copy_404_art(site)
    css_src = site_repo / "docs" / "site-assets" / "fonts"
    if css_src.is_dir():
        shutil.copytree(css_src, site / "fonts", dirs_exist_ok=True)
    csp = build_site._CSP_BASE.format(hashes="".join(" " + h for h in sorted(build_site._inline_script_hashes(page))))

    job = {"pickOrder": [k for k, _, _ in build_site._NOT_FOUND_SCENES], "site": str(site), "csp": csp, "scenes": [s[0] for s in SCENES],
           "sceneBoxes": {k: b for k, _, b in SCENES}, "lights": [[n, b] for n, b in LIGHTS],
           "ar_k": ar_k, "ar_v": ar_v, "bin": str(out / "plates.bin"), "answer": answer, "miss": answer[:-1] + ("A" if answer[-1] != "A" else "C")}
    res = subprocess.run(["node", str(HERE / "check_plates.mjs")], input=json.dumps(job),
                         capture_output=True, text=True, timeout=900)
    if res.returncode:
        sys.exit("browser check failed:\n" + res.stderr[-3000:])
    result = json.loads(res.stdout)
    bad = 0
    for name, shot in result["shots"].items():
        if shot is None:
            print(f"  FAIL {name}: no modal opened")
            bad += 1
            continue
        img = Image.open(io.BytesIO(base64.b64decode(shot)))
        found = [r.text for r in zxingcpp.read_barcodes(img)]
        ok = expect[name] in found
        bad += not ok
        print(f"  {'ok  ' if ok else 'FAIL'} {name}: {found or 'nothing decoded'}")
    for e in result["errors"]:
        print(f"  FAIL console: {e}")
        bad += 1
    lone = single_layers_decoding(out / "plates.svg")
    bad += bool(lone)
    print(f"  {'ok  ' if not lone else 'FAIL'} no layer scans on its own" + (f": {lone}" if lone else ""))
    import re
    pairs = decodable_pairs(out / "plates.svg")
    shapes = [re.compile("^" + re.escape(t).replace(re.escape("{c}"), f"[{ALPHABET}]") + "$") for t in (SCENE_TEXT, LIGHT_TEXT)]
    clean = [p for p in pairs if any(r.match(p[2]) for r in shapes)]
    ok = len(pairs) >= n_pairs and len(clean) >= 22 + 5
    bad += not ok
    print(f"  {'ok  ' if ok else 'FAIL'} source dump: {len(pairs)} layer pairs decode, {len(clean)} of them read as clean clues "
          f"(22 real, {n_pairs - 22} built decoys: some exact-template, the rest poison; others are accidental)")
    import json as _json
    js = (out / "plates.js").read_text()
    svg_text = (out / "plates.svg").read_text()
    table = _json.loads(re.search(r"var D=(\{.*?\});\n", js, re.S).group(1))
    rows = [(r[1:5], r[5:7]) for r in table["s"]] + [(r[0:4], r[4:6]) for r in table["b"]]
    reachable = [r for r in rows if r[0][0] < 100 and r[0][0] + r[0][2] > 0 and r[0][1] < 100 and r[0][1] + r[0][3] > 0]
    ok = len(reachable) == 22 and len(rows) > 22
    bad += not ok
    print(f"  {'ok  ' if ok else 'FAIL'} hotspots: {len(rows)} table rows, {len(reachable)} reachable by a tap (22 real); decoy boxes sit outside every tap target")
    leaks = [w for w in (ALPHABET, "salt", "pbkdf2", "iterations") if w in js]
    leaks += [w for w in ("chemical", "water", "nuclear", "dams", "-n\"") if w in js or w in svg_text]
    leaks += re.findall(r'id="c(?:12|2|4|6|8|10)(?:-n)?"', svg_text)
    leaks += re.findall(r"(?i)puzzle|solve|spoil|decoy|easter|\bARG\b", js + svg_text)
    leaks += ["a comment line"] if re.search(r"(?m)^\s*(//|/\*)", js) else []
    ok = not leaks and "plates.bin" not in js
    bad += not ok
    print(f"  {'ok  ' if ok else 'FAIL'} client bundle: no hash, salt, length, alphabet, sector names, labelled ids, comments or puzzle wording" + (f" ({leaks})" if leaks else ""))
    r = result["reward"]
    ok = claim in r["text"] and r["images"] > 0 and r["links"] == 3
    bad += not ok
    print(f"  {'ok  ' if ok else 'FAIL'} reward page: claim shown={claim in r['text']}, preview={r['images']}, downloads={r['links']}")
    ok = not result["miss"]
    bad += not ok
    print(f"  {'ok  ' if ok else 'FAIL'} near-miss path shows the ordinary 404")
    for shot in ("reward_png", "scene_png", "banner_png"):
        if result.get(shot):
            (out / f"check-{shot[:-4]}.png").write_bytes(base64.b64decode(result[shot]))
    shutil.rmtree(tmp, ignore_errors=True)
    print(f"check: {'PASSED' if not bad else f'{bad} FAILED'} (screenshots in {out}; do not commit them)")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
