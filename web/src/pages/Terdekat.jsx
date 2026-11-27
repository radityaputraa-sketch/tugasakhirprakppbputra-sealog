import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../lib/api.js';
import { formatLat, formatLon, pad2 } from '../lib/format.js';
import { ErrorBox, Loading } from '../components/Status.jsx';
import { Empty, PageHead } from '../components/ui.jsx';

// Pilihan kota kalau izin lokasi ditolak. Koordinat perkiraan.
const KOTA = [
  { nama: 'Jakarta', lat: -6.2088, lon: 106.8456 },
  { nama: 'Bandung', lat: -6.9175, lon: 107.6191 },
  { nama: 'Semarang', lat: -6.9667, lon: 110.4167 },
  { nama: 'Surabaya', lat: -7.2575, lon: 112.7521 },
  { nama: 'Medan', lat: 3.5952, lon: 98.6722 },
  { nama: 'Makassar', lat: -5.1477, lon: 119.4327 },
  { nama: 'Denpasar', lat: -8.6705, lon: 115.2126 },
  { nama: 'Balikpapan', lat: -1.2379, lon: 116.8529 },
  { nama: 'Manado', lat: 1.4748, lon: 124.8421 },
  { nama: 'Jayapura', lat: -2.5337, lon: 140.7181 },
];

export default function Terdekat() {
  const [posisi, setPosisi] = useState(null); // { lat, lon, label }
  const [kapal, setKapal] = useState('');     // id jenis kapal, '' = semua
  const [mencari, setMencari] = useState(false);
  const [galat, setGalat] = useState('');

  const semuaKapal = useFetch('/api/kapal');
  const daftarKapal = semuaKapal.data?.data ?? [];

  // Ambil lokasi pengguna dari GPS / jaringan (browser akan meminta izin)
  const pakaiLokasiSaya = () => {
    if (!navigator.geolocation) {
      setGalat('Browser ini tidak mendukung lokasi. Pilih kota di bawah.');
      return;
    }
    setMencari(true);
    setGalat('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPosisi({ lat: pos.coords.latitude, lon: pos.coords.longitude, label: 'Lokasi saya' });
        setMencari(false);
      },
      () => {
        setGalat('Lokasi tidak bisa diambil (izin ditolak atau sinyal lemah). Pilih kota di bawah.');
        setMencari(false);
      },
      { timeout: 10000 },
    );
  };

  const pilihKota = (e) => {
    const k = KOTA.find((x) => x.nama === e.target.value);
    if (k) {
      setGalat('');
      setPosisi({ lat: k.lat, lon: k.lon, label: k.nama });
    }
  };

  const kotaTerpilih = KOTA.some((k) => k.nama === posisi?.label) ? posisi.label : '';
  const namaKapal = daftarKapal.find((k) => k.id === kapal)?.nama;

  return (
    <div className="page">
      <PageHead kicker="Fitur · 03" judul="Terdekat" />

      <div className="lokasi">
        <button className="btn" onClick={pakaiLokasiSaya} disabled={mencari}>
          {mencari ? 'Mencari lokasi…' : 'Gunakan lokasi saya'}
        </button>
        <select value={kotaTerpilih} onChange={pilihKota} aria-label="Pilih kota">
          <option value="">atau pilih kota…</option>
          {KOTA.map((k) => (
            <option key={k.nama} value={k.nama}>
              {k.nama}
            </option>
          ))}
        </select>
        {galat && <p className="muted small">{galat}</p>}
        {posisi && (
          <div className="lokasi-info">
            {posisi.label} · {formatLat(posisi.lat)} {formatLon(posisi.lon)}
          </div>
        )}
      </div>

      <section className="block">
        <h2 className="block-title">
          <span>Cari jenis kapal</span>
        </h2>
        <div className="chips">
          <button className={kapal === '' ? 'chip on' : 'chip'} onClick={() => setKapal('')}>
            Semua
          </button>
          {daftarKapal.map((k) => (
            <button key={k.id} className={kapal === k.id ? 'chip on' : 'chip'} onClick={() => setKapal(k.id)}>
              {k.nama.replace(/^Kapal /, '')}
            </button>
          ))}
        </div>
      </section>

      {posisi ? (
        <Hasil lat={posisi.lat} lon={posisi.lon} kapal={kapal} namaKapal={namaKapal} daftarKapal={daftarKapal} />
      ) : (
        <Empty judul="Tentukan lokasimu dulu">
          Tekan "Gunakan lokasi saya" atau pilih kota, lalu pilih jenis kapal yang kamu cari.
        </Empty>
      )}
    </div>
  );
}

// Dipisah jadi komponen sendiri supaya fetch baru dijalankan setelah lokasi diketahui
function Hasil({ lat, lon, kapal, namaKapal, daftarKapal }) {
  const params = new URLSearchParams({ lat: lat.toFixed(4), lon: lon.toFixed(4), limit: '5' });
  if (kapal) params.set('kapal', kapal);
  const { data, loading, error, muatUlang } = useFetch(`/api/pelabuhan/terdekat?${params}`);

  const hasil = data?.data ?? [];
  const km = (n) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  // Nama jenis kapal yang biasa singgah di pelabuhan ini
  const kapalDi = (p) =>
    daftarKapal
      .filter((k) => p.kapalUmum?.includes(k.id))
      .map((k) => k.nama.replace(/^Kapal /, ''))
      .join(', ');

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox pesan={error} onCobaLagi={muatUlang} />;
  if (hasil.length === 0) {
    return <Empty judul="Tidak ada hasil">Belum ada pelabuhan yang tercatat disinggahi jenis kapal ini.</Empty>;
  }

  return (
    <>
      <div className="pick">
        <span className="mono small">{namaKapal ? `${namaKapal.toUpperCase()} TERDEKAT` : 'PELABUHAN TERDEKAT'}</span>
        <b>{hasil[0].nama}</b>
        <span>
          {km(hasil[0].jarakKm)} km dari lokasimu · {hasil[0].kota}
        </span>
      </div>

      <ul className="rows">
        {hasil.map((p, i) => (
          <li key={p.id}>
            <Link to={`/pelabuhan/${p.id}`} className="row">
              <span className="row-num mono">{pad2(i + 1)}</span>
              <span className="row-main">
                <span className="row-title">{p.nama}</span>
                <span className="row-sub">
                  {p.kota} · {kapalDi(p)}
                </span>
              </span>
              <span className="jarak">
                {km(p.jarakKm)}
                <small>km</small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="muted small">Jarak garis lurus, bukan rute pelayaran.</p>
    </>
  );
}