import { CheckCircle2, Download, Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { formatFileSize } from '../utils/pageRange';

export default function MergeResult({
  result,
  title = 'PDF Berhasil Diproses!',
}) {
  const [showPreview, setShowPreview] = useState(true);

  if (!result) return null;

  const savedBytes =
    result.originalSize && result.originalSize > result.size
      ? result.originalSize - result.size
      : 0;
  const savedPercent =
    savedBytes > 0
      ? Math.round((savedBytes / result.originalSize) * 100)
      : 0;

  return (
    <section className="result-card" aria-live="polite">
      <div className="result-header">
        <div className="result-title-group">
          <div className="result-badge">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <h3 className="result-title">{title}</h3>
            <p className="result-meta">
              {result.filename} • {result.totalPages} halaman •{' '}
              {formatFileSize(result.size)}
              {savedPercent > 0 && (
                <span className="result-saving-badge">
                  Hemat {savedPercent}% (dari {formatFileSize(result.originalSize)})
                </span>
              )}
              {result.fallbackToLossless && (
                <span className="result-note">
                  {' '}
                  • Sudah optimal (mode lossless digunakan agar ukuran tidak membesar)
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="result-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowPreview((prev) => !prev)}
          >
            {showPreview ? <EyeOff size={16} /> : <Eye size={16} />}
            <span>{showPreview ? 'Sembunyikan Pratinjau' : 'Lihat Pratinjau'}</span>
          </button>
          <a
            href={result.url}
            download={result.filename}
            className="btn btn-success"
          >
            <Download size={16} />
            <span>Unduh PDF</span>
          </a>
        </div>
      </div>

      {showPreview && (
        <div className="result-preview">
          <iframe
            src={result.url}
            title="Pratinjau PDF Gabungan"
            className="result-iframe"
          />
        </div>
      )}
    </section>
  );
}
