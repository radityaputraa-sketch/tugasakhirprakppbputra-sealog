// Seed: membuat tabel lalu mengisi database dengan data awal dari file JSON.
// Cukup dijalankan sekali (atau setiap kali ingin mengembalikan data ke kondisi awal):
//   npm run seed
import { readFileSync } from 'node:fs';
import { db } from './db.js';

const kapal = JSON.parse(readFileSync(new URL('./data/kapal.json', import.meta.url), 'utf-8'));
const pelabuhan = JSON.parse(readFileSync(new URL('./data/pelabuhan.json', import.meta.url), 'utf-8'));

// 1. Buat ulang tabel (hapus yang lama kalau ada)
await db.query(`
  DROP TABLE IF EXISTS kapal;
  DROP TABLE IF EXISTS pelabuhan;

  CREATE TABLE kapal (
    urutan         SERIAL,
    id             TEXT PRIMARY KEY,
    nama           TEXT NOT NULL,
    nama_inggris   TEXT,
    kategori       TEXT NOT NULL,
    ringkas        TEXT NOT NULL,
    deskripsi      TEXT,
    panjang        TEXT,
    kapasitas      TEXT,
    propulsi       TEXT,
    sistem_kontrol TEXT[] DEFAULT '{}'
  );

  CREATE TABLE pelabuhan (
    urutan     SERIAL,
    id         TEXT PRIMARY KEY,
    nama       TEXT NOT NULL,
    kota       TEXT NOT NULL,
    provinsi   TEXT NOT NULL,
    pulau      TEXT NOT NULL,
    jenis      TEXT,
    pengelola  TEXT,
    lat        DOUBLE PRECISION,
    lon        DOUBLE PRECISION,
    deskripsi  TEXT,
    kapal_umum TEXT[] DEFAULT '{}'
  );
`);

// 2. Isi tabel kapal
for (const k of kapal) {
  await db.query(
    `INSERT INTO kapal (id, nama, nama_inggris, kategori, ringkas, deskripsi, panjang, kapasitas, propulsi, sistem_kontrol)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [k.id, k.nama, k.namaInggris, k.kategori, k.ringkas, k.deskripsi, k.panjang, k.kapasitas, k.propulsi, k.sistemKontrol],
  );
}

// 3. Isi tabel pelabuhan
for (const p of pelabuhan) {
  await db.query(
    `INSERT INTO pelabuhan (id, nama, kota, provinsi, pulau, jenis, pengelola, lat, lon, deskripsi, kapal_umum)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [p.id, p.nama, p.kota, p.provinsi, p.pulau, p.jenis, p.pengelola, p.lat, p.lon, p.deskripsi, p.kapalUmum],
  );
}

console.log(`Seed selesai: ${kapal.length} kapal, ${pelabuhan.length} pelabuhan`);
await db.end();
