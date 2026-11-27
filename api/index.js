import express from 'express';
import cors from 'cors';
import { db } from './db.js';

const app = express();
app.use(cors());           
app.use(express.json());  

const KOLOM_KAPAL = `id, nama, nama_inggris AS "namaInggris", kategori, ringkas, deskripsi,
  panjang, kapasitas, propulsi, sistem_kontrol AS "sistemKontrol"`;

const KOLOM_PELABUHAN = `id, nama, kota, provinsi, pulau, jenis, pengelola, lat, lon, deskripsi,
  kapal_umum AS "kapalUmum"`;

function buatId(teks) {
  return String(teks)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

app.get('/', (req, res) => {
  res.json({ nama: 'SeaLog API', versi: '2.0.0', database: 'PostgreSQL (Neon)' });
});


app.get('/api/kapal', async (req, res) => {
  const { q, kategori } = req.query;
  const kondisi = [];
  const nilai = [];

  if (q) {
    nilai.push(`%${q}%`);
    kondisi.push(`(nama ILIKE $${nilai.length} OR nama_inggris ILIKE $${nilai.length} OR kategori ILIKE $${nilai.length})`);
  }
  if (kategori) {
    nilai.push(kategori);
    kondisi.push(`LOWER(kategori) = LOWER($${nilai.length})`);
  }

  const where = kondisi.length ? `WHERE ${kondisi.join(' AND ')}` : '';
  const { rows } = await db.query(`SELECT ${KOLOM_KAPAL} FROM kapal ${where} ORDER BY urutan`, nilai);
  res.json({ total: rows.length, data: rows });
});

app.get('/api/kapal/:id', async (req, res) => {
  const { rows } = await db.query(`SELECT ${KOLOM_KAPAL} FROM kapal WHERE id = $1`, [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ error: 'Kapal tidak ditemukan' });
  res.json({ data: rows[0] });
});

app.post('/api/kapal', async (req, res) => {
  const k = req.body ?? {};
  if (!k.nama || !k.kategori || !k.ringkas) {
    return res.status(400).json({ error: 'nama, kategori, dan ringkas wajib diisi' });
  }

  const id = buatId(k.id || k.nama);
  try {
    const { rows } = await db.query(
      `INSERT INTO kapal (id, nama, nama_inggris, kategori, ringkas, deskripsi, panjang, kapasitas, propulsi, sistem_kontrol)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING ${KOLOM_KAPAL}`,
      [id, k.nama, k.namaInggris, k.kategori, k.ringkas, k.deskripsi, k.panjang, k.kapasitas, k.propulsi, k.sistemKontrol ?? []],
    );
    res.status(201).json({ data: rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: `id "${id}" sudah dipakai` });
    throw err;
  }
});

app.put('/api/kapal/:id', async (req, res) => {
  const lama = await db.query(`SELECT ${KOLOM_KAPAL} FROM kapal WHERE id = $1`, [req.params.id]);
  if (lama.rows.length === 0) return res.status(404).json({ error: 'Kapal tidak ditemukan' });

  const k = { ...lama.rows[0], ...req.body };
  const { rows } = await db.query(
    `UPDATE kapal SET nama = $2, nama_inggris = $3, kategori = $4, ringkas = $5, deskripsi = $6,
       panjang = $7, kapasitas = $8, propulsi = $9, sistem_kontrol = $10
     WHERE id = $1
     RETURNING ${KOLOM_KAPAL}`,
    [req.params.id, k.nama, k.namaInggris, k.kategori, k.ringkas, k.deskripsi, k.panjang, k.kapasitas, k.propulsi, k.sistemKontrol],
  );
  res.json({ data: rows[0] });
});

app.delete('/api/kapal/:id', async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM kapal WHERE id = $1', [req.params.id]);
  if (rowCount === 0) return res.status(404).json({ error: 'Kapal tidak ditemukan' });
  res.json({ pesan: 'Kapal berhasil dihapus' });
});


app.get('/api/pelabuhan', async (req, res) => {
  const { q, pulau, kapal } = req.query;
  const kondisi = [];
  const nilai = [];

  if (q) {
    nilai.push(`%${q}%`);
    kondisi.push(`(nama ILIKE $${nilai.length} OR kota ILIKE $${nilai.length} OR provinsi ILIKE $${nilai.length})`);
  }
  if (pulau) {
    nilai.push(pulau);
    kondisi.push(`LOWER(pulau) = LOWER($${nilai.length})`);
  }
  if (kapal) {
    nilai.push(kapal);
    kondisi.push(`$${nilai.length} = ANY(kapal_umum)`);
  }

  const where = kondisi.length ? `WHERE ${kondisi.join(' AND ')}` : '';
  const { rows } = await db.query(`SELECT ${KOLOM_PELABUHAN} FROM pelabuhan ${where} ORDER BY urutan`, nilai);
  res.json({ total: rows.length, data: rows });
});

// GET pelabuhan terdekat dari sebuah titik koordinat
// Contoh: /api/pelabuhan/terdekat?lat=-6.2&lon=106.8&kapal=penumpang&limit=5
// PENTING: harus ditulis SEBELUM '/api/pelabuhan/:id'. Kalau di bawahnya,
// kata "terdekat" akan dianggap sebagai id pelabuhan.
app.get('/api/pelabuhan/terdekat', async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!req.query.lat || !req.query.lon || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return res.status(400).json({ error: 'lat dan lon wajib diisi dengan koordinat yang valid' });
  }
  const limit = Math.min(Number.parseInt(req.query.limit, 10) || 5, 20);

  const nilai = [lat, lon];
  let where = '';
  if (req.query.kapal) {
    nilai.push(req.query.kapal);
    where = `WHERE $${nilai.length} = ANY(kapal_umum)`; // hanya pelabuhan yang disinggahi jenis kapal ini
  }
  nilai.push(limit);

  // Rumus Haversine: jarak garis lurus di permukaan bumi (jari-jari bumi 6371 km)
  const { rows } = await db.query(
    `SELECT ${KOLOM_PELABUHAN}, ROUND(jarak::numeric, 1)::float8 AS "jarakKm"
     FROM (
       SELECT *,
         6371 * 2 * ASIN(LEAST(1::float8, SQRT(
           POWER(SIN(RADIANS(lat - $1::float8) / 2), 2) +
           COS(RADIANS($1::float8)) * COS(RADIANS(lat)) *
           POWER(SIN(RADIANS(lon - $2::float8) / 2), 2)
         ))) AS jarak
       FROM pelabuhan
     ) p
     ${where}
     ORDER BY jarak
     LIMIT $${nilai.length}`,
    nilai,
  );
  res.json({ total: rows.length, data: rows });
});

app.get('/api/pelabuhan/:id', async (req, res) => {
  const { rows } = await db.query(`SELECT ${KOLOM_PELABUHAN} FROM pelabuhan WHERE id = $1`, [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ error: 'Pelabuhan tidak ditemukan' });
  res.json({ data: rows[0] });
});

app.post('/api/pelabuhan', async (req, res) => {
  const p = req.body ?? {};
  if (!p.nama || !p.kota || !p.provinsi || !p.pulau) {
    return res.status(400).json({ error: 'nama, kota, provinsi, dan pulau wajib diisi' });
  }

  const id = buatId(p.id || p.nama);
  try {
    const { rows } = await db.query(
      `INSERT INTO pelabuhan (id, nama, kota, provinsi, pulau, jenis, pengelola, lat, lon, deskripsi, kapal_umum)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING ${KOLOM_PELABUHAN}`,
      [id, p.nama, p.kota, p.provinsi, p.pulau, p.jenis, p.pengelola, p.lat, p.lon, p.deskripsi, p.kapalUmum ?? []],
    );
    res.status(201).json({ data: rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: `id "${id}" sudah dipakai` });
    throw err;
  }
});

app.put('/api/pelabuhan/:id', async (req, res) => {
  const lama = await db.query(`SELECT ${KOLOM_PELABUHAN} FROM pelabuhan WHERE id = $1`, [req.params.id]);
  if (lama.rows.length === 0) return res.status(404).json({ error: 'Pelabuhan tidak ditemukan' });

  const p = { ...lama.rows[0], ...req.body };
  const { rows } = await db.query(
    `UPDATE pelabuhan SET nama = $2, kota = $3, provinsi = $4, pulau = $5, jenis = $6, pengelola = $7,
       lat = $8, lon = $9, deskripsi = $10, kapal_umum = $11
     WHERE id = $1
     RETURNING ${KOLOM_PELABUHAN}`,
    [req.params.id, p.nama, p.kota, p.provinsi, p.pulau, p.jenis, p.pengelola, p.lat, p.lon, p.deskripsi, p.kapalUmum],
  );
  res.json({ data: rows[0] });
});

app.delete('/api/pelabuhan/:id', async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM pelabuhan WHERE id = $1', [req.params.id]);
  if (rowCount === 0) return res.status(404).json({ error: 'Pelabuhan tidak ditemukan' });
  res.json({ pesan: 'Pelabuhan berhasil dihapus' });
});

app.get('/api/statistik', async (req, res) => {
  const kategori = await db.query(
    'SELECT kategori, COUNT(*)::int AS jumlah FROM kapal GROUP BY kategori ORDER BY MIN(urutan)',
  );
  const pulau = await db.query(
    'SELECT pulau, COUNT(*)::int AS jumlah FROM pelabuhan GROUP BY pulau ORDER BY MIN(urutan)',
  );

  const kategoriKapal = Object.fromEntries(kategori.rows.map((r) => [r.kategori, r.jumlah]));
  const pulauPelabuhan = Object.fromEntries(pulau.rows.map((r) => [r.pulau, r.jumlah]));

  res.json({
    data: {
      totalKapal: kategori.rows.reduce((n, r) => n + r.jumlah, 0),
      totalPelabuhan: pulau.rows.reduce((n, r) => n + r.jumlah, 0),
      kategoriKapal,
      pulauPelabuhan,
    },
  });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint tidak ada' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan di server' });
});

const PORT = process.env.PORT || 3000;
if (!process.env.VERCEL) {
  app.listen(PORT, () => console.log(`SeaLog API jalan di http://localhost:${PORT}`));
}

export default app;
