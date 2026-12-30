export const COMPRESSION_PRESETS = [
  {
    id: 'lossless',
    label: 'Kualitas Maksimal (99% Sama)',
    badge: 'Direkomendasikan',
    description:
      'Kompresi struktur PDF tanpa menurunkan kualitas teks & gambar. Teks tetap tajam dan bisa diseleksi.',
    scale: null,
    quality: null,
  },
  {
    id: 'balanced',
    label: 'Seimbang (Ukuran Lebih Kecil)',
    badge: '150 DPI',
    description:
      'Memperkecil gambar & halaman dengan kualitas tinggi (88%). Cocok untuk PDF scan/banyak gambar.',
    scale: 2.0,
    quality: 0.88,
  },
  {
    id: 'extreme',
    label: 'Ukuran Terkecil (Ekstrem)',
    badge: '100 DPI',
    description:
      'Kompresi maksimal (68%) untuk ukuran terkecil. Terjadi penurunan ketajaman teks & akurasi visual.',
    scale: 1.35,
    quality: 0.68,
  },
];

export function getCompressionPreset(id) {
  return (
    COMPRESSION_PRESETS.find((preset) => preset.id === id) ||
    COMPRESSION_PRESETS[0]
  );
}
