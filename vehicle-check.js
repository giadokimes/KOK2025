/* ΚΟΚ Τσέπης — Έλεγχος οχήματος / ασφάλισης (v27) */

const OPENCAR_URL = 'https://opencar.data.gov.gr/';

function normalizePlate(value) {
    return (value || '').toUpperCase().replace(/[\s-]/g, '').trim();
}

function openVehicleCheck() {
    const modal = document.getElementById('vehicleCheckModal');
    if (!modal) return;
    modal.style.display = 'flex';
    const input = document.getElementById('vehiclePlateInput');
    if (input) {
        const saved = sessionStorage.getItem('kok_last_vehicle_plate');
        if (saved) input.value = saved;
        input.focus();
        input.select();
    }
    document.body.classList.add('modal-open');
}

function closeVehicleCheck() {
    const modal = document.getElementById('vehicleCheckModal');
    if (modal) modal.style.display = 'none';
    document.body.classList.remove('modal-open');
}

async function openOpenCar() {
    const input = document.getElementById('vehiclePlateInput');
    const plate = normalizePlate(input ? input.value : '');
    if (!plate) {
        if (typeof showToast === 'function') showToast('Συμπλήρωσε τον αριθμό κυκλοφορίας.');
        else alert('Συμπλήρωσε αριθμό κυκλοφορίας.');
        if (input) input.focus();
        return;
    }
    if (!/^[A-ZΑ-Ω]{2,4}\d{3,4}$/.test(plate)) {
        if (typeof showToast === 'function') showToast('Έλεγξε τη μορφή της πινακίδας (π.χ. ΝΚΑ1234).');
    }

    sessionStorage.setItem('kok_last_vehicle_plate', plate);

    let copied = false;
    try {
        await navigator.clipboard.writeText(plate);
        copied = true;
    } catch (e) {
        copied = false;
    }

    if (typeof showToast === 'function') {
        showToast(copied
            ? 'Η πινακίδα αντιγράφηκε. Επικόλλησέ τη στο OpenCar.'
            : 'Αντιγραφή δεν ήταν δυνατή. Αντίγραψε την πινακίδα χειροκίνητα.');
    }

    window.open(OPENCAR_URL, '_blank', 'noopener,noreferrer');
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeVehicleCheck();
});

document.addEventListener('click', (e) => {
    const modal = document.getElementById('vehicleCheckModal');
    if (modal && e.target === modal) closeVehicleCheck();
});

window.openVehicleCheck = openVehicleCheck;
window.closeVehicleCheck = closeVehicleCheck;
