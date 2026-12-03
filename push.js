// ============================================================
// push.js — Ειδοποιήσεις νομοθεσίας (client)
// Συνδέεται με τον kok-push Cloudflare Worker.
// ============================================================

const PUSH_WORKER_URL = 'https://kok-push.Ο-ΛΟΓΑΡΙΑΣΜΟΣ-ΣΟΥ.workers.dev'; // ΑΛΛΑΞΕ ΤΟ
const PUSH_FLAG = 'kok_push_enabled';

function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function urlB64ToUint8(base64) {
  const pad = '='.repeat((4 - base64.length % 4) % 4);
  const b64 = (base64 + pad).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function getPushSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

async function pushPost(path, body) {
  const res = await fetch(PUSH_WORKER_URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error('push worker ' + res.status);
  return res.json();
}

async function enablePush() {
  if (!pushSupported()) {
    showToast('Ο browser δεν υποστηρίζει ειδοποιήσεις. Σε iPhone χρειάζεται εγκατάσταση της εφαρμογής.');
    return;
  }
  let perm = Notification.permission;
  if (perm === 'default') perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    showToast('Δεν δόθηκε άδεια για ειδοποιήσεις.');
    return;
  }
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const r = await fetch(PUSH_WORKER_URL + '/vapidPublicKey');
    if (!r.ok) throw new Error('vapid key ' + r.status);
    const { publicKey } = await r.json();
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlB64ToUint8(publicKey)
    });
  }
  await pushPost('/subscribe', sub.toJSON());
  localStorage.setItem(PUSH_FLAG, '1');
  updatePushUI();
  showToast('Οι ειδοποιήσεις νομοθεσίας ενεργοποιήθηκαν.');
}

async function disablePush() {
  const sub = await getPushSubscription();
  if (sub) {
    try { await pushPost('/unsubscribe', { endpoint: sub.endpoint }); } catch (e) {}
    try { await sub.unsubscribe(); } catch (e) {}
  }
  localStorage.removeItem(PUSH_FLAG);
  updatePushUI();
  showToast('Οι ειδοποιήσεις απενεργοποιήθηκαν.');
}

async function togglePush() {
  try {
    if (localStorage.getItem(PUSH_FLAG) === '1') await disablePush();
    else await enablePush();
  } catch (e) {
    console.error('push error', e);
    showToast('Σφάλμα ειδοποιήσεων. Έλεγξε τη σύνδεση και δοκίμασε ξανά.');
  }
}

function updatePushUI() {
  const btn = document.getElementById('pushToggleBtn');
  const label = document.getElementById('pushToggleLabel');
  if (!btn || !label) return;
  const on = localStorage.getItem(PUSH_FLAG) === '1';
  label.textContent = on ? 'Ειδοποιήσεις νομοθεσίας: Ενεργές' : 'Ειδοποιήσεις νομοθεσίας: Ανενεργές';
  btn.classList.toggle('active', on);
}

// Επανασυγχρονισμός με τον worker (π.χ. μετά από καθαρισμό cache)
async function syncPush() {
  if (localStorage.getItem(PUSH_FLAG) !== '1') return;
  const sub = await getPushSubscription();
  if (sub) { try { await pushPost('/subscribe', sub.toJSON()); } catch (e) {} }
}

window.togglePush = togglePush;
window.updatePushUI = updatePushUI;

document.addEventListener('DOMContentLoaded', () => {
  updatePushUI();
  syncPush().catch(() => {});
});