#!/usr/bin/env python3
# ============================================================
# build_municipalities.py (v2) — Παραγωγή βελτιστοποιημένου
# γεωχωρικού αρχείου ΟΤΑ για τοπικό (offline) εντοπισμό δήμου.
#
# v2: loader αγνωστικός ως προς ονόματα πεδίων και βάθος
#     παρενθέσεων· διαγνωστικά στο log· φρουρός προβολικών
#     συντεταγμένων· σαφής αποτυχία αντί σιωπηλό άδειο.
#
# Μόνο standard library.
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

NAME_KEYS = ("n", "name", "NAME", "Name", "dimos", "DIMOS", "dimos_name",
             "DIMOS_NAME", "dmos_name", "label", "LABEL", "onoma", "ONOMA",
             "municipality", "MUNICIPALITY")
CODE_KEYS = ("c", "code", "CODE", "Code", "ota_code", "OTA_CODE", "id_code",
             "mkod", "kod", "KOD")
GEOM_KEYS = ("p", "polygons", "rings", "coords", "geometry", "geom")

TEST_POINTS = [
    (22.94440, 40.58230, "ΚΑΛΑΜΑΡΙ"),
    (22.94000, 40.64000, "ΘΕΣΣΑΛΟΝΙΚ"),
    (23.72750, 37.98380, "ΑΘΗΝ"),
    (25.14420, 35.33870, "ΗΡΑΚΛΕΙ"),
    (21.73400, 38.24600, "ΠΑΤΡ"),
    (22.42000, 39.63900, "ΛΑΡΙΣ"),
]


# ------------------------------------------------------------
# ΟΝΟΜΑΤΑ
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


def pick(d, keys):
    for k in keys:
        if isinstance(d, dict) and d.get(k) not in (None, ""):
            return d[k]
    return None


# ------------------------------------------------------------
# ΓΕΩΜΕΤΡΙΑ
# ------------------------------------------------------------
def depth_of(x):
    d = 0
    while isinstance(x, list):
        d += 1
        if not x:
            return d
        x = x[0]
    return d


def normalize_rings(coords):
    """Δέχεται ring / polygon / multipolygon και επιστρέφει λίστα δακτυλίων."""
    if not isinstance(coords, list) or not coords:
        return []
    d = depth_of(coords)
    if d == 2:
        return [coords]
    if d == 3:
        return list(coords)
    if d == 4:
        return [ring for poly in coords for ring in poly]
    if d == 5:
        return [ring for m in coords for poly in m for ring in poly]
    return []


def rings_are_projected(rings):
    for r in rings:
        for pt in r[:8]:
            try:
                x, y = float(pt[0]), float(pt[1])
            except (TypeError, ValueError, IndexError):
                continue
            if abs(x) > 180.0 or abs(y) > 90.0:
                return True
    return False


def clean_rings(rings):
    out = []
    for r in rings:
        rr = []
        for pt in r:
            try:
                rr.append((float(pt[0]), float(pt[1])))
            except (TypeError, ValueError, IndexError):
                continue
        if len(rr) >= 4:
            out.append(rr)
    return out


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
# ΦΟΡΤΩΣΗ ΠΗΓΩΝ — αγνωστική
# ------------------------------------------------------------
def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "kok-municipalities-build/2.0"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read().decode("utf-8")


def record_from_dict(d):
    """Προσπαθεί να βγάλει (name, code, rings) από ένα dict οποιασδήποτε μορφής."""
    if not isinstance(d, dict):
        return None
    name = pick(d, NAME_KEYS)
    code = pick(d, CODE_KEYS)
    props = d.get("properties")
    if name is None and isinstance(props, dict):
        name = pick(props, NAME_KEYS)
        code = code or pick(props, CODE_KEYS)
    coords = None
    for k in GEOM_KEYS:
        v = d.get(k)
        if isinstance(v, dict):
            v = v.get("coordinates")
        if isinstance(v, list) and v:
            coords = v
            break
    if props is None and name is None and coords is None:
        return None
    rings = normalize_rings(coords) if coords else []
    if name is None or not rings:
        return None
    return {"name": str(name), "code": str(code) if code is not None else "", "rings": rings}


