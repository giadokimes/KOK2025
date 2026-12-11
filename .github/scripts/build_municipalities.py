#!/usr/bin/env python3
# ============================================================
# build_municipalities.py — Παραγωγή βελτιστοποιημένου γεωχωρικού
# αρχείου ΟΤΑ για τοπικό (offline) εντοπισμό δήμου από GPS.
#
# Κάνει:
#   1. Φόρτωση πολυγώνων (compact JSON ή GeoJSON, από repo ή URL)
#   2. Αντιστοίχιση με τη λίστα κωδικών ΟΤΑ (ota-data.json)
#   3. Απλοποίηση Douglas-Peucker + bounding boxes + στρογγυλοποίηση
#   4. Αυτοέλεγχο point-in-polygon με γνωστά σημεία
#   5. Αναφορά Markdown + exit code για το CI
#
# Μόνο standard library. Χωρίς shapely/pyproj.
# ============================================================

import argparse
import difflib
import json
import os
import re
import sys
import unicodedata
import urllib.request
from datetime import date

STOP_PREFIX = ("ΔΗΜΟΣ",)
GENITIVE_ENDINGS = ("ΕΩΝ", "ΩΝ", "ΗΣ", "ΑΣ", "ΟΣ", "ΟΥ", "Η", "Α")

TEST_POINTS = [
    # (lon, lat, αναμενόμενος κορμός ονόματος)
    (22.94440, 40.58230, "ΚΑΛΑΜΑΡΙ"),      # Καλαμαριά
    (22.94000, 40.64000, "ΘΕΣΣΑΛΟΝΙΚ"),    # Θεσσαλονίκη
    (23.72750, 37.98380, "ΑΘΗΝ"),          # Αθήνα
    (25.14420, 35.33870, "ΗΡΑΚΛΕΙ"),       # Ηράκλειο
    (21.73400, 38.24600, "ΠΑΤΡ"),          # Πάτρα
    (22.42000, 39.63900, "ΛΑΡΙΣ"),         # Λάρισα
]


# ------------------------------------------------------------
# ΒΟΗΘΗΤΙΚΑ ΟΝΟΜΑΤΩΝ
# ------------------------------------------------------------
def strip_accents(s):
    s = unicodedata.normalize("NFD", str(s or "").upper())
    return "".join(ch for ch in s if unicodedata.category(ch) != "Mn")


def norm_name(s):
    s = strip_accents(s)
    s = re.sub(r"[^A-ZΑ-Ω0-9\s-]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    for p in STOP_PREFIX:
        if s.startswith(p + " "):
            s = s[len(p) + 1:].strip()
    return s


def stem_name(s):
    parts = norm_name(s).replace("-", " ").split()
    out = []
    for tok in parts:
        t = tok
        for end in GENITIVE_ENDINGS:
            if len(t) > len(end) + 2 and t.endswith(end):
                t = t[: -len(end)]
                break
        out.append(t)
    return "".join(out)


# ------------------------------------------------------------
# ΓΕΩΜΕΤΡΙΑ
# ------------------------------------------------------------
def ring_area(ring):
    a = 0.0
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        a += x1 * y2 - x2 * y1
    return abs(a) / 2.0


def perp_dist2(p, a, b):
    ax, ay = a
    bx, by = b
    px, py = p
    dx, dy = bx - ax, by - ay
    l2 = dx * dx + dy * dy
    if l2 == 0.0:
        return (px - ax) ** 2 + (py - ay) ** 2
    t = ((px - ax) * dx + (py - ay) * dy) / l2
    t = 0.0 if t < 0.0 else (1.0 if t > 1.0 else t)
    qx, qy = ax + t * dx, ay + t * dy
    return (px - qx) ** 2 + (py - qy) ** 2


def simplify_ring(ring, tol):
    """Επαναληπτικός Douglas-Peucker για κλειστό δακτύλιο."""
    n = len(ring)
    if n <= 5:
        return [list(p) for p in ring]
    keep = [False] * n
    keep[0] = keep[n - 1] = True
    stack = [(0, n - 1)]
    t2 = tol * tol
    while stack:
        a, b = stack.pop()
        if b <= a + 1:
            continue
        best_d, best_i = -1.0, -1
        for i in range(a + 1, b):
            d = perp_dist2(ring[i], ring[a], ring[b])
            if d > best_d:
                best_d, best_i = d, i
        if best_d > t2 and best_i > 0:
            keep[best_i] = True
            stack.append((a, best_i))
            stack.append((best_i, b))
    out = [list(ring[i]) for i in range(n) if keep[i]]
    if len(out) < 4:
        out = [list(p) for p in ring[:4]]
    if out[0] != out[-1]:
        out.append(list(out[0]))
    return out


def point_in_rings(x, y, rings):
    inside = False
    for ring in rings:
        n = len(ring)
        j = n - 1
        for i in range(n):
            xi, yi = ring[i]
            xj, yj = ring[j]
            if (yi > y) != (yj > y):
                if x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                    inside = not inside
            j = i
    return inside


def bbox_of_rings(rings):
    xs = [p[0] for r in rings for p in r]
    ys = [p[1] for r in rings for p in r]
    return [round(min(xs), 5), round(min(ys), 5), round(max(xs), 5), round(max(ys), 5)]


# ------------------------------------------------------------
# ΦΟΡΤΩΣΗ ΠΗΓΩΝ
# ------------------------------------------------------------
def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "kok-municipalities-build/1.0"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read().decode("utf-8")


def load_polygons(path_or_url):
    raw = fetch(path_or_url) if path_or_url.startswith("http") else open(path_or_url, encoding="utf-8").read()
    doc = json.loads(raw)

    items = []
    if isinstance(doc, dict) and "features" in doc:
        for f in doc["features"]:
            props = f.get("properties") or {}
            geom = f.get("geometry") or {}
            name = None
            code = None
            for k in ("name", "NAME", "dimos", "DIMOS", "dmos_name", "LABEL", "label"):
                if props.get(k):
                    name = props[k]
                    break
            for k in ("code", "CODE", "ota_code", "OTA_CODE", "c", "id_code"):
                if props.get(k):
                    code = str(props[k])
                    break
            coords = geom.get("coordinates") or []
            gtype = geom.get("type")
            rings = []
            if gtype == "Polygon":
                rings = [r for r in coords]
            elif gtype == "MultiPolygon":
                rings = [r for poly in coords for r in poly]
            if name and rings:
                items.append({"name": str(name), "code": code, "rings": rings})
    elif isinstance(doc, dict) and "municipalities" in doc:
        for m in doc["municipalities"]:
            rings = [r for r in m.get("p", [])]
            if m.get("n") and rings:
                items.append({"name": m["n"], "code": str(m.get("c") or ""), "rings": rings})
    elif isinstance(doc, list):
        for m in doc:
            rings = [r for r in m.get("p", [])]
            if m.get("n") and rings:
                items.append({"name": m["n"], "code": str(m.get("c") or ""), "rings": rings})
    else:
        raise SystemExit("Αναγνωρίσιμη μορφή; αναμένεται GeoJSON FeatureCollection ή λίστα με c/n/p.")
    return items


def load_ota_list(path):
    doc = json.load(open(path, encoding="utf-8"))
    rows = doc if isinstance(doc, list) else doc.get("municipalities", [])
    out = []
    for r in rows:
        if isinstance(r, dict) and r.get("name") and r.get("code"):
            out.append({"name": str(r["name"]), "code": str(r["code"])})
    return out


# ------------------------------------------------------------
# ΑΝΤΙΣΤΟΙΧΙΣΗ
# ------------------------------------------------------------
def match_lists(ota_rows, poly_items):
    by_exact, by_stem = {}, {}
    for i, p in enumerate(poly_items):
        by_exact.setdefault(norm_name(p["name"]), i)
        by_stem.setdefault(stem_name(p["name"]), i)

    stems = list(by_stem.keys())
    result, unmatched, used = [], [], set()

    for row in ota_rows:
        idx = by_exact.get(norm_name(row["name"]))
        how = "ακριβές"
        if idx is None:
            idx = by_stem.get(stem_name(row["name"]))
            how = "κορμός"
        if idx is None:
            want = stem_name(row["name"])
            best, best_r = None, 0.0
            for s in stems:
                r = difflib.SequenceMatcher(None, want, s).ratio()
                if r > best_r:
                    best_r, best = r, s
            if best is not None and best_r >= 0.88:
                idx = by_stem[best]
                how = f"προσεγγιστικό ({best_r:.2f})"
        if idx is None or idx in used:
            unmatched.append(row)
            continue
        used.add(idx)
        result.append({"row": row, "poly": poly_items[idx], "how": how})
    leftovers = [p for i, p in enumerate(poly_items) if i not in used]
    return result, unmatched, leftovers


# ------------------------------------------------------------
# ΚΥΡΙΩΣ
# ------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default="kallikratikoi_dimoi.json")
    ap.add_argument("--fallback-url", default="")
    ap.add_argument("--ota", default="ota-data.json")
    ap.add_argument("--out", default="municipalities-geo.json")
    ap.add_argument("--report", default="municipalities-report.md")
    ap.add_argument("--tolerance", type=float, default=0.0004)
    ap.add_argument("--max-bytes", type=int, default=1_600_000)
    args = ap.parse_args()

    src = args.source
    if not (src.startswith("http") or os.path.exists(src)) and args.fallback_url:
        src = args.fallback_url
    polys = load_polygons(src)
    ota = load_ota_list(args.ota)

    matched, unmatched, leftovers = match_lists(ota, polys)

    pts_before = pts_after = 0
    muni_out = []
    for m in matched:
        rings_in = [[(float(p[0]), float(p[1])) for p in r] for r in m["poly"]["rings"]]
        rings_in = [r for r in rings_in if len(r) >= 4 and ring_area(r) > 1e-9]
        if not rings_in:
            continue
        pts_before += sum(len(r) for r in rings_in)
        rings_out = [simplify_ring(r, args.tolerance) for r in rings_in]
        rings_out = [r for r in rings_out if len(r) >= 4 and ring_area(r) > 1e-9] or rings_in
        rings_out = [[ [round(p[0], 5), round(p[1], 5)] for p in r ] for r in rings_out]
        pts_after += sum(len(r) for r in rings_out)
        muni_out.append({
            "c": m["row"]["code"],
            "n": m["row"]["name"],
            "b": bbox_of_rings(rings_out),
            "p": rings_out,
        })

    muni_out.sort(key=lambda x: x["c"])
    payload = {
        "v": 1,
        "tol": args.tolerance,
        "gen": date.today().isoformat(),
        "src": os.path.basename(src) if not src.startswith("http") else src,
        "m": muni_out,
    }
    blob = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
    with open(args.out, "w", encoding="utf-8") as f:
        f.write(blob)

    # ---- Αυτοέλεγχοι ----
    tests = []
    ok_tests = True
    for lon, lat, want in TEST_POINTS:
        hit = None
        for mu in muni_out:
            b = mu["b"]
            if not (b[0] <= lon <= b[2] and b[1] <= lat <= b[3]):
                continue
            if point_in_rings(lon, lat, mu["p"]):
                hit = mu
                break
        good = hit is not None and stem_name(hit["n"]).startswith(want[:6])
        ok_tests = ok_tests and good
        tests.append((lon, lat, want, hit["n"] if hit else "—", "OK" if good else "ΑΠΟΤΥΧΙΑ"))

    size = len(blob.encode("utf-8"))
    size_ok = size <= args.max_bytes
    errors = []
    if unmatched:
        errors.append(f"{len(unmatched)} δήμοι της λίστας χωρίς πολύγωνο")
    if not ok_tests:
        errors.append("αποτυχία δοκιμών point-in-polygon")
    if not size_ok:
        errors.append(f"μέγεθος {size:,} bytes > όριο {args.max_bytes:,}")

    # ---- Αναφορά ----
    lines = []
    lines.append("# Αναφορά αντιστοίχισης δήμων")
    lines.append("")
    lines.append(f"- Πηγή πολυγώνων: `{src}`")
    lines.append(f"- Δήμοι στη λίστα ΟΤΑ: **{len(ota)}** · Πολύγωνα στην πηγή: **{len(polys)}**")
    lines.append(f"- Αντιστοιχίστηκαν: **{len(matched)}** · Χωρίς πολύγωνο: **{len(unmatched)}** · Πολύγωνα χωρίς χρήση: **{len(leftovers)}**")
    lines.append(f"- Σημεία πριν: {pts_before:,} · μετά: {pts_after:,} · μείωση {100.0 * (1 - pts_after / max(pts_before, 1)):.1f}%")
    lines.append(f"- Μέγεθος εξόδου: **{size:,} bytes** (όριο {args.max_bytes:,})")
    lines.append(f"- Ανοχή απλοποίησης: {args.tolerance} μοίρες (~{args.tolerance * 111_320:.0f} m)")
    lines.append("")
    lines.append("## Δοκιμές εντοπισμού")
    lines.append("")
    lines.append("| lon | lat | Αναμενόταν | Βρέθηκε | Αποτέλεσμα |")
    lines.append("|---|---|---|---|---|")
    for lon, lat, want, got, res in tests:
        lines.append(f"| {lon} | {lat} | {want}… | {got} | {res} |")
    lines.append("")
    if unmatched:
        lines.append("## Δήμοι χωρίς πολύγωνο (ΧΕΙΡΟΚΙΝΗΤΗ ΕΠΙΛΥΣΗ)")
        lines.append("")
        for r in unmatched:
            lines.append(f"- {r['code']} · {r['name']}")
        lines.append("")
    if leftovers:
        lines.append("## Πολύγωνα χωρίς χρήση (έλεγχος)")
        lines.append("")
        for p in leftovers[:40]:
            lines.append(f"- {p['name']}" + (f" ({p['code']})" if p.get('code') else ""))
        if len(leftovers) > 40:
            lines.append(f"- …και {len(leftovers) - 40} ακόμη")
        lines.append("")
    lines.append("## Τρόπος αντιστοίχισης ανά δήμο")
    lines.append("")
    lines.append("| Κωδ. | Δήμος | Τρόπος |")
    lines.append("|---|---|---|")
    for m in matched:
        lines.append(f"| {m['row']['code']} | {m['row']['name']} | {m['how']} |")
    lines.append("")
    if errors:
        lines.append("## ΣΦΑΛΜΑΤΑ")
        lines.append("")
        for e in errors:
            lines.append(f"- {e}")
    with open(args.report, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    print(f"matched={len(matched)} unmatched={len(unmatched)} leftovers={len(leftovers)} "
          f"points={pts_before}->{pts_after} bytes={size}")
    for lon, lat, want, got, res in tests:
        print(f"  test {lon},{lat} -> {got} [{res}]")
    if errors:
        print("ERRORS:")
        for e in errors:
            print("  -", e)
        return 1
    print("OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())