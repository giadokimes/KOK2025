#!/usr/bin/env python3
# ============================================================
# build_municipalities.py (v7) — Γεωχωρικό αρχείο ΟΤΑ για τοπικό
# (offline) εντοπισμό δήμου από GPS.
#
# Συμβόλαιο ακρίβειας: απλοποίηση ΕΩΣ 100 m, ΠΟΤΕ πάνω.
# Μείωση μεγέθους χωρίς απώλεια ακρίβειας:
#   - κωδικοποίηση delta σε ακεραίους (βήμα 1e-4 μοιρών ~11 m)
#   - απόρριψη νησίδων με κλιμακωτό κατώφλι εμβαδού
#   - ο μεγαλύτερος δακτύλιος κάθε δήμου διατηρείται πάντα
# Αν το αρχείο ξεπερνά τον προϋπολογισμό: ΣΦΑΛΜΑ, όχι υποβάθμιση.
#
# Overrides: το municipalities-overrides.json δέχεται ΖΕΥΓΗ
# ΚΩΔΙΚΩΝ ("9518": "4604") ή ονομάτων — τα κωδικά έχουν προτεραιότητα
# και είναι αμετάβλητα σε ιδιομορφίες κωδικοποίησης ονομάτων.
#
# Συμβατότητα: η παλιά παράμετρος --tolerance (μοίρες) γίνεται δεκτή
# αλλά αγνοείται με ειδοποίηση· ισχύει το συμβόλαιο 100 m ή ό,τι
# οριστεί μέσω --tolerance-m (με κλείδωμα στο [10, 100]).
#
# Μόνο standard library.
# ============================================================

import argparse
import difflib
import json
import math
import os
import re
import sys
import unicodedata
import urllib.request
from datetime import date

STOP_PREFIX = ("ΔΗΜΟΣ", "ΚΟΙΝΟΤΗΤΑ")
GENITIVE_ENDINGS = ("ΕΩΝ", "ΩΝ", "ΗΣ", "ΑΣ", "ΟΣ", "ΟΥ", "Η", "Α")

NAME_KEYS = ("n", "name", "NAME", "Name", "lektiko", "LEKTIKO", "dimos",
             "DIMOS", "dimos_name", "DIMOS_NAME", "dmos_name", "label",
             "LABEL", "onoma", "ONOMA", "municipality", "MUNICIPALITY")
CODE_KEYS = ("c", "code", "CODE", "Code", "kalcode", "KALCODE", "ota_code",
             "OTA_CODE", "id_code", "mkod", "kod", "KOD")
GEOM_KEYS = ("p", "polygons", "rings", "coords", "geometry", "geom")

QUANT = 10000            # 1e-4 μοιρών ~ 11 m
TOL_CAP_M = 100.0        # σκληρό ανώτατο όριο απλοποίησης
TOL_MIN_M = 10.0         # κάτω όριο (κάτω από αυτό δεν έχει νόημα)
ISLET_STEPS = (0.05, 0.2, 0.5, 1.0, 2.0)   # km²

GRS80_A = 6378137.0
GRS80_F = 1.0 / 298.257222101
WGS84_A = 6378137.0
WGS84_F = 1.0 / 298.257223563
TM_LON0 = 24.0
TM_K0 = 0.9996
TM_FE = 500000.0
TM_FN = 0.0
DX, DY, DZ = -199.77, 74.79, 246.62

LON_MIN, LON_MAX = 19.0, 30.0
LAT_MIN, LAT_MAX = 34.0, 42.5

TEST_POINTS = [
    (22.94440, 40.58230, "ΚΑΛΑΜΑΡΙ"),
    (22.94000, 40.64000, "ΘΕΣΣΑΛΟΝΙΚ"),
    (23.72750, 37.98380, "ΑΘΗΝ"),
    (25.14420, 35.33870, "ΗΡΑΚΛΕΙ"),
    (21.73400, 38.24600, "ΠΑΤΡ"),
    (22.42000, 39.63900, "ΛΑΡΙΣ"),
]


# ------------------------------------------------------------
# ΜΕΤΑΤΡΟΠΗ ΕΓΣΑ'87 -> WGS84 (επιστρέφει (lon, lat))
# ------------------------------------------------------------
def _inv_tm(easting, northing):
    e2 = GRS80_F * (2.0 - GRS80_F)
    ep2 = e2 / (1.0 - e2)
    m = (northing - TM_FN) / TM_K0
    mu = m / (GRS80_A * (1.0 - e2 / 4.0 - 3.0 * e2 * e2 / 64.0 - 5.0 * e2 ** 3 / 256.0))
    e1 = (1.0 - math.sqrt(1.0 - e2)) / (1.0 + math.sqrt(1.0 - e2))
    phi1 = (mu + (3.0 * e1 / 2.0 - 27.0 * e1 ** 3 / 32.0) * math.sin(2.0 * mu)
            + (21.0 * e1 * e1 / 16.0 - 55.0 * e1 ** 4 / 32.0) * math.sin(4.0 * mu)
            + (151.0 * e1 ** 3 / 96.0) * math.sin(6.0 * mu)
            + (1097.0 * e1 ** 4 / 512.0) * math.sin(8.0 * mu))
    sp, cp = math.sin(phi1), math.cos(phi1)
    tp = math.tan(phi1)
    c1 = ep2 * cp * cp
    t1 = tp * tp
    n1 = GRS80_A / math.sqrt(1.0 - e2 * sp * sp)
    r1 = GRS80_A * (1.0 - e2) / ((1.0 - e2 * sp * sp) ** 1.5)
    d = (easting - TM_FE) / (n1 * TM_K0)
    lat = phi1 - (n1 * tp / r1) * (
        d * d / 2.0
        - (5.0 + 3.0 * t1 + 10.0 * c1 - 4.0 * c1 * c1 - 9.0 * ep2) * d ** 4 / 24.0
        + (61.0 + 90.0 * t1 + 298.0 * c1 + 45.0 * t1 * t1 - 252.0 * e2 - 3.0 * c1 * c1) * d ** 6 / 720.0)
    lon = TM_LON0 + math.degrees(
        (d - (1.0 + 2.0 * t1 + c1) * d ** 3 / 6.0
         + (5.0 - 2.0 * c1 + 28.0 * t1 - 3.0 * c1 * c1 + 8.0 * ep2 + 24.0 * t1 * t1) * d ** 5 / 120.0) / cp)
    return math.degrees(lat), lon


def _geo_to_ecef(lat, lon, a, f):
    e2 = f * (2.0 - f)
    sl, cl = math.sin(lat), math.cos(lat)
    so, co = math.sin(lon), math.cos(lon)
    n = a / math.sqrt(1.0 - e2 * sl * sl)
    return n * cl * co, n * cl * so, n * (1.0 - e2) * sl


def _ecef_to_geo(x, y, z, a, f):
    e2 = f * (2.0 - f)
    p = math.hypot(x, y)
    lon = math.atan2(y, x)
    lat = math.atan2(z, p * (1.0 - e2))
    for _ in range(4):
        n = a / math.sqrt(1.0 - e2 * math.sin(lat) ** 2)
        lat = math.atan2(z + e2 * n * math.sin(lat), p)
    return math.degrees(lat), math.degrees(lon)


def egsa_to_wgs(easting, northing):
    lat_g, lon_g = _inv_tm(easting, northing)
    x, y, z = _geo_to_ecef(math.radians(lat_g), math.radians(lon_g), GRS80_A, GRS80_F)
    lat_w, lon_w = _ecef_to_geo(x + DX, y + DY, z + DZ, WGS84_A, WGS84_F)
    if not (LON_MIN <= lon_w <= LON_MAX and LAT_MIN <= lat_w <= LAT_MAX):
        raise SystemExit(
            "ΣΦΑΛΜΑ: Η μετατροπή ΕΓΣΑ'87->WGS84 έδωσε σημείο εκτός Ελλάδας "
            f"({lon_w:.4f}, {lat_w:.4f}) από ({easting:.1f}, {northing:.1f}).")
    return lon_w, lat_w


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


def ring_area_km2(ring, projected):
    a = ring_area(ring)
    if projected:
        return a / 1_000_000.0
    lat = sum(p[1] for p in ring) / max(len(ring), 1)
    m2_per_deg2 = 111_320.0 * 110_574.0 * max(math.cos(math.radians(lat)), 0.2)
    return a * m2_per_deg2 / 1_000_000.0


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


# ------------------------------------------------------------
# ΚΩΔΙΚΟΠΟΙΗΣΗ delta (απώλεια-μηδέν ως προς το συμβόλαιο 100 m)
# ------------------------------------------------------------
def encode_ring(ring):
    q = []
    for x, y in ring:
        ix, iy = int(round(x * QUANT)), int(round(y * QUANT))
        if not q or (ix, iy) != (q[-1][0], q[-1][1]):
            q.append((ix, iy))
    if len(q) < 3:
        return None
    if q[0] == q[-1]:
        q.pop()
    if len(q) < 3:
        return None
    flat = [q[0][0], q[0][1]]
    for i in range(1, len(q)):
        flat.append(q[i][0] - q[i - 1][0])
        flat.append(q[i][1] - q[i - 1][1])
    return flat, q


def decode_ring(flat):
    pts = [[flat[0] / QUANT, flat[1] / QUANT]]
    x, y = flat[0], flat[1]
    for i in range(2, len(flat), 2):
        x += flat[i]
        y += flat[i + 1]
        pts.append([x / QUANT, y / QUANT])
    return pts


def bbox_of_decoded(rings):
    xs = [p[0] for r in rings for p in r]
    ys = [p[1] for r in rings for p in r]
    return [round(min(xs), 4), round(min(ys), 4), round(max(xs), 4), round(max(ys), 4)]


# ------------------------------------------------------------
# ΦΟΡΤΩΣΗ ΠΗΓΩΝ
# ------------------------------------------------------------
def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "kok-municipalities-build/7.0"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read().decode("utf-8")


def record_from_dict(d):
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
    if name is None and coords is None:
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

    items, projected_count = [], 0
    for c in candidates:
        rec = record_from_dict(c)
        if not rec:
            continue
        rings = clean_rings(rec["rings"])
        if not rings:
            continue
        rec["projected"] = rings_are_projected(rings)
        if rec["projected"]:
            projected_count += 1
        rec["rings"] = rings
        items.append(rec)

    if not items and candidates:
        first = candidates[0]
        keys = list(first.keys()) if isinstance(first, dict) else type(first).__name__
        props = first.get("properties") if isinstance(first, dict) else None
        raise SystemExit(
            "ΣΦΑΛΜΑ: Βρέθηκαν %d εγγραφές αλλά καμία δεν είχε αναγνωρίσιμο όνομα+γεωμετρία. "
            "Κλειδιά πρώτης εγγραφής: %s | Κλειδιά properties: %s"
            % (len(candidates), keys, list(props.keys()) if isinstance(props, dict) else props))
    return items, projected_count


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


def load_overrides(path):
    """Επιστρέφει το ωμό λεξικό. Δέχεται ζεύγη κωδικών ή ονομάτων."""
    if not path or not os.path.exists(path):
        return {}
    doc = json.load(open(path, encoding="utf-8"))
    return {str(k): str(v) for k, v in doc.items()}


# ------------------------------------------------------------
# ΑΝΤΙΣΤΟΙΧΙΣΗ
# ------------------------------------------------------------
def match_lists(ota_rows, poly_items, overrides):
    by_code, by_exact, by_stem = {}, {}, {}
    for i, p in enumerate(poly_items):
        if p["code"]:
            by_code.setdefault(p["code"].strip(), i)
        by_exact.setdefault(norm_name(p["name"]), i)
        by_stem.setdefault(stem_name(p["name"]), i)

    stems = list(by_stem.keys())
    result, unmatched, used = [], [], set()
    ov_applied = 0

    def override_index(row):
        v = overrides.get(row["code"].strip())
        src = "κωδικός λίστας"
        if v is None:
            v = overrides.get(norm_name(row["name"]))
            src = "όνομα λίστας"
        if v is None:
            return None, None
        vs = v.strip()
        if vs in by_code:
            return by_code[vs], f"override ({src} -> κωδικός πηγής {vs})"
        if norm_name(vs) in by_exact:
            return by_exact[norm_name(vs)], f"override ({src} -> όνομα πηγής)"
        st = stem_name(vs)
        if st in by_stem:
            return by_stem[st], f"override ({src} -> κορμός πηγής)"
        return None, None

    for row in ota_rows:
        idx, how = override_index(row)
        if idx is not None:
            ov_applied += 1
        if idx is None:
            want_norm = norm_name(row["name"])
            want_stem = stem_name(want_norm)
            idx = by_exact.get(want_norm)
            how = "ακριβές"
            if idx is None:
                idx = by_stem.get(want_stem)
                how = "κορμός"
            if idx is None:
                best, best_r = None, 0.0
                for s in stems:
                    if abs(len(s) - len(want_stem)) > 3:
                        continue
                    r = difflib.SequenceMatcher(None, want_stem, s).ratio()
                    if r > best_r:
                        best_r, best = r, s
                if best is not None and best_r >= 0.82:
                    idx = by_stem[best]
                    how = f"προσεγγιστικό ({best_r:.2f})"
        if idx is None or idx in used:
            unmatched.append(row)
            continue
        used.add(idx)
        result.append({"row": row, "poly": poly_items[idx], "how": how})
    leftovers = [p for i, p in enumerate(poly_items) if i not in used]
    return result, unmatched, leftovers, ov_applied


# ------------------------------------------------------------
# ΚΥΡΙΩΣ
# ------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default="kallikratikoi_dimoi.json")
    ap.add_argument("--fallback-url", default="")
    ap.add_argument("--ota", default="ota-data.json")
    ap.add_argument("--overrides", default="municipalities-overrides.json")
    ap.add_argument("--out", default="municipalities-geo.json")
    ap.add_argument("--report", default="municipalities-report.md")
    ap.add_argument("--max-bytes", type=int, default=4_000_000)
    ap.add_argument("--tolerance-m", type=float, default=TOL_CAP_M,
                    help="Ανοχή απλοποίησης σε μέτρα (10-100). Προεπιλογή 100.")
    # Παρωχημένη παράμετρος του workflow: γίνεται δεκτή, αγνοείται.
    ap.add_argument("--tolerance", type=float, default=None, help=argparse.SUPPRESS)
    args = ap.parse_args()

    tol_m = min(max(args.tolerance_m, TOL_MIN_M), TOL_CAP_M)
    if args.tolerance is not None:
        print(f"ΠΡΟΕΙΔΟΠΟΙΗΣΗ: Η παράμετρος --tolerance (μοίρες) είναι παρωχημένη και αγνοείται. "
              f"Ισχύει συμβόλαιο ακρίβειας: {tol_m:.0f} m.")

    src = args.source
    if not (src.startswith("http") or os.path.exists(src)) and args.fallback_url:
        src = args.fallback_url
    print(f"Πηγή πολυγώνων: {src}")
    polys, projected_count = load_polygons(src)
    ota = load_ota_list(args.ota)
    overrides = load_overrides(args.overrides)
    crs = "ΕΓΣΑ'87 (EPSG:2100) -> WGS84" if projected_count else "WGS84"
    print(f"Πολύγωνα: {len(polys)} · Δήμοι λίστας: {len(ota)} · Προβολή: {crs} · "
          f"Ανοχή: {tol_m:.0f} m (σταθερή, όριο {TOL_CAP_M:.0f} m)")
    if overrides:
        print(f"Overrides: {len(overrides)} καταχωρίσεις")

    matched, unmatched, leftovers, ov_applied = match_lists(ota, polys, overrides)
    if ov_applied:
        print(f"Overrides που εφαρμόστηκαν: {ov_applied}")

    prepared = []
    pts_before = 0
    for m in matched:
        rings_in = m["poly"]["rings"]
        projected = m["poly"]["projected"]
        tol = tol_m if projected else tol_m / 111_320.0
        pts_before += sum(len(r) for r in rings_in)
        simp = [simplify_ring(r, tol) for r in rings_in]
        if projected:
            simp = [[egsa_to_wgs(px, py) for (px, py) in r] for r in simp]
        areas = [ring_area_km2(r, False) for r in simp]
        order = sorted(range(len(simp)), key=lambda i: areas[i], reverse=True)
        prepared.append({
            "row": m["row"],
            "how": m["how"],
            "rings": simp,
            "areas": areas,
            "largest": order[0] if order else None,
        })

    blob, used_islet, enc_points = None, None, 0
    for islet in ISLET_STEPS:
        muni_out, enc_points = [], 0
        for pr in prepared:
            keep_rings = []
            for i, r in enumerate(pr["rings"]):
                if i != pr["largest"] and pr["areas"][i] < islet:
                    continue
                enc = encode_ring(r)
                if not enc:
                    continue
                keep_rings.append(enc[0])
                enc_points += len(enc[1])
            if not keep_rings:
                continue
            rings_dec = [decode_ring(flat) for flat in keep_rings]
            muni_out.append({
                "c": pr["row"]["code"],
                "n": pr["row"]["name"],
                "b": bbox_of_decoded(rings_dec),
                "p": keep_rings,
            })
        muni_out.sort(key=lambda x: x["c"])
        payload = {
            "v": 2,
            "enc": "delta1e4",
            "crs": "WGS84",
            "tol_m": tol_m,
            "islet_km2": islet,
            "gen": date.today().isoformat(),
            "src": os.path.basename(src) if not src.startswith("http") else src,
            "m": muni_out,
        }
        blob = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
        used_islet = islet
        size = len(blob.encode("utf-8"))
        print(f"Κατώφλι νησίδων {islet} km² -> {size:,} bytes · σημεία {enc_points:,}")
        if size <= args.max_bytes:
            break

    with open(args.out, "w", encoding="utf-8") as f:
        f.write(blob)
    size = len(blob.encode("utf-8"))

    tests, ok_tests = [], True
    for lon, lat, want in TEST_POINTS:
        hit = None
        for mu in json.loads(blob)["m"]:
            b = mu["b"]
            if not (b[0] <= lon <= b[2] and b[1] <= lat <= b[3]):
                continue
            rings_dec = [decode_ring(flat) for flat in mu["p"]]
            if point_in_rings(lon, lat, rings_dec):
                hit = mu
                break
        good = hit is not None and stem_name(hit["n"]).startswith(want[:6])
        ok_tests = ok_tests and good
        tests.append((lon, lat, want, hit["n"] if hit else "—", "OK" if good else "ΑΠΟΤΥΧΙΑ"))

    size_ok = size <= args.max_bytes
    errors = []
    if unmatched:
        errors.append(f"{len(unmatched)} δήμοι της λίστας χωρίς πολύγωνο")
    if not ok_tests:
        errors.append("αποτυχία δοκιμών point-in-polygon")
    if not size_ok:
        errors.append(
            f"μέγεθος {size:,} bytes > όριο {args.max_bytes:,} ΜΕ ανοχή ήδη στο συμβόλαιο των "
            f"{tol_m:.0f} m. Δεν υποβαθμίζουμε όρια: αυξήστε --max-bytes ή το όριο νησίδων.")

    lines = ["# Αναφορά αντιστοίχισης δήμων", ""]
    lines.append(f"- Πηγή: `{src}` · Προβολή: {crs}")
    lines.append(f"- Ανοχή απλοποίησης: **{tol_m:.0f} m (συμβόλαιο, όριο {TOL_CAP_M:.0f} m)**")
    lines.append(f"- Κατώφλι νησίδων που εφαρμόστηκε: **{used_islet} km²** (ο μεγαλύτερος δακτύλιος κάθε δήμου διατηρείται πάντα)")
    lines.append(f"- Κωδικοποίηση: delta ακεραίων, βήμα 1e-4 μοιρών (~11 m)")
    lines.append(f"- Δήμοι λίστας: **{len(ota)}** · Πολύγωνα πηγής: **{len(polys)}** · Αντιστοιχίστηκαν: **{len(matched)}**")
    lines.append(f"- Overrides που εφαρμόστηκαν: **{ov_applied}**")
    lines.append(f"- Χωρίς πολύγωνο: **{len(unmatched)}** · Πολύγωνα χωρίς χρήση: **{len(leftovers)}**")
    lines.append(f"- Σημεία πηγής: {pts_before:,} · σημεία εξόδου: {enc_points:,}")
    lines.append(f"- Μέγεθος εξόδου: **{size:,} bytes** (όριο {args.max_bytes:,})")
    lines.append("")
    lines.append("## Δοκιμές εντοπισμού")
    lines.append("")
    lines.append("| lon | lat | Αναμενόταν | Βρέθηκε | Αποτέλεσμα |")
    lines.append("|---|---|---|---|---|")
    for lon, lat, want, got, res in tests:
        lines.append(f"| {lon} | {lat} | {want}… | {got} | {res} |")
    lines.append("")
    if unmatched:
        lines.append("## Δήμοι χωρίς πολύγωνο — προσθήκη στο municipalities-overrides.json")
        lines.append("")
        lines.append('Μορφή: `"ΚΩΔΙΚΟΣ_ΛΙΣΤΑΣ": "ΚΩΔΙΚΟΣ_ΠΗΓΗΣ"` (προτιμάται) ή `"ΟΝΟΜΑ_ΛΙΣΤΑΣ": "ΟΝΟΜΑ_ΠΗΓΗΣ"`.')
        lines.append("")
        for r in unmatched:
            lines.append(f"- {r['code']} · {r['name']}")
        lines.append("")
    if leftovers:
        lines.append("## Πολύγωνα χωρίς χρήση (αναμενόμενο: Άγιον Όρος)")
        lines.append("")
        for p in leftovers[:60]:
            lines.append(f"- {p['name']}" + (f" ({p['code']})" if p.get("code") else ""))
        if len(leftovers) > 60:
            lines.append(f"- …και {len(leftovers) - 60} ακόμη")
        lines.append("")
    lines.append("## Τρόπος αντιστοίχισης ανά δήμο")
    lines.append("")
    lines.append("| Κωδ. | Δήμος | Τρόπος |")
    lines.append("|---|---|---|")
    for pr in prepared:
        lines.append(f"| {pr['row']['code']} | {pr['row']['name']} | {pr['how']} |")
    lines.append("")
    if errors:
        lines.append("## ΣΦΑΛΜΑΤΑ")
        lines.append("")
        for e in errors:
            lines.append(f"- {e}")
    with open(args.report, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    print(f"matched={len(matched)} unmatched={len(unmatched)} leftovers={len(leftovers)} "
          f"points={pts_before}->{enc_points} bytes={size} islet={used_islet} tol={tol_m:.0f}m")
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
