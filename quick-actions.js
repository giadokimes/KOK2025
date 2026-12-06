// ============================================================
// quick-actions.js — Συντομεύσεις εγκατεστημένης εφαρμογής (v1)
// Διαβάζει ?quick= ή #hash και ανοίγει το αντίστοιχο σημείο.
// Καθαρίζει το URL ώστε ένα refresh να μην ξανανοίγει το ίδιο.
// ============================================================

(function () {
    'use strict';

    const ACTIONS = {
        sos:       { fn: 'openFirstAidLightbox' },
        search:    { fn: null },
        favorites: { fn: 'toggleFavorites' },
        index:     { fn: 'toggleAlphaSheet' },
        ota:       { fn: 'toggleOtaSection' }
    };

    let handled = false;

    function readRequest() {
        try {
            const u = new URL(location.href);
            const q = (u.searchParams.get('quick') || '').toLowerCase();
            if (ACTIONS[q]) return q;
            const h = (u.hash || '').replace(/^#/, '').toLowerCase();
            if (ACTIONS[h]) return h;
        } catch (e) { /* αγνοείται */ }
        return null;
    }

    function clearUrl() {
        try {
            const u = new URL(location.href);
            u.searchParams.delete('quick');
            u.hash = '';
            const search = u.searchParams.toString();
            history.replaceState(null, '', u.pathname + (search ? '?' + search : ''));
        } catch (e) { /* αγνοείται */ }
    }

    function focusSearch() {
        const input = document.getElementById('searchInput');
        if (!input) return;
        input.focus();
        input.select();
        try { input.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    }

    function openOta() {
        const section = document.getElementById('otaSection');
        if (section && section.classList.contains('open')) {
            try { section.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
            return;
        }
        if (typeof window.toggleOtaSection === 'function') window.toggleOtaSection();
        setTimeout(function () {
            const input = document.getElementById('otaSearchInput');
            if (input) input.focus();
        }, 200);
    }

    function openFavorites() {
        const already = (typeof showFavorites !== 'undefined') && showFavorites;
        if (already) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }
        if (typeof window.toggleFavorites === 'function') window.toggleFavorites();
    }

    function openIndex() {
        const sheet = document.getElementById('alphaSheet');
        if (sheet && sheet.classList.contains('open')) return;
        if (typeof window.toggleAlphaSheet === 'function') window.toggleAlphaSheet();
    }

    function run(key) {
        if (handled || !key || !ACTIONS[key]) return;
        handled = true;
        clearUrl();

        setTimeout(function () {
            try {
                if (key === 'search') { focusSearch(); return; }
                if (key === 'ota') { openOta(); return; }
                if (key === 'favorites') { openFavorites(); return; }
                if (key === 'index') { openIndex(); return; }
                const fn = ACTIONS[key].fn;
                if (fn && typeof window[fn] === 'function') window[fn]();
            } catch (e) {
                console.warn('quick action:', e);
            }
        }, 450);
    }

    function boot() { run(readRequest()); }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }

    window.addEventListener('hashchange', function () {
        handled = false;
        run(readRequest());
    });

    window.addEventListener('pageshow', function () {
        handled = false;
        run(readRequest());
    });
})();