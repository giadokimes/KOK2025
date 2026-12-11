// ============================================================
// ota.js — Τοπικός εντοπισμός δήμου από GPS (offline)
// Χρησιμοποιεί το municipalities-geo.json που παράχθηκε από
// το build script με ακρίβεια ορίων ≤100 m.
// ============================================================

import { showToast } from './ui.js';

const GEO_FILE = './municipalities-geo.json';
const DISTANCE_THRESHOLD = 150; // μέτρα από όριο για επιβεβαίωση

let geoData = null;
let loadingPromise = null;

/**
 * Φόρτωση γεωχωρικών δεδομένων (lazy, cached)
 */
async function loadGeoData() {
  if (geoData) return geoData;
  if (loadingPromise) return loadingPromise;
  
  loadingPromise = fetch(GEO_FILE)
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then(data => {
      geoData = data;
      // Αποκωδικοποίηση delta rings για γρήγορη πρόσβαση
      geoData.municipalities.forEach(m => {
        m.rings = m.p.map(decodeRing);
        delete m.p; // διαγραφή κωδικοποιημένης μορφής
      });
      return geoData;
    })
    .catch(err => {
      console.error('Αποτυχία φόρτωσης γεωχωρικών δεδομένων:', err);
      showToast('Σφάλμα φόρτωσης ορίων δήμων', 'error');
      throw err;
    });
  
  return loadingPromise;
}

/**
 * Αποκωδικοποίηση delta ring από συμπαγή μορφή
 */
function decodeRing(encoded) {
  const ring = [[encoded[0] / 10000, encoded[1] / 10000]];
  let lon = encoded[0], lat = encoded[1];
  for (let i = 2; i < encoded.length; i += 2) {
    lon += encoded[i];
    lat += encoded[i + 1];
    ring.push([lon / 10000, lat / 10000]);
  }
  return ring;
}

/**
 * Point-in-polygon test (ray casting algorithm)
 */
function pointInPolygon(lon, lat, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0], yi = polygon[i][1];
    const xj = polygon[j][0], yj = polygon[j][1];
    
    if (((yi > lat) !== (yj > lat)) &&
        (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Εύρεση δήμου από συντεταγμένες
 */
function findMunicipality(lon, lat) {
  if (!geoData) return null;
  
  for (const m of geoData.municipalities) {
    for (const ring of m.rings) {
      if (pointInPolygon(lon, lat, ring)) {
        return m;
      }
    }
  }
  return null;
}

/**
 * Υπολογισμός απόστασης σημείου από πολύγωνο (μέτρα)
 */
function distanceToPolygon(lon, lat, polygon) {
  let minDist = Infinity;
  
  for (let i = 0; i < polygon.length; i++) {
    const j = (i + 1) % polygon.length;
    const dist = pointToSegmentDistance(
      lon, lat,
      polygon[i][0], polygon[i][1],
      polygon[j][0], polygon[j][1]
    );
    minDist = Math.min(minDist, dist);
  }
  
  return minDist * 111000; // μετατροπή μοιρών σε μέτρα (προσεγγιστικά)
}

/**
 * Απόσταση σημείου από ευθύγραμμο τμήμα (σε μοίρες)
 */
function pointToSegmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  if (dx === 0 && dy === 0) {
    return Math.hypot(px - ax, py - ay);
  }
  
  let t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy);
  t = Math.max(0, Math.min(1, t));
  
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  
  return Math.hypot(px - projX, py - projY);
}

/**
 * Εύρεση πλησιέστερων δήμων (για επιβεβαίωση κοντά σε όρια)
 */
function findNearestMunicipalities(lon, lat, maxCount = 3) {
  if (!geoData) return [];
  
  const distances = geoData.municipalities.map(m => {
    let minDist = Infinity;
    for (const ring of m.rings) {
      const dist = distanceToPolygon(lon, lat, ring);
      minDist = Math.min(minDist, dist);
    }
    return { municipality: m, distance: minDist };
  });
  
  distances.sort((a, b) => a.distance - b.distance);
  return distances.slice(0, maxCount);
}

/**
 * Κύρια συνάρτηση εντοπισμού
 */
export async function detectMunicipality(onSuccess, onError) {
  try {
    // Έλεγχος υποστήριξης geolocation
    if (!navigator.geolocation) {
      throw new Error('Η συσκευή δεν υποστηρίζει εντοπισμό θέσης');
    }
    
    // Φόρτωση γεωχωρικών δεδομένων
    await loadGeoData();
    
    // Λήψη θέσης GPS
    const position = await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        pos => resolve(pos),
        err => reject(err),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
    
    const { latitude, longitude, accuracy } = position.coords;
    
    // Εύρεση δήμου
    const municipality = findMunicipality(longitude, latitude);
    
    if (!municipality) {
      throw new Error('Δεν βρέθηκε δήμος στη θέση σας');
    }
    
    // Έλεγχος απόστασης από όρια
    const distance = distanceToPolygon(longitude, latitude, municipality.rings[0]);
    const threshold = DISTANCE_THRESHOLD + accuracy;
    
    if (distance < threshold) {
      // Κοντά σε όριο — ζητούμε επιβεβαίωση
      const nearest = findNearestMunicipalities(longitude, latitude, 3);
      onSuccess({
        type: 'confirm',
        municipality,
        alternatives: nearest.map(n => n.municipality),
        distance: Math.round(distance),
        accuracy: Math.round(accuracy)
      });
    } else {
      // Σίγουρος εντοπισμός
      onSuccess({
        type: 'found',
        municipality,
        distance: Math.round(distance),
        accuracy: Math.round(accuracy)
      });
    }
    
  } catch (err) {
    console.error('Σφάλμα εντοπισμού:', err);
    onError(err.message || 'Άγνωστο σφάλμα εντοπισμού');
  }
}

/**
 * Χειροκίνητη επιλογή δήμου (fallback)
 */
export function getMunicipalityList() {
  if (!geoData) return [];
  return geoData.municipalities.map(m => ({
    code: m.c,
    name: m.n
  }));
}