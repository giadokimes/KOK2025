// ============================================================
// ota.js — Εντοπισμός Δήμου (ΟΤΑ) & Σημείου Ελέγχου (FINAL v3)
//
// ΔΙΟΡΘΩΣΗ v3: Ο δήμος προέρχεται ΠΑΝΤΑ από τα τοπικά πολύγωνα
// (municipalities-geo.json). Το reverse geocoding (worker/OpenCage
// ή Nominatim) χρησιμοποιείται ΜΟΝΟ για οδό/αριθμό/περιοχή.
// Το "city" του reverse (π.χ. "Θεσσαλονίκη" για Καλαμαριά)
// ΔΕΝ χρησιμοποιείται ποτέ για τον ΟΤΑ όταν υπάρχει πολύγωνο.
//
// Στρώματα:
//   1. Τοπικά πολύγωνα — offline, <10ms, όρια <=100m, δικλείδα ορίου
//   2. Worker (OpenCage) — μόνο για οδό/περιοχή
//   3. Nominatim direct — backup για οδό/περιοχή
//   4. Χειροκίνητη επιλογή — πάντα διαθέσιμη
// ============================================================

(function () {
    'use strict';

    const GEO_FILE = './municipalities-geo.json';
    const OTA_FILE = './ota-data.json';
    const LS_OTA = 'kok_selected_ota';
    const LS_ADDR = 'kok_last_address';
    const LS_WORKER = 'kok_geo_worker_url';
    const LS_LASTERR = 'kok_geo_last_error';
    const DEFAULT_WORKER = 'https://kok-geocode-proxy.sinoriakos.workers.dev';
    const BORDER_CONFIRM_M = 150;
    const BBOX_MARGIN_DEG = 0.02;
    const NOMINATIM = 'https://nominatim.openstreetmap.org/reverse';
    const MIN_GAP_MS = 1100;

    let otaList = [];
    let selectedOta = null;

    let geo = null;
    let geoPromise = null;
    let lastNetCall = 0;
    let busyLoc = false, busyAddr = false;

    // ------------------------------------------------------------
    // ΒΟΗΘΗΤΙΚΑ
    // ------------------------------------------------------------
    function nz(s) {
        return String(s == null ? '' : s).toUpperCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^A-ZΑ-Ω0-9\s-]/g, ' ')
            .replace(/\s+/g, ' ').trim();
    }
    function stem(s) {
        const ends = ['ΕΩΝ', 'ΩΝ', 'ΗΣ', 'ΑΣ', 'ΟΣ', 'ΟΥ', 'Η', 'Α'];
        return nz(s).replace(/-/g, ' ').split(' ').map(function (t) {
            for (let i = 0; i < ends.length; i++) {
                if (t.length > ends[i].length + 2 && t.endsWith(ends[i])) return t.slice(0, -ends[i].length);
            }
            return t;
        }).join('');
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function toast(m) { if (typeof window.showToast === 'function') window.showToast(m); }
    function setTxt(el, t) { if (el && el.__t !== t) { el.__t = t; el.textContent = t; } }
    function $(sel) { return document.querySelector(sel); }
    function $all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

    function logErr(msg) {
        try { localStorage.setItem(LS_LASTERR, new Date().toLocaleTimeString('el-GR') + ' — ' + msg); } catch (e) {}
    }
    window.kokGeoLastError = function () {
        try { return localStorage.getItem(LS_LASTERR) || 'Κανένα καταγεγραμμένο σφάλμα.'; } catch (e) { return ''; }
    };

    function workerUrl() {
        try {
            if (window.KOK_GEO_WORKER_URL) return String(window.KOK_GEO_WORKER_URL).replace(/\/+$/, '');
            const ls = localStorage.getItem(LS_WORKER);
            if (ls) return ls.replace(/\/+$/, '');
        } catch (e) {}
        return DEFAULT_WORKER;
    }
    window.kokSetGeoWorker = function (url) {
        try {
            if (!url) localStorage.removeItem(LS_WORKER);
            else localStorage.setItem(LS_WORKER, String(url).replace(/\/+$/, ''));
            toast(url ? 'Ο worker αποθηκεύτηκε.' : 'Επανήλθε ο προεπιλεγμένος worker.');
        } catch (e) { toast('Δεν ήταν δυνατή η αποθήκευση.'); }
    };

    // ------------------------------------------------------------
    // ΦΟΡΤΩΣΗ ΔΕΔΟΜΕΝΩΝ
    // ------------------------------------------------------------
    function loadOtaList() {
        if (otaList.length) return Promise.resolve(otaList);
        return fetch(OTA_FILE, { cache: 'no-cache' })
            .then(function (r) { return r.ok ? r.json() : []; })
            .then(function (d) { otaList = Array.isArray(d) ? d : []; return otaList; })
            .catch(function () { return []; });
    }

    function decodeRing(flat) {
        const pts = [[flat[0] / 10000, flat[1] / 10000]];
        let x = flat[0], y = flat[1];
        for (let i = 2; i < flat.length; i += 2) {
            x += flat[i]; y += flat[i + 1];
            pts.push([x / 10000, y / 10000]);
        }
        return pts;
    }

    function loadGeo() {
        if (geo) return Promise.resolve(geo);
        if (geoPromise) return geoPromise;
        geoPromise = fetch(GEO_FILE, { cache: 'default' })
            .then(function (r) {
                if (!r.ok) throw new Error('geo http ' + r.status);
                return r.json();
            })
            .then(function (doc) {
                const m = (doc && doc.m) || [];
                geo = m.map(function (d) {
                    return {
                        c: String(d.c),
                        n: String(d.n),
                        b: d.b,
                        rings: (d.p || []).map(decodeRing),
                        stem: stem(d.n)
                    };
                });
                return geo;
            })
            .catch(function (e) {
                geoPromise = null;
                throw e;
            });
        return geoPromise;
    }

    // ------------------------------------------------------------
    // ΓΕΩΜΕΤΡΙΑ
    // ------------------------------------------------------------
    function pointInRing(lon, lat, ring) {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const xi = ring[i][0], yi = ring[i][1];
            const xj = ring[j][0], yj = ring[j][1];
            if ((yi > lat) !== (yj > lat) &&
                lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
    }
    function pointInMuni(lon, lat, m) {
        if (lon < m.b[0] || lon > m.b[2] || lat < m.b[1] || lat > m.b[3]) return false;
        for (let i = 0; i < m.rings.length; i++) {
            if (pointInRing(lon, lat, m.rings[i])) return true;
        }
        return false;
    }
    function metersPerDeg(lat) {
        return { mx: 111320 * Math.cos(lat * Math.PI / 180), my: 110574 };
    }
    function distToRingM(lon, lat, ring, k) {
        let best = Infinity;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const ax = ring[j][0], ay = ring[j][1];
            const bx = ring[i][0], by = ring[i][1];
            const dx = (bx - ax) * k.mx, dy = (by - ay) * k.my;
            const px = (lon - ax) * k.mx, py = (lat - ay) * k.my;
            const l2 = dx * dx + dy * dy;
            let t = l2 ? (px * dx + py * dy) / l2 : 0;
            t = t < 0 ? 0 : (t > 1 ? 1 : t);
            const qx = t * dx - px, qy = t * dy - py;
            const d = Math.hypot(qx, qy);
            if (d < best) best = d;
        }
        return best;
    }
    function distToMuniM(lon, lat, m, k) {
        let best = Infinity;
        for (let i = 0; i < m.rings.length; i++) {
            const d = distToRingM(lon, lat, m.rings[i], k);
            if (d < best) best = d;
        }
        return best;
    }

    function locateLocal(lon, lat, accuracy) {
        const k = metersPerDeg(lat);
        const inside = [];
        const near = [];
        for (let i = 0; i < geo.length; i++) {
            const m = geo[i];
            if (lon < m.b[0] - BBOX_MARGIN_DEG || lon > m.b[2] + BBOX_MARGIN_DEG ||
                lat < m.b[1] - BBOX_MARGIN_DEG || lat > m.b[3] + BBOX_MARGIN_DEG) continue;
            if (pointInMuni(lon, lat, m)) { inside.push(m); continue; }
            const d = distToMuniM(lon, lat, m, k);
            if (d < 2000) near.push({ m: m, d: d });
        }
        near.sort(function (a, b) { return a.d - b.d; });
        if (!inside.length) {
            return near.length ? { found: null, nearest: near.slice(0, 3) } : { found: null, nearest: [] };
        }
        const m = inside[0];
        const d = distToMuniM(lon, lat, m, k);
        const candidates = [m];
        for (let i = 0; i < near.length && candidates.length < 3; i++) candidates.push(near[i].m);
        return {
            found: m,
            distance: d,
            ambiguous: d < BORDER_CONFIRM_M + (accuracy || 0),
            candidates: candidates
        };
    }

    function matchOtaByName(name) {
        if (!name || !otaList.length) return null;
        const n = nz(name), s = stem(name);
        for (let i = 0; i < otaList.length; i++) {
            if (nz(otaList[i].name) === n) return otaList[i];
        }
        for (let i = 0; i < otaList.length; i++) {
            if (stem(otaList[i].name) === s) return otaList[i];
        }
        return null;
    }

    function otaFromLocal(m) {
        if (!m) return null;
        return otaList.find(function (x) { return String(x.code) === m.c; }) ||
               { name: m.n, code: m.c };
    }

    // ------------------------------------------------------------
    // REVERSE GEOCODING — ΜΟΝΟ για οδό/περιοχή, ΠΟΤΕ για ΟΤΑ
    // ------------------------------------------------------------
    function throttle() {
        const wait = MIN_GAP_MS - (Date.now() - lastNetCall);
        lastNetCall = Date.now() + Math.max(0, wait);
        return wait > 0 ? new Promise(function (r) { setTimeout(r, wait); }) : Promise.resolve();
    }

    function parseReverse(json) {
        if (!json || typeof json !== 'object') return null;
        const a = json.address || json;
        const road = a.road || a.pedestrian || a.footway || a.path || a.street ||
                     a.square || a.cycleway || a.quay || '';
        const num = a.house_number || '';
        const area = a.suburb || a.quarter || a.neighbourhood || a.city_district || '';
        const city = a.city || a.town || a.village || '';
        if (!road && !area && !city && !json.display_name) return null;
        return { road: road, num: num, area: area, city: city, display: json.display_name || '' };
    }

    function tryUrl(url) {
        return throttle()
            .then(function () { return fetch(url, { mode: 'cors', cache: 'no-store' }); })
            .then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            })
            .then(parseReverse);
    }

    function reverseGeocode(lat, lon) {
        const w = workerUrl();
        const urls = [
            w + '/reverse?lat=' + lat + '&lon=' + lon,
            w + '/?lat=' + lat + '&lon=' + lon,
            NOMINATIM + '?format=jsonv2&lat=' + lat + '&lon=' + lon + '&zoom=18&addressdetails=1&accept-language=el',
            NOMINATIM + '?format=jsonv2&lat=' + lat + '&lon=' + lon + '&zoom=16&addressdetails=1&accept-language=el'
        ];
        let chain = Promise.resolve(null);
        urls.forEach(function (u) {
            chain = chain.then(function (res) {
                if (res) return res;
                return tryUrl(u).catch(function (e) {
                    logErr(u.indexOf('workers.dev') >= 0 ? ('worker: ' + e.message) : ('nominatim: ' + e.message));
                    return null;
                });
            });
        });
        return chain;
    }

    // ------------------------------------------------------------
    // GPS
    // ------------------------------------------------------------
    function getPos() {
        return new Promise(function (resolve, reject) {
            if (!navigator.geolocation) { reject(new Error('Η συσκευή δεν υποστηρίζει εντοπισμό.')); return; }
            navigator.geolocation.getCurrentPosition(resolve, reject,
                { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 });
        });
    }

    // ------------------------------------------------------------
    // ΕΠΙΛΟΓΗ ΟΤΑ / ΔΙΕΥΘΥΝΣΗΣ
    // ------------------------------------------------------------
    function selectOta(o, silent) {
        if (!o) return;
        selectedOta = o;
        try { localStorage.setItem(LS_OTA, JSON.stringify(o)); } catch (e) {}
        setTxt($('#otaNameDisplay'), o.name);
        setTxt($('#otaCodeDisplay'), o.code);
        const card = $('.ota-card');
        if (card) card.style.display = '';
        if (!silent) toast('Δήμος: ' + o.name + ' (' + o.code + ')');
        paintSuggestions('');
    }

    function saveAddress(text, silent) {
        const t = String(text || '').trim();
        try { localStorage.setItem(LS_ADDR, t); } catch (e) {}
        const el = $('#addressText');
        if (el) {
            setTxt(el, t || 'Δεν έχει εντοπιστεί διεύθυνση');
            el.className = t ? 'address-found' : 'address-placeholder';
        }
        if (!silent && t) toast('Σημείο: ' + t);
    }

    function loadSavedAddress() {
        let t = '';
        try { t = localStorage.getItem(LS_ADDR) || ''; } catch (e) {}
        saveAddress(t, true);
        return t;
    }
    function updateAddress(t) { saveAddress(t, true); }

    function loadOtaSelection() {
        let o = null;
        try { o = JSON.parse(localStorage.getItem(LS_OTA) || 'null'); } catch (e) {}
        if (o && o.code) selectOta(o, true);
        return o;
    }

    // ------------------------------------------------------------
    // ΣΥΝΘΕΣΗ ΔΙΕΥΘΥΝΣΗΣ
    // placeName = η ΑΞΙΟΠΙΣΤΗ πηγή (περιοχή από πολύγωνο ή suburb),
    // ΠΟΤΕ το city του reverse όταν υπάρχει πολύγωνο.
    // ------------------------------------------------------------
    function buildLine(rv, placeName) {
        const road = rv && rv.road ? rv.road + (rv.num ? ' ' + rv.num : '') : '';
        const area = rv && rv.area ? rv.area : '';
        if (road) return [road, placeName || area].filter(Boolean).join(', ');
        if (area || placeName) return 'Περιοχή: ' + (area || placeName);
        return '';
    }

    // ------------------------------------------------------------
    // ΚΥΡΙΕΣ ΡΟΕΣ
    // ------------------------------------------------------------
    function setBusy(btn, on) {
        if (!btn) return;
        btn.classList.toggle('loading', !!on);
        btn.disabled = !!on;
    }

    function openSection() {
        const sec = $('#otaSection') || $('.ota-section');
        if (sec && !sec.classList.contains('open')) {
            sec.classList.add('open');
            const t = sec.querySelector('.ota-section-toggle');
            if (t) t.setAttribute('aria-expanded', 'true');
        }
    }

    function confirmBorder(res) {
        const names = res.candidates.map(function (m) { return m.n; }).join(' / ');
        toast('Κοντά σε όριο: ' + names + '. Επιβεβαίωσε τον δήμο.', 4000);
        openSection();
        paintSuggestionList(res.candidates.map(function (m) { return otaFromLocal(m); }).filter(Boolean));
    }

    function detectLocation() {
        if (busyLoc) return;
        busyLoc = true;
        const btn = geoBtnFor('ota');
        setBusy(btn, true);
        loadOtaList().then(function () { return loadGeo(); })
            .then(function () { return getPos(); })
            .then(function (pos) {
                const lon = pos.coords.longitude, lat = pos.coords.latitude, acc = pos.coords.accuracy || 0;
                const res = locateLocal(lon, lat, acc);
                if (res.found) {
                    const o = otaFromLocal(res.found);
                    selectOta(o, true);
                    if (res.ambiguous) confirmBorder(res);
                    else toast('Δήμος: ' + o.name + ' (' + o.code + ') · τοπικά, ±' + Math.round(acc) + 'm');
                    return;
                }
                // Εκτός πολυγώνων: τελευταία προσπάθεια από reverse (μόνο όνομα δήμου)
                return reverseGeocode(lat, lon).then(function (rv) {
                    if (rv && rv.area) {
                        const o = matchOtaByName(rv.area);
                        if (o) { selectOta(o); return; }
                    }
                    if (res.nearest && res.nearest.length) {
                        toast('Ο εντοπισμός δεν είναι σίγουρος. Επίλεξε δήμο:', 4000);
                        openSection();
                        paintSuggestionList(res.nearest.map(function (n) { return otaFromLocal(n.m); }).filter(Boolean));
                        return;
                    }
                    toast('Δεν βρέθηκε δήμος. Επίλεξε χειροκίνητα.', 4000);
                    openSection();
                });
            })
            .catch(function (e) {
                if (e && e.code === 1) toast('Δεν δόθηκε άδεια τοποθεσίας.');
                else { logErr('detectLocation: ' + e.message); toast('Αποτυχία εντοπισμού δήμου. Δοκίμασε ξανά ή επίλεξε χειροκίνητα.'); }
                openSection();
            })
            .then(function () { setBusy(btn, false); busyLoc = false; });
    }

    function detectAddress() {
        if (busyAddr) return;
        busyAddr = true;
        const btn = geoBtnFor('addr');
        setBusy(btn, true);
        getPos()
            .then(function (pos) {
                const lat = pos.coords.latitude, lon = pos.coords.longitude, acc = pos.coords.accuracy || 0;
                // 1) Δήμος ΜΟΝΟ από τα τοπικά πολύγωνα
                return loadOtaList()
                    .then(function () { return loadGeo().catch(function () { return null; }); })
                    .then(function () {
                        const local = geo ? locateLocal(lon, lat, acc) : null;
                        // 2) Οδός/περιοχή από reverse geocoding
                        return reverseGeocode(lat, lon).then(function (rv) {
                            if (local && local.found) {
                                const o = otaFromLocal(local.found);
                                selectOta(o, true);
                                if (local.ambiguous) confirmBorder(local);
                                // Περιοχή: προτίμησε suburb του reverse, αλλιώς το όνομα του δήμου
                                const place = (rv && rv.area) || o.name;
                                const line = buildLine(rv, place);
                                if (line) {
                                    saveAddress(line);
                                    if (!rv || !rv.road) toast('Βρέθηκε περιοχή χωρίς οδό. Συμπλήρωσε την οδό αν τη γνωρίζεις.', 4000);
                                } else {
                                    toast('Δήμος: ' + o.name + ' (' + o.code + '). Η οδός γράφεται χειροκίνητα.');
                                    openSection();
                                }
                                return;
                            }
                            // Εκτός πολυγώνων: fallback — περιοχή από reverse, με προειδοποίηση
                            if (rv && rv.area) {
                                const o = matchOtaByName(rv.area);
                                if (o) {
                                    selectOta(o, true);
                                    toast('Δήμος από όνομα περιοχής (όχι από όρια). Επιβεβαίωσε.', 4000);
                                }
                            }
                            const line = buildLine(rv, (rv && rv.area) || '');
                            if (line) saveAddress(line);
                            else {
                                logErr('detectAddress: καμία οδός/περιοχή στην απάντηση');
                                toast('Δεν βρέθηκε οδός στο σημείο. Γράψέ τη χειροκίνητα ή πάτα ξανά σε ανοιχτό χώρο.');
                            }
                            openSection();
                        });
                    });
            })
            .catch(function (e) {
                if (e && e.code === 1) toast('Δεν δόθηκε άδεια τοποθεσίας.');
                else { logErr('detectAddress: ' + e.message); toast('Αποτυχία εντοπισμού διεύθυνσης. Δοκίμασε ξανά σε ανοιχτό χώρο.'); }
                openSection();
                const inp = $('#otaSearchInput');
                if (inp) inp.focus();
            })
            .then(function () { setBusy(btn, false); busyAddr = false; });
    }

    // ------------------------------------------------------------
    // UI: SUGGESTIONS & PICKER
    // ------------------------------------------------------------
    function suggestionsBox() {
        let box = $('.ota-suggestions');
        if (!box) {
            const wrap = $('.ota-input-wrap');
            if (!wrap) return null;
            box = document.createElement('div');
            box.className = 'ota-suggestions';
            wrap.appendChild(box);
        }
        return box;
    }

    function paintSuggestionList(rows) {
        const box = suggestionsBox();
        if (!box) return;
        if (!rows.length) { box.classList.remove('show'); box.innerHTML = ''; return; }
        box.innerHTML = rows.map(function (o) {
            return '<div class="suggestion-item" data-ota-code="' + esc(o.code) + '">' +
                esc(o.name) + ' <span style="color:var(--muted);font-size:12px">' + esc(o.code) + '</span></div>';
        }).join('');
        box.classList.add('show');
    }

    function paintSuggestions(q) {
        const nq = nz(q);
        if (!nq) { paintSuggestionList([]); return; }
        const rows = otaList.filter(function (o) {
            return nz(o.name).indexOf(nq) >= 0 || String(o.code).indexOf(nq) >= 0;
        }).slice(0, 8);
        paintSuggestionList(rows);
    }

    function onOtaSearch(e) {
        const v = e && e.target ? e.target.value : '';
        loadOtaList().then(function () { paintSuggestions(v); });
    }

    function findOtaMatches(q) {
        const nq = nz(q);
        return otaList.filter(function (o) { return nz(o.name).indexOf(nq) >= 0; });
    }
    function findOtaMatch(q) {
        const m = findOtaMatches(q);
        return m.length === 1 ? m[0] : null;
    }
    function getOtaSuggestions(q) { return findOtaMatches(q).slice(0, 8); }

    function openOtaPicker() { openSection(); const i = $('#otaSearchInput'); if (i) i.focus(); }
    function closeOtaPicker() { paintSuggestionList([]); }

    function geoBtnFor(kind) {
        const btns = $all('.geo-btn');
        if (!btns.length) return null;
        for (let i = 0; i < btns.length; i++) {
            const t = nz(btns[i].textContent);
            if (kind === 'ota' && (t.indexOf('ΔΗΜ') >= 0 || t.indexOf('ΟΤΑ') >= 0)) return btns[i];
            if (kind === 'addr' && (t.indexOf('ΔΙΕΥΘ') >= 0 || t.indexOf('ΣΗΜΕΙ') >= 0 || t.indexOf('ΟΔΟ') >= 0)) return btns[i];
        }
        return kind === 'ota' ? btns[btns.length - 1] : btns[0];
    }

    // ------------------------------------------------------------
    // BINDINGS
    // ------------------------------------------------------------
    function bind() {
        const inp = $('#otaSearchInput');
        if (inp && !inp.__otaBound) {
            inp.__otaBound = true;
            inp.addEventListener('input', onOtaSearch);
            inp.addEventListener('focus', function () { loadOtaList().then(function () { paintSuggestions(inp.value); }); });
        }
        document.addEventListener('click', function (e) {
            const t = e.target;
            const item = t.closest ? t.closest('[data-ota-code]') : null;
            if (item) {
                const code = item.getAttribute('data-ota-code');
                const o = otaList.find(function (x) { return String(x.code) === code; });
                if (o) selectOta(o);
                closeOtaPicker();
                return;
            }
            const box = $('.ota-suggestions');
            if (box && box.classList.contains('show') && !box.contains(t) && t !== inp) {
                closeOtaPicker();
            }
        });
        $all('.geo-btn').forEach(function (b) {
            if (b.__otaGeo) return;
            b.__otaGeo = true;
            b.addEventListener('click', function () {
                const t = nz(b.textContent);
                if (t.indexOf('ΔΗΜ') >= 0 || t.indexOf('ΟΤΑ') >= 0) detectLocation();
                else detectAddress();
            });
        });
    }

    // ------------------------------------------------------------
    // INIT
    // ------------------------------------------------------------
    function init() {
        loadOtaList().then(function () {
            loadOtaSelection();
            loadSavedAddress();
            bind();
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 250); });
    else setTimeout(init, 250);

    window.selectOta = selectOta;
    window.detectLocation = detectLocation;
    window.detectAddress = detectAddress;
    window.onOtaSearch = onOtaSearch;
    window.findOtaMatches = findOtaMatches;
    window.findOtaMatch = findOtaMatch;
    window.getOtaSuggestions = getOtaSuggestions;
    window.openOtaPicker = openOtaPicker;
    window.closeOtaPicker = closeOtaPicker;
    window.loadSavedAddress = loadSavedAddress;
    window.updateAddress = updateAddress;
    window.loadOtaSelection = loadOtaSelection;
})();
