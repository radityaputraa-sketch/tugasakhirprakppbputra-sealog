import pg from 'pg';

// Koneksi ke database PostgreSQL (Neon).
// Alamatnya diambil dari variabel DATABASE_URL di file .env (lokal) atau di pengaturan Vercel (online).
export const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});
