const { pool } = require('../db/pool');

/**
 * PIN karyawan (4 digit, unik) — tabel mst_employee_pin di DB utama (waschen).
 * Satu PIN per karyawan, dipakai bersama POS, SuperApp, Waschen Mobile, dan IKM Mobile.
 */

/** PIN milik karyawan (string 4 digit) atau null. */
async function getEmployeePin(employeeId) {
  const [rows] = await pool.query('SELECT pin FROM mst_employee_pin WHERE employee_id = ? LIMIT 1', [employeeId]);
  return rows.length ? String(rows[0].pin) : null;
}

/** Validasi input PIN. Kosong/null = hapus PIN. → { pin } atau { status, message } */
function parsePinInput(raw) {
  if (raw === null || raw === undefined || raw === '' || raw === 'null') return { pin: null };
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length !== 4) return { status: 422, message: 'PIN harus 4 digit angka.' };
  return { pin: digits };
}

/** Simpan/hapus PIN. null = berhasil, atau { status, message } bila PIN sudah dipakai. */
async function saveEmployeePin(employeeId, pin) {
  if (!pin) {
    await pool.query('DELETE FROM mst_employee_pin WHERE employee_id = ?', [employeeId]);
    return null;
  }
  const taken = { status: 409, message: 'PIN sudah dipakai karyawan lain, harap ganti.' };
  // Bukan ON DUPLICATE KEY UPDATE: bentrok di kunci unik `pin` akan meng-update baris karyawan lain.
  try {
    const [dup] = await pool.query(
      'SELECT employee_id FROM mst_employee_pin WHERE pin = ? AND employee_id <> ? LIMIT 1',
      [pin, employeeId]
    );
    if (dup.length) return taken;
    const [upd] = await pool.query('UPDATE mst_employee_pin SET pin = ? WHERE employee_id = ?', [pin, employeeId]);
    if (!upd.affectedRows) {
      await pool.query('INSERT INTO mst_employee_pin (employee_id, pin) VALUES (?, ?)', [employeeId, pin]);
    }
    return null;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return taken;
    throw err;
  }
}

module.exports = { getEmployeePin, parsePinInput, saveEmployeePin };