def load_polygons(path_or_url):
    raw = fetch(path_or_url) if path_or_url.startswith("http") else open(path_or_url, encoding="utf-8").read()
    doc = json.loads(raw)

    candidates = []
    if isinstance(doc, list):
        candidates = doc
    elif isinstance(doc, dict):
        if isinstance(doc.get("features"), list):
            candidates = doc["features"]
        else:
            for v in doc.values():
                if isinstance(v, list) and v and isinstance(v[0], dict):
                    candidates = v
                    break

    items = []
    projected = False
    for c in candidates:
        rec = record_from_dict(c)
        if not rec:
            continue
        rings = clean_rings(rec["rings"])
        if not rings:
            continue
        if rings_are_projected(rings):
            projected = True
            continue
        rec["rings"] = [r for r in rings if ring_area(r) > 1e-9]
        if rec["rings"]:
            items.append(rec)

    if projected and not items:
        raise SystemExit(
            "ΣΦΑΛΜΑ: Οι συντεταγμένες της πηγής είναι ΠΡΟΒΟΛΙΚΕΣ (μέτρα, όχι γεωγραφικό πλάτος/μήκος). "
            "Χρειάζεται αρχείο σε WGS84 (EPSG:4326)."
        )
    if not items and candidates:
        first = candidates[0]
        keys = list(first.keys()) if isinstance(first, dict) else type(first).__name__
        props = first.get("properties") if isinstance(first, dict) else None
        raise SystemExit(
            "ΣΦΑΛΜΑ: Βρέθηκαν %d εγγραφές αλλά καμία δεν είχε αναγνωρίσιμο όνομα+γεωμετρία. "
            "Κλειδιά πρώτης εγγραφής: %s | Κλειδιά properties: %s"
            % (len(candidates), keys, list(props.keys()) if isinstance(props, dict) else props)
        )
    if projected:
        print(f"ΠΡΟΕΙΔΟΠΟΙΗΣΗ: {sum(1 for _ in []) or ''}παράλειψη προβολικών πολυγώνων")
    return items


def load_ota_list(path):
    doc = json.load(open(path, encoding="utf-8"))
    rows = doc if isinstance(doc, list) else (doc.get("municipalities") or doc.get("ota") or [])
    out = []
    for r in rows:
        if isinstance(r, dict):
            name = pick(r, ("name", "n", "NAME", "dimos", "DIMOS"))
            code = pick(r, ("code", "c", "CODE", "ota_code"))
            if name and code:
                out.append({"name": str(name), "code": str(code)})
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
    print(f"Πηγή πολυγώνων: {src}")
    polys = load_polygons(src)
    ota = load_ota_list(args.ota)
    print(f"Πολύγωνα που διαβάστηκαν: {len(polys)} · Δήμοι στη λίστα: {len(ota)}")
    if polys:
        p0 = polys[0]
        print(f"Δείγμα: name={p0['name']!r} code={p0['code']!r} rings={len(p0['rings'])} "
              f"first_pt={p0['rings'][0][0]}")

    matched, unmatched, leftovers = match_lists(ota, polys)

    pts_before = pts_after = 0
    muni_out = []
    for m in matched:
        rings_in = m["poly"]["rings"]
        pts_before += sum(len(r) for r in rings_in)
        rings_out = [simplify_ring(r, args.tolerance) for r in rings_in]
        rings_out = [r for r in rings_out if len(r) >= 4 and ring_area(r) > 1e-9] or rings_in
        rings_out = [[[round(p[0], 5), round(p[1], 5)] for p in r] for r in rings_out]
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

    tests, ok_tests = [], True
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

    lines = ["# Αναφορά αντιστοίχισης δήμων", ""]
    lines.append(f"- Πηγή πολυγώνων: `{src}`")
    lines.append(f"- Δήμοι στη λίστα ΟΤΑ: **{len(ota)}** · Πολύγωνα που διαβάστηκαν: **{len(polys)}**")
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
            lines.append(f"- {p['name']}" + (f" ({p['code']})" if p.get("code") else ""))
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
