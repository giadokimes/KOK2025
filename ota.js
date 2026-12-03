// ============================================================
// ota.js – ΚΩΔΙΚΟΣ ΟΤΑ & ΓΕΩΤΟΠΟΘΕΣΙΑ (v26)
// ============================================================

let otaList = [];
let selectedOta = null;

// ===== ΒΟΗΘΗΤΙΚΕΣ ΓΙΑ ΑΝΤΙΣΤΟΙΧΙΣΗ ΟΤΑ =====
const OTA_NOISE_WORDS = new Set([
    'κοινοτητα', 'δημος', 'δημου', 'δημοτικη', 'δημοτικης',
    'ενοτητα', 'ενοτητας', 'τοπικη', 'τοπικης', 'περιφερειακη'
]);

function normalizeOtaString(str) {
    if (!str) return '';
    return str.toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[-–—\/,]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function stripOtaNoiseWords(str) {
    return normalizeOtaString(str)
        .split(' ').filter(w => w && !OTA_NOISE_WORDS.has(w))
        .join(' ').trim();
}

function findOtaMatches(municipality) {
    if (!municipality || !Array.isArray(otaList)) return [];
    const inputNorm = normalizeOtaString(municipality);
    const inputStripped = stripOtaNoiseWords(municipality);
    const inputTokens = inputStripped.split(' ').filter(Boolean);
    if (!inputNorm && !inputStripped) return [];

    // 1) Ακριβής ταύτιση μετά την αφαίρεση θορύβου — ΟΛΑ τα ταιριάσματα
    let hits = otaList.filter(item =>
        stripOtaNoiseWords(item.name) === inputStripped
    );
    if (hits.length) return hits;

    // 2) Substring match (και προς τις δύο κατευθύνσεις)
    if (inputNorm.length >= 3) {
        hits = otaList.filter(item => {
            const itemNorm = normalizeOtaString(item.name);
            return itemNorm.includes(inputNorm) || inputNorm.includes(itemNorm);
        });
        if (hits.length) return hits;
    }

    // 3) Όλα τα tokens εισόδου υπάρχουν στο ΟΤΑ (ή ως πρόθεμα)
    if (inputTokens.length > 0) {
        hits = otaList.filter(item => {
            const otaTokens = stripOtaNoiseWords(item.name).split(' ').filter(Boolean);
            return inputTokens.every(t =>
                otaTokens.some(ot => ot === t || ot.startsWith(t) || t.startsWith(ot))
            );
        });
        if (hits.length) return hits;
    }
    return [];
}

// Συμβατότητα με όσα ήδη καλούν findOtaMatch (π.χ. αναζήτηση ΟΤΑ)
function findOtaMatch(municipality) {
    const hits = findOtaMatches(municipality);
    return hits.length ? hits[0] : null;
}

// ===== ΧΕΙΡΟΚΙΝΗΤΗ ΑΝΑΖΗΤΗΣΗ =====
function getOtaSuggestions(query) {
    if (!query || query.length < 2) return [];
    const q = query.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return otaList
        .filter(item => {
            const name = item.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const code = item.code.toLowerCase();
            return name.includes(q) || code.includes(q);
        })
        .slice(0, 10);
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function onOtaSearch() {
    const input = document.getElementById('otaSearchInput');
    const suggestionsDiv = document.getElementById('otaSuggestions');
    if (!input || !suggestionsDiv) return;
    const val = input.value;
    const suggestions = getOtaSuggestions(val);
    if (suggestions.length === 0) {
        suggestionsDiv.classList.remove('show');
        suggestionsDiv.innerHTML = '';
        return;
    }
    suggestionsDiv.classList.add('show');
    suggestionsDiv.innerHTML = suggestions.map((item, idx) =>
        `<div class="suggestion-item" data-ota-idx="${idx}" role="button" tabindex="0">
            ${escapeHtml(item.name)} (${escapeHtml(item.code)})
        </div>`
    ).join('');
    suggestionsDiv._otaSuggestions = suggestions;
}


(function() {
    function handleOtaClick(e) {
        const item = e.target.closest('.suggestion-item');
        if (!item) return;
        const suggestionsDiv =
            document.getElementById('otaSuggestions');
        if (!suggestionsDiv ||
            !suggestionsDiv._otaSuggestions) return;
        const idx = parseInt(item.dataset.otaIdx, 10);
        if (isNaN(idx)) return;
        const ota = suggestionsDiv._otaSuggestions[idx];
        if (ota) selectOta(ota.name, ota.code);
    }

    function initOtaDelegation() {
        const suggestionsDiv =
            document.getElementById('otaSuggestions');
        if (!suggestionsDiv || suggestionsDiv._otaBound)
            return;
        suggestionsDiv.addEventListener('click',
            handleOtaClick);
        suggestionsDiv._otaBound = true;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded',
            initOtaDelegation);
    } else {
        initOtaDelegation();
    }
})();

function selectOta(name, code) {
    selectedOta = { name, code };
    const searchInput =
        document.getElementById('otaSearchInput');
    const codeDisplay =
        document.getElementById('otaCodeDisplay');
    const nameDisplay =
        document.getElementById('otaNameDisplay');
    const suggestionsDiv =
        document.getElementById('otaSuggestions');

    if (searchInput) searchInput.value = name;
    if (codeDisplay)
        codeDisplay.textContent = 'Κωδικός: ' + code;
    if (nameDisplay) nameDisplay.textContent = name;
    if (suggestionsDiv) {
        suggestionsDiv.classList.remove('show');
        suggestionsDiv.innerHTML = '';
        suggestionsDiv._otaSuggestions = null;
    }

    try {
        localStorage.setItem('kok_selected_ota',
            JSON.stringify(selectedOta));
    } catch (e) {
        console.warn('Could not save OTA selection', e);
    }

    if (typeof render === 'function') render();
    if (typeof showToast === 'function') {
        showToast('Επιλέχθηκε: ' + name + ' (' + code + ')');
    }
}

function loadOtaSelection() {
    try {
        const raw =
            localStorage.getItem('kok_selected_ota');
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (saved && saved.name) {
            selectedOta = saved;
            const searchInput =
                document.getElementById('otaSearchInput');
            const codeDisplay =
                document.getElementById('otaCodeDisplay');
            const nameDisplay =
                document.getElementById('otaNameDisplay');
            if (searchInput)
                searchInput.value = saved.name || '';
            if (codeDisplay)
                codeDisplay.textContent =
                    'Κωδικός: ' + (saved.code || '—');
            if (nameDisplay)
                nameDisplay.textContent =
                    saved.name || '—';
        }
    } catch (e) {
        console.warn('Corrupt OTA selection, ignoring', e);
    }
}

// ===== ΑΥΤΟΜΑΤΗ ΑΝΑΖΗΤΗΣΗ (Cloudflare Worker → OpenCage) =====
let geoInProgress = false;

function detectLocation() {
    if (geoInProgress) return;
    if (!navigator.geolocation) {
        showToast('Η συσκευή σου δεν υποστηρίζει γεωτοποθεσία.');
        return;
    }
    geoInProgress = true;
    const btn = document.getElementById('geoBtn');
    if (btn) btn.classList.add('loading');
    showToast('Εντοπισμός δήμου...');
    navigator.geolocation.getCurrentPosition(
        async (position) => {
            const { latitude, longitude } = position.coords;
            await reverseGeocodeOta(latitude, longitude);
            geoInProgress = false;
            if (btn) btn.classList.remove('loading');
        },
        (error) => {
            console.error('Geolocation error:', error);
            showToast('Δεν ήταν δυνατός ο εντοπισμός. Επίλεξε ΟΤΑ χειροκίνητα.');
            geoInProgress = false;
            if (btn) btn.classList.remove('loading');
        },
        { enableHighAccuracy: true, timeout: 10000 }
    );
}

async function waitForOtaList() {
    let retries = 0;
    while (otaList.length === 0 && retries < 20) {
        await new Promise(resolve => setTimeout(resolve, 200));
        retries++;
    }
    return otaList.length > 0;
}

async function reverseGeocodeOta(lat, lon) {
    try {
        if (!(await waitForOtaList())) {
            showToast('Η λίστα ΟΤΑ δεν φόρτωσε. Δοκίμασε ξανά.');
            return;
        }

        // ⚠️ Χρήση Cloudflare Worker proxy — το OpenCage key ΔΕΝ φαίνεται στον client
        const url = `https://kok-geocode-proxy.sinoriakos.workers.dev/?q=${lat}+${lon}&language=el`;
        const response = await fetch(url);
        if (!response.ok) {
            showToast('Σφάλμα επικοινωνίας με τον server.');
            return;
        }
        const data = await response.json();

        if (data && data.results && data.results.length > 0) {
            const components = data.results[0].components;
            const municipality = components.city_district ||
                                components.suburb ||
                                components.town ||
                                components.village ||
                                components.municipality ||
                                components.city;

                         if (municipality) {
                const matches = findOtaMatches(municipality);
                if (matches.length === 0) {
                    showToast('Εντοπίστηκε: ' + municipality + ' (δεν βρέθηκε σε ΟΤΑ)');
                } else if (matches.length === 1) {
                    selectOta(matches[0].name, matches[0].code);
                    showToast('Εντοπίστηκε: ' + matches[0].name + ' (' + matches[0].code + ')');
                } else {
                    const prefixes = otaRegionPrefixes(components);
                    const narrowed = prefixes
                        ? matches.filter(m => prefixes.indexOf(String(m.code).slice(0, 2)) >= 0)
                        : [];
                    if (narrowed.length === 1) {
                        selectOta(narrowed[0].name, narrowed[0].code);
                        showToast('Εντοπίστηκε: ' + narrowed[0].name + ' (' + narrowed[0].code + ')');
                    } else {
                        openOtaPicker(narrowed.length > 1 ? narrowed : matches, municipality);
                    }
                }
            } else {
                showToast('Δεν βρέθηκε δήμος στην τοποθεσία σου.');
            }
        } else {
            showToast('Δεν βρέθηκε τοποθεσία.');
        }
    } catch (error) {
        console.error('reverseGeocodeOta error:', error);
        showToast('Σφάλμα κατά τον εντοπισμό.');
    }
}

// ===== ΔΙΕΥΘΥΝΣΗ (Nominatim) =====
let addrInProgress = false;

function detectAddress() {
    if (addrInProgress) return;
    if (!navigator.geolocation) {
        showToast('Η συσκευή σου δεν υποστηρίζει γεωτοποθεσία.');
        return;
    }
    addrInProgress = true;
    const btn = document.getElementById('addrBtn');
    if (btn) btn.classList.add('loading');
    showToast('Εντοπισμός διεύθυνσης...');
    navigator.geolocation.getCurrentPosition(
        async (position) => {
            const { latitude, longitude } = position.coords;
            await reverseGeocodeAddress(latitude, longitude);
            addrInProgress = false;
            if (btn) btn.classList.remove('loading');
        },
        (error) => {
            console.error('Geolocation error:', error);
            showToast('Δεν ήταν δυνατός ο εντοπισμός διεύθυνσης.');
            addrInProgress = false;
            if (btn) btn.classList.remove('loading');
        },
        { enableHighAccuracy: true, timeout: 10000 }
    );
}

async function reverseGeocodeAddress(lat, lon) {
    try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&accept-language=el&zoom=18&addressdetails=1`;
        const response = await fetch(url, {
            headers: {
                'Accept': 'application/json',
                'User-Agent': 'KOK-Tsepis/25 (https://github.com/giadokimes/KOK2025)'
            }
        });
        if (!response.ok) {
            showToast('Σφάλμα επικοινωνίας με τον server.');
            return;
        }
        const result = await response.json();
        const components = (result && result.address) || {};

        const found = updateAddress(components, result.display_name);
        showToast(found ? 'Η διεύθυνση ενημερώθηκε' : 'Δεν βρέθηκε διεύθυνση για αυτή την τοποθεσία.');
    } catch (error) {
        console.error('reverseGeocodeAddress error:', error);
        showToast('Σφάλμα κατά τον εντοπισμό διεύθυνσης.');
    }
}

// ===== ΔΙΕΥΘΥΝΣΗ – εμφάνιση / αποθήκευση =====
function updateAddress(components, formatted) {
    const addressSpan = document.getElementById('addressText');
    if (!addressSpan) return;

    const road = components.road ||
                 components.pedestrian ||
                 components.path ||
                 components.street ||
                 components.footway ||
                 components.cycleway ||
                 components.residential || '';
    const houseNumber = components.house_number || '';

    let address = '';
    if (road) {
        address = houseNumber ? road + ' ' + houseNumber : road;
    } else if (formatted) {
        address = formatted.split(',')[0].trim();
    }

    if (address) {
        addressSpan.textContent = 'Τοποθεσία: ' + address;
        addressSpan.className = 'address-found';
        localStorage.setItem('kok_last_address', address);
        return true;
    }
    addressSpan.textContent = 'Τοποθεσία: Άγνωστη';
    addressSpan.className = 'address-placeholder';
    return false;
}

function loadSavedAddress() {
    const saved = localStorage.getItem('kok_last_address');
    const addressSpan = document.getElementById('addressText');
    if (saved && addressSpan) {
        addressSpan.textContent = 'Τοποθεσία: ' + saved;
        addressSpan.className = 'address-found';
    }
}

// ============================================================
// OTA DISAMBIGUATION (v27) — συνώνυμοι δήμοι (Ηράκλειο Κρήτης/Αττικής)
// ============================================================
function otaNorm(s) {
    return String(s || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-ZΑ-Ω0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

// Τα δύο πρώτα ψηφία του κωδικού ΟΤΑ = νομός. Χαρτογράφηση περιφέρειας.
function otaRegionPrefixes(components) {
    if (!components) return null;
    const s = otaNorm([components.state, components.region, components.county, components.state_district]
        .filter(Boolean).join(' '));
    if (!s) return null;
    if (s.indexOf('ΑΤΤΙΚ') >= 0 || s.indexOf('ATTICA') >= 0) return ['95', '96', '97', '98'];
    if (s.indexOf('ΚΡΗΤ') >= 0 || s.indexOf('CRETE') >= 0) return ['91', '92', '93', '94'];
    if (s.indexOf('ΜΑΚΕΔΟΝ') >= 0 || s.indexOf('MACEDONIA') >= 0 || s.indexOf('ΘΡΑΚ') >= 0) {
        if (s.indexOf('ΚΕΝΤΡ') >= 0 || s.indexOf('CENTRAL') >= 0) return ['53', '54', '57', '59', '61', '62', '64'];
        if (s.indexOf('ΔΥΤ') >= 0 || s.indexOf('WEST') >= 0) return ['51', '56', '58', '63'];
        return ['52', '55', '71', '72', '73'];
    }
    if (s.indexOf('ΘΕΣΣΑΛ') >= 0 || s.indexOf('THESSAL') >= 0) return ['41', '42', '43', '44'];
    if (s.indexOf('ΗΠΕΙΡ') >= 0 || s.indexOf('EPIRUS') >= 0) return ['31', '32', '33', '34'];
    if (s.indexOf('ΠΕΛΟΠΟΝΝΗΣ') >= 0 || s.indexOf('PELOPONNESE') >= 0) return ['11', '12', '15', '16', '17'];
    if (s.indexOf('ΣΤΕΡΕΑ') >= 0) return ['03', '04', '05', '07', '08'];
    if (s.indexOf('ΙΟΝΙ') >= 0 || s.indexOf('IONIAN') >= 0) return ['21', '22', '23', '24'];
    if (s.indexOf('ΔΥΤ') >= 0 && s.indexOf('ΕΛΛΑΔ') >= 0) return ['01', '13', '14'];
    if (s.indexOf('ΑΙΓΑΙΟ') >= 0 || s.indexOf('AEGEAN') >= 0) {
        if (s.indexOf('ΒΟΡΕΙ') >= 0 || s.indexOf('NORTH') >= 0) return ['83', '84', '85'];
        if (s.indexOf('ΝΟΤΙ') >= 0 || s.indexOf('SOUTH') >= 0) return ['81', '82'];
        return ['81', '82', '83', '84', '85'];
    }
    return null;
}

function otaPickerStyles() {
    if (document.getElementById('otaPickerStyles')) return;
    const st = document.createElement('style');
    st.id = 'otaPickerStyles';
    st.textContent = [
        '#otaPickerOverlay .ota-pick-card{width:100%;max-width:480px;background:#fff;border-top:3px solid #D9B36C;border-radius:18px 18px 0 0;box-shadow:0 -10px 40px rgba(4,21,46,.35);padding:16px 16px 20px;box-sizing:border-box}',
        '#otaPickerOverlay .ota-pick-head{display:flex;align-items:center;font-size:17px;color:#0B1F3A}',
        '#otaPickerOverlay .ota-pick-x{margin-left:auto;background:#eef2f7;border:0;border-radius:9px;width:34px;height:34px;font-size:15px;color:#0B1F3A;cursor:pointer}',
        '#otaPickerOverlay .ota-pick-sub{margin:8px 0 12px;font-size:13px;line-height:1.5;color:#5b6b80}',
        '#otaPickerOverlay .ota-pick-scroll{max-height:46vh;overflow-y:auto;padding-right:4px;scrollbar-width:thin;scrollbar-color:#D9B36C #eef2f7}',
        '#otaPickerOverlay .ota-pick-scroll::-webkit-scrollbar{width:8px}',
        '#otaPickerOverlay .ota-pick-scroll::-webkit-scrollbar-track{background:#eef2f7;border-radius:8px}',
        '#otaPickerOverlay .ota-pick-scroll::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:8px}',
        '#otaPickerOverlay .ota-pick-scroll::-webkit-scrollbar-thumb:hover{background:#c9a05a}',
        '#otaPickerOverlay .ota-pick-btn{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:#F4F6F9;border:1.5px solid #E2E8F0;border-radius:12px;padding:14px;margin:8px 0;font-size:15px;font-weight:600;color:#0B1F3A;cursor:pointer;min-height:52px;font-family:inherit}',
        '#otaPickerOverlay .ota-pick-btn:active{background:#fff7e6;border-color:#D9B36C}',
        '#otaPickerOverlay .ota-pick-code{margin-left:auto;font-weight:800;color:#13294B;background:#e8eef7;border-radius:8px;padding:4px 9px;font-size:13px}',
        '#otaPickerOverlay .ota-pick-cancel{width:100%;margin-top:12px;background:#eef2f7;border:0;border-radius:12px;padding:13px;font-size:14px;font-weight:700;color:#0B1F3A;cursor:pointer;min-height:48px;font-family:inherit}',
        'body.dark #otaPickerOverlay .ota-pick-card{background:#13294B}',
        'body.dark #otaPickerOverlay .ota-pick-head{color:#eaf0f7}',
        'body.dark #otaPickerOverlay .ota-pick-sub{color:#9fb2cc}',
        'body.dark #otaPickerOverlay .ota-pick-btn{background:#0B1F3A;border-color:#24406b;color:#eaf0f7}',
        'body.dark #otaPickerOverlay .ota-pick-code{background:#24406b;color:#D9B36C}',
        'body.dark #otaPickerOverlay .ota-pick-x,body.dark #otaPickerOverlay .ota-pick-cancel{background:#24406b;color:#eaf0f7}',
        'body.dark #otaPickerOverlay .ota-pick-scroll{scrollbar-color:#D9B36C #24406b}',
        'body.dark #otaPickerOverlay .ota-pick-scroll::-webkit-scrollbar-track{background:#24406b}'
    ].join('\n');
    document.head.appendChild(st);
}

function closeOtaPicker() {
    const el = document.getElementById('otaPickerOverlay');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    document.body.classList.remove('modal-open');
}

function openOtaPicker(matches, label) {
    closeOtaPicker();
    otaPickerStyles();
    const esc = function (s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    };
    const ov = document.createElement('div');
    ov.id = 'otaPickerOverlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(4,21,46,.55);display:flex;align-items:flex-end;justify-content:center';
    const rows = matches.map(function (m, i) {
        return '<button type="button" class="ota-pick-btn" data-ota-idx="' + i + '">' +
            '<span>' + esc(m.name) + '</span>' +
            '<span class="ota-pick-code">' + esc(m.code) + '</span></button>';
    }).join('');
    ov.innerHTML =
        '<div class="ota-pick-card">' +
        '<div class="ota-pick-head"><strong>Ποιος δήμος;</strong>' +
        '<button type="button" class="ota-pick-x" aria-label="Κλείσιμο">✕</button></div>' +
        '<p class="ota-pick-sub">Εντοπίστηκε «' + esc(label || '') + '» — βρέθηκαν ' + matches.length +
        ' δήμοι με αυτό το όνομα. Διάλεξε τον σωστό, ώστε ο κωδικός ΟΤΑ στο PDF να είναι ακριβής.</p>' +
        '<div class="ota-pick-scroll">' + rows + '</div>' +
        '<button type="button" class="ota-pick-cancel">Άκυρο</button>' +
        '</div>';
    document.body.appendChild(ov);
    document.body.classList.add('modal-open');

    ov.addEventListener('click', function (e) {
        if (e.target === ov) { closeOtaPicker(); return; }
        const t = e.target;
        const btn = t.closest ? t.closest('[data-ota-idx]') : null;
        if (btn) {
            const m = matches[parseInt(btn.getAttribute('data-ota-idx'), 10)];
            closeOtaPicker();
            if (m) {
                selectOta(m.name, m.code);
                if (typeof showToast === 'function') showToast('Επιλέχθηκε: ' + m.name + ' (' + m.code + ')');
            }
            return;
        }
        if (t.closest && (t.closest('.ota-pick-x') || t.closest('.ota-pick-cancel'))) closeOtaPicker();
    });
}

document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeOtaPicker();
});

window.findOtaMatches = findOtaMatches;
window.openOtaPicker = openOtaPicker;
window.closeOtaPicker = closeOtaPicker;