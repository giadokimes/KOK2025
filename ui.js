// ============================================================
// ui.js – UI & PWA (v27.2)
// Auto-suggest με πληκτρολόγιο, ασφαλές alpha sheet,
// ένδειξη δικτύου, έλεγχος ενημέρωσης Service Worker
// ============================================================

// ------------------------------------------------------------
// HELPERS
// ------------------------------------------------------------
function uiEscape(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
}

function uiCall(fnName) {
    try {
        if (typeof window[fnName] === 'function') window[fnName]();
    } catch (e) { /* προαιρετικό hook */ }
}

function lockSync() {
    if (typeof window.syncModalLock === 'function') window.syncModalLock();
}

// ------------------------------------------------------------
// DARK MODE
// ------------------------------------------------------------
function toggleDark() {
    document.body.classList.toggle('dark');
    const isDark = document.body.classList.contains('dark');
    try { localStorage.setItem('kok_dark_mode', isDark ? 'true' : 'false'); } catch (e) {}
    updateBottomNavActive();
    if (typeof render === 'function') render();
}

(function loadDarkMode() {
    try {
        if (localStorage.getItem('kok_dark_mode') === 'true') {
            document.body.classList.add('dark');
        }
    } catch (e) {}
})();

// ------------------------------------------------------------
// TOAST
// ------------------------------------------------------------
function showToast(msg, type) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    if (type) t.dataset.type = String(type);
    else delete t.dataset.type;
    clearTimeout(t._timeout);
    t._timeout = setTimeout(function () { t.classList.remove('show'); }, 2800);
}

// ------------------------------------------------------------
// PWA INSTALL
// ------------------------------------------------------------
let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    updateBottomNavInstallVisibility();
});

function installApp() {
    if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function () {
            deferredPrompt = null;
            updateBottomNavInstallVisibility();
            closeMoreSheet();
        }).catch(function () {});
    } else {
        showToast('Η εφαρμογή είναι ήδη εγκατεστημένη ή δεν είναι διαθέσιμη.');
    }
}

window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    showToast('Η εφαρμογή εγκαταστάθηκε.');
    updateBottomNavInstallVisibility();
});

// ------------------------------------------------------------
// BOTTOM NAV
// ------------------------------------------------------------
function updateBottomNavActive() {
    const darkBtn = document.getElementById('navDark');
    const favBtn = document.getElementById('navFav');
    if (darkBtn) darkBtn.classList.toggle('active', document.body.classList.contains('dark'));
    if (favBtn) favBtn.classList.toggle('active', typeof showFavorites !== 'undefined' && showFavorites);
    updateBottomNavInstallVisibility();
}

function updateBottomNavInstallVisibility() {
    const installRow = document.getElementById('moreSheetInstall');
    if (installRow) installRow.style.display = deferredPrompt ? 'flex' : 'none';
}

// ------------------------------------------------------------
// OTA SECTION
// ------------------------------------------------------------
function toggleOtaSection() {
    const section = document.getElementById('otaSection');
    const toggleBtn = section ? section.querySelector('.ota-section-toggle') : null;
    if (!section || !toggleBtn) return;
    const isOpen = section.classList.toggle('open');
    toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
}

// ------------------------------------------------------------
// MORE SHEET
// ------------------------------------------------------------
function toggleMoreSheet() {
    const sheet = document.getElementById('moreSheet');
    const overlay = document.getElementById('moreSheetOverlay');
    if (!sheet || !overlay) return;
    if (sheet.classList.contains('open')) {
        closeMoreSheet();
    } else {
        sheet.classList.add('open');
        overlay.classList.add('show');
        document.body.classList.add('modal-open');
        updateBottomNavInstallVisibility();
        uiCall('updatePushUI');
        lockSync();
    }
}

function closeMoreSheet() {
    const sheet = document.getElementById('moreSheet');
    const overlay = document.getElementById('moreSheetOverlay');
    const wasOpen = sheet && sheet.classList.contains('open');
    if (sheet) sheet.classList.remove('open');
    if (overlay) overlay.classList.remove('show');
    if (wasOpen) lockSync();
}

// ------------------------------------------------------------
// ALPHA SHEET
// ------------------------------------------------------------
function toggleAlphaSheet() {
    const sheet = document.getElementById('alphaSheet');
    const overlay = document.getElementById('alphaSheetOverlay');
    if (!sheet || !overlay) return;
    if (sheet.classList.contains('open')) {
        closeAlphaSheet();
    } else {
        renderAlphaSheet();
        sheet.classList.add('open');
        overlay.classList.add('show');
        document.body.classList.add('modal-open');
        lockSync();
    }
}

function closeAlphaSheet() {
    const sheet = document.getElementById('alphaSheet');
    const overlay = document.getElementById('alphaSheetOverlay');
    const wasOpen = sheet && sheet.classList.contains('open');
    if (sheet) sheet.classList.remove('open');
    if (overlay) overlay.classList.remove('show');
    if (wasOpen) lockSync();
}

function renderAlphaSheet() {
    const container = document.getElementById('alphaSheetContent');
    if (!container) return;

    if (typeof groupKeywordsByLetter !== 'function') {
        container.innerHTML = '<p class="alpha-empty">Το ευρετήριο δεν είναι διαθέσιμο.</p>';
        return;
    }

    const groups = groupKeywordsByLetter();
    const letters = Object.keys(groups);
    if (!letters.length) {
        container.innerHTML = '<p class="alpha-empty">Δεν βρέθηκαν λέξεις-κλειδιά.</p>';
        return;
    }

    container.innerHTML = letters.map(function (letter) {
        const chips = groups[letter].map(function (kw) {
            return '<button type="button" class="keyword-chip" data-kw="' + uiEscape(kw) + '">' +
                uiEscape(kw) + '</button>';
        }).join('');
        const chev = (typeof icon === 'function') ? icon('chevronRight', 'icon-svg alpha-chevron') : '';
        return '<div class="alpha-group" data-letter="' + uiEscape(letter) + '">' +
            '<button type="button" class="alpha-letter-btn" data-alpha-letter="' + uiEscape(letter) + '" aria-expanded="false">' +
            '<span class="alpha-letter">' + uiEscape(letter) + '</span>' +
            '<span class="alpha-count">(' + groups[letter].length + ')</span>' +
            chev +
            '</button>' +
            '<div class="alpha-keywords" data-alpha-group="' + uiEscape(letter) + '" style="display:none;">' +
            chips +
            '</div>' +
            '</div>';
    }).join('');

    if (container.dataset.bound === '1') return;
    container.dataset.bound = '1';
    container.addEventListener('click', function (e) {
        const t = e.target;
        const letterBtn = t.closest ? t.closest('[data-alpha-letter]') : null;
        if (letterBtn) {
            toggleAlphaGroup(letterBtn.getAttribute('data-alpha-letter'));
            return;
        }
        const chip = t.closest ? t.closest('[data-kw]') : null;
        if (chip) selectKeywordFromSheet(chip.getAttribute('data-kw'));
    });
}

function toggleAlphaGroup(letter) {
    const container = document.getElementById('alphaSheetContent');
    if (!container) return;
    const group = container.querySelector('[data-alpha-group="' + CSS.escape(String(letter)) + '"]');
    const btn = container.querySelector('[data-alpha-letter="' + CSS.escape(String(letter)) + '"]');
    if (!group || !btn) return;

    const isOpen = group.style.display !== 'none';
    container.querySelectorAll('.alpha-keywords').forEach(function (el) { el.style.display = 'none'; });
    container.querySelectorAll('.alpha-letter-btn').forEach(function (el) {
        el.classList.remove('open');
        el.setAttribute('aria-expanded', 'false');
    });
    if (!isOpen) {
        group.style.display = 'flex';
        btn.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
    }
}

function selectKeywordFromSheet(keyword) {
    if (typeof setKeyword === 'function') setKeyword(keyword);
    closeAlphaSheet();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ------------------------------------------------------------
// BODY PADDING — μετράει το πραγματικό ύψος
// ------------------------------------------------------------
function updateBodyPadding() {
    const nav = document.getElementById('bottomNav');
    const sel = document.getElementById('selectionFooter');
    const navH = nav ? nav.getBoundingClientRect().height : 64;
    const selVisible = sel && sel.classList.contains('show');
    const selH = selVisible ? sel.getBoundingClientRect().height : 0;
    document.body.style.paddingBottom = Math.round(navH + selH + 20) + 'px';
}

window.addEventListener('resize', updateBodyPadding);
window.addEventListener('orientationchange', function () { setTimeout(updateBodyPadding, 250); });

// ------------------------------------------------------------
// ΕΝΔΕΙΞΗ ΔΙΚΤΥΟΥ — φαίνεται μόνο όταν είμαστε offline
// ------------------------------------------------------------
function netStyles() {
    if (document.getElementById('kokNetStyles')) return;
    const st = document.createElement('style');
    st.id = 'kokNetStyles';
    st.textContent = [
        '.kok-net{display:none;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;font-size:10.5px;font-weight:800;letter-spacing:.4px;background:#FEF3C7;color:#92400E;border:1px solid #FDE68A;white-space:nowrap}',
        '.kok-net.on{display:inline-flex}',
        '.kok-net i{width:7px;height:7px;border-radius:50%;background:#D97706;flex:0 0 auto}',
        'body.dark .kok-net{background:#3A2606;color:#FBBF24;border-color:#92400E}',
        '.suggest-item.kok-active,.keyword-chip.kok-active,.suggest-show-all.kok-active{outline:2px solid #D9B36C;outline-offset:-2px;background:#FFF7E6}',
        'body.dark .suggest-item.kok-active,body.dark .keyword-chip.kok-active,body.dark .suggest-show-all.kok-active{background:#24406B}',
        '.alpha-empty{color:var(--muted);text-align:center;padding:20px;font-size:13px}'
    ].join('\n');
    document.head.appendChild(st);
}

function mountNetBadge() {
    netStyles();
    if (document.getElementById('kokNetBadge')) return;
    const host = document.querySelector('.header-inner') || document.querySelector('.header');
    if (!host) return;
    const badge = document.createElement('span');
    badge.id = 'kokNetBadge';
    badge.className = 'kok-net';
    badge.innerHTML = '<i></i><span>Offline</span>';
    badge.title = 'Χωρίς σύνδεση — η αναζήτηση, οι παραβάσεις και οι πινακίδες δουλεύουν από τη μνήμη της συσκευής.';
    host.appendChild(badge);
    paintNetBadge();
}

function paintNetBadge() {
    const badge = document.getElementById('kokNetBadge');
    if (!badge) return;
    badge.classList.toggle('on', navigator.onLine === false);
}

window.addEventListener('online', function () {
    paintNetBadge();
    showToast('Επανήλθε η σύνδεση.');
});
window.addEventListener('offline', function () {
    paintNetBadge();
    showToast('Χωρίς σύνδεση — η εφαρμογή συνεχίζει να δουλεύει.');
});

// ------------------------------------------------------------
// SERVICE WORKER
// ------------------------------------------------------------
let swRefreshPending = false;

function offerRefresh(reg) {
    if (swRefreshPending) return;
    swRefreshPending = true;
    showToast('Νέα έκδοση διαθέσιμη — κλείσε και ξανάνοιξε την εφαρμογή.');
    if (reg && reg.waiting) {
        try { reg.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
    }
}

if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').then(function (reg) {
            if (reg.waiting && navigator.serviceWorker.controller) offerRefresh(reg);
            reg.addEventListener('updatefound', function () {
                const nw = reg.installing;
                if (!nw) return;
                nw.addEventListener('statechange', function () {
                    if (nw.state === 'installed' && navigator.serviceWorker.controller) offerRefresh(reg);
                });
            });
        }).catch(function (err) {
            console.warn('Σφάλμα SW:', err);
        });
    });
}

// ------------------------------------------------------------
// AUTO-SUGGEST DROPDOWN
// ------------------------------------------------------------
(function initAutoSuggest() {
    const input = document.getElementById('searchInput');
    const dropdown = document.getElementById('suggestDropdown');
    if (!input || !dropdown) return;

    let hideTimeout = null;
    let activeIdx = -1;

    function items() {
        return Array.prototype.slice.call(
            dropdown.querySelectorAll('.suggest-item, .keyword-chip, .suggest-show-all')
        );
    }

    function setActive(idx) {
        const list = items();
        list.forEach(function (el) { el.classList.remove('kok-active'); });
        activeIdx = idx;
        if (idx >= 0 && idx < list.length) {
            list[idx].classList.add('kok-active');
            try { list[idx].scrollIntoView({ block: 'nearest' }); } catch (e) {}
        }
    }

    function hideDropdown() {
        dropdown.style.display = 'none';
        activeIdx = -1;
    }

    function renderSuggestions(query) {
        if (!query || query.length < 2) { hideDropdown(); return; }

        const sug = (typeof getSuggestions === 'function')
            ? getSuggestions(query)
            : { scenarios: [], keywords: [], violations: [], totalCount: 0 };

        const total = sug.scenarios.length + sug.keywords.length + sug.violations.length;
        if (total === 0) { hideDropdown(); return; }

        let html = '';
        const navIcon = (typeof icon === 'function') ? icon('navigation', 'icon-svg') : '';
        const fileIcon = (typeof icon === 'function') ? icon('fileText', 'icon-svg') : '';

        if (sug.scenarios.length > 0) {
            html += '<div class="suggest-section"><div class="suggest-label">Σενάριο</div>';
            sug.scenarios.forEach(function (s, idx) {
                html += '<button type="button" class="suggest-item scenario"' +
                    ' data-scenario-idx="' + idx + '"' +
                    ' data-scenario-ids="' + uiEscape(JSON.stringify(s.ids)) + '"' +
                    ' data-scenario-label="' + uiEscape(s.label) + '">' +
                    '<span class="item-icon">' + navIcon + '</span>' +
                    '<span class="item-text">' + uiEscape(s.label) + '</span>' +
                    '</button>';
            });
            html += '</div>';
        }

        if (sug.violations.length > 0) {
            html += '<div class="suggest-section"><div class="suggest-label">Παραβάσεις</div>';
            sug.violations.forEach(function (v) {
                const fine = (typeof v.fine === 'number')
                    ? (typeof money === 'function' ? money(v.fine) : v.fine + '€')
                    : v.fine;
                html += '<button type="button" class="suggest-item" data-violation-id="' + uiEscape(v.id) + '">' +
                    '<span class="item-icon">' + fileIcon + '</span>' +
                    '<span class="item-text">' + uiEscape(v.name) + '</span>' +
                    '<span class="item-meta">' + uiEscape(fine) + '</span>' +
                    '</button>';
            });
            html += '</div>';
        }

        if (sug.keywords.length > 0) {
            html += '<div class="suggest-section"><div class="suggest-label">Λέξεις-κλειδιά</div><div class="suggest-keywords">';
            sug.keywords.forEach(function (kw) {
                html += '<button type="button" class="keyword-chip" data-keyword="' + uiEscape(kw) + '">' +
                    uiEscape(kw) + '</button>';
            });
            html += '</div></div>';
        }

        if (sug.totalCount > sug.violations.length) {
            html += '<div class="suggest-section">' +
                '<button type="button" class="suggest-show-all" data-show-all="1">' +
                'Δες όλες τις ' + sug.totalCount + ' παραβάσεις' +
                '</button></div>';
        }

        dropdown.innerHTML = html;
        dropdown.style.display = 'block';
        activeIdx = -1;
    }

    dropdown.addEventListener('click', function (e) {
        const t = e.target;
        const scenarioBtn = t.closest ? t.closest('[data-scenario-ids]') : null;
        if (scenarioBtn) {
            try {
                const ids = JSON.parse(scenarioBtn.dataset.scenarioIds);
                applyScenario(ids, scenarioBtn.dataset.scenarioLabel);
            } catch (err) { console.warn('Scenario parse error:', err); }
            return;
        }
        const violationBtn = t.closest ? t.closest('[data-violation-id]') : null;
        if (violationBtn) {
            focusViolation(parseInt(violationBtn.dataset.violationId, 10));
            return;
        }
        const keywordBtn = t.closest ? t.closest('[data-keyword]') : null;
        if (keywordBtn) { applyKeyword(keywordBtn.dataset.keyword); return; }

        const showAllBtn = t.closest ? t.closest('[data-show-all]') : null;
        if (showAllBtn) showAllResults();
    });

    let inputTimeout = null;
    input.addEventListener('input', function () {
        clearTimeout(inputTimeout);
        inputTimeout = setTimeout(function () {
            renderSuggestions(input.value.trim());
        }, 200);
    });

    input.addEventListener('focus', function () {
        if (input.value.trim().length >= 2) renderSuggestions(input.value.trim());
    });

    input.addEventListener('blur', function () {
        hideTimeout = setTimeout(hideDropdown, 200);
    });

    dropdown.addEventListener('mousedown', function () { clearTimeout(hideTimeout); });
    dropdown.addEventListener('touchstart', function () { clearTimeout(hideTimeout); }, { passive: true });

    input.addEventListener('keydown', function (e) {
        const open = dropdown.style.display === 'block';
        if (e.key === 'Escape') { hideDropdown(); return; }
        if (!open) return;
        const list = items();
        if (!list.length) return;

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((activeIdx + 1) % list.length);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive(activeIdx <= 0 ? list.length - 1 : activeIdx - 1);
        } else if (e.key === 'Enter') {
            if (activeIdx >= 0 && activeIdx < list.length) {
                e.preventDefault();
                list[activeIdx].click();
            } else {
                hideDropdown();
            }
        }
    });

    document.addEventListener('click', function (e) {
        if (!dropdown.contains(e.target) && e.target !== input) hideDropdown();
    }, true);
})();

// ------------------------------------------------------------
// ACTIONS από auto-suggest
// ------------------------------------------------------------
function focusViolation(id) {
    const dropdown = document.getElementById('suggestDropdown');
    if (dropdown) dropdown.style.display = 'none';
    if (typeof expandedCards === 'undefined' || typeof render !== 'function') return;

    expandedCards[id] = true;
    visibleCount = Math.max(visibleCount, PAGE_SIZE);
    render();

    setTimeout(function () {
        const el = document.querySelector('.violation-card .select-check[data-id="' + id + '"]');
        if (!el) return;
        const card = el.closest('.violation-card');
        if (!card) return;
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.style.transition = 'box-shadow 0.3s';
        card.style.boxShadow = '0 0 0 3px var(--blue-light, #D9B36C)';
        setTimeout(function () { card.style.boxShadow = ''; }, 1500);
    }, 150);
}

function applyScenario(ids, label) {
    const dropdown = document.getElementById('suggestDropdown');
    if (dropdown) dropdown.style.display = 'none';
    if (!Array.isArray(ids) || typeof expandedCards === 'undefined') return;

    ids.forEach(function (id) { expandedCards[id] = true; });
    if (typeof render === 'function') render();
    if (ids.length > 0) focusViolation(ids[0]);
    if (label) showToast('Σενάριο: ' + label);
}

function applyKeyword(kw) {
    const dropdown = document.getElementById('suggestDropdown');
    if (dropdown) dropdown.style.display = 'none';
    if (typeof setKeyword === 'function') setKeyword(kw);
}

function showAllResults() {
    const dropdown = document.getElementById('suggestDropdown');
    if (dropdown) dropdown.style.display = 'none';
    if (typeof render === 'function') render();
    updateBodyPadding();
}

// ------------------------------------------------------------
// ΕΚΚΙΝΗΣΗ
// ------------------------------------------------------------
async function loadExternalData() {
    try {
        const results = await Promise.allSettled([
            fetch('signs-data.json'),
            fetch('ota-data.json')
        ]);
        if (results[0].status === 'fulfilled' && results[0].value.ok) {
            signImageMap = await results[0].value.json();
        }
        if (results[1].status === 'fulfilled' && results[1].value.ok) {
            otaList = await results[1].value.json();
        }
    } catch (e) {
        console.warn('Δεν φορτώθηκαν τα εξωτερικά αρχεία:', e);
    }

    if (typeof loadSavedAddress === 'function') loadSavedAddress();

    try {
        const hasSaved = localStorage.getItem('kok_selected_ota') || localStorage.getItem('kok_last_address');
        if (hasSaved) {
            const otaSection = document.getElementById('otaSection');
            if (otaSection) otaSection.classList.add('open');
        }
    } catch (e) {}

    mountNetBadge();
    if (typeof render === 'function') render();
    updateBottomNavActive();
    updateBodyPadding();
    uiCall('updatePushUI');
    lockSync();

    const otaInput = document.getElementById('otaSearchInput');
    if (otaInput && otaInput.value && typeof onOtaSearch === 'function') onOtaSearch();

    const count = (typeof data !== 'undefined' && Array.isArray(data)) ? data.length : 0;
    console.log('Φορτώθηκαν ' + count + ' παραβάσεις (ui v27.2)');
}

// ------------------------------------------------------------
// SHORTCUTS
// ------------------------------------------------------------
document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        const input = document.getElementById('searchInput');
        if (input) {
            e.preventDefault();
            input.focus();
            input.select();
        }
        return;
    }
    if (e.key === 'Escape') {
        // Αν υπάρχει ανοιχτό modal, το κλείσιμο το αναλαμβάνει το app.js
        // (capture phase). Εδώ καθαρίζουμε μόνο την αναζήτηση.
        const modalOpen = document.body.classList.contains('modal-open');
        closeMoreSheet();
        closeAlphaSheet();
        if (!modalOpen && typeof clearSearch === 'function') clearSearch();
        const dd = document.getElementById('suggestDropdown');
        if (dd) dd.style.display = 'none';
    }
});

window.toggleDark = toggleDark;
window.showToast = showToast;
window.installApp = installApp;
window.updateBottomNavActive = updateBottomNavActive;
window.updateBodyPadding = updateBodyPadding;
window.toggleOtaSection = toggleOtaSection;
window.toggleMoreSheet = toggleMoreSheet;
window.closeMoreSheet = closeMoreSheet;
window.toggleAlphaSheet = toggleAlphaSheet;
window.closeAlphaSheet = closeAlphaSheet;
window.toggleAlphaGroup = toggleAlphaGroup;
window.selectKeywordFromSheet = selectKeywordFromSheet;
window.focusViolation = focusViolation;
window.applyScenario = applyScenario;
window.applyKeyword = applyKeyword;
window.showAllResults = showAllResults;
window.loadExternalData = loadExternalData;

loadExternalData();