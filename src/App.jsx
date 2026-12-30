import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownAZ,
  FileStack,
  Gauge,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import DropZone from './components/DropZone';
import PdfItemCard from './components/PdfItemCard';
import MergeResult from './components/MergeResult';
import { parsePageRanges } from './utils/pageRange';
import { COMPRESSION_PRESETS } from './utils/compressionPresets';
import './App.css';

export default function App() {
  const [items, setItems] = useState([]);
  const [outputName, setOutputName] = useState('dokumen-gabungan');
  const [compressionLevel, setCompressionLevel] = useState('lossless');
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [mergeProgress, setMergeProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState(null);
  const [result, setResult] = useState(null);

  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const resultUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
      }
    };
  }, []);

  const clearPreviousResult = () => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
  };

  const handleFilesSelected = async (files) => {
    setErrorMsg(null);
    const pdfFiles = files.filter(
      (f) =>
        f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (pdfFiles.length === 0) {
      setErrorMsg('Harap pilih file dengan format .pdf.');
      return;
    }

    const skippedCount = files.length - pdfFiles.length;
    setIsLoadingFiles(true);

    const loaded = [];
    const errors = [];

    try {
      const { inspectPdfFile } = await import('./utils/pdfUtils');
      for (const file of pdfFiles) {
        try {
          const inspected = await inspectPdfFile(file);
          loaded.push(inspected);
        } catch (err) {
          errors.push(err.message || `Gagal membaca ${file.name}`);
        }
      }
    } catch {
      errors.push('Gagal memuat modul pembaca PDF. Silakan muat ulang halaman.');
    }

    if (loaded.length > 0) {
      clearPreviousResult();
      setItems((prev) => [...prev, ...loaded]);
    }

    if (skippedCount > 0) {
      errors.unshift(
        `${skippedCount} file non-PDF dilewati karena bukan format PDF.`
      );
    }

    if (errors.length > 0) {
      setErrorMsg(errors.join(' '));
    }

    setIsLoadingFiles(false);
  };

  const moveItem = (fromIndex, toIndex) => {
    if (toIndex < 0 || toIndex >= items.length || fromIndex === toIndex) return;
    clearPreviousResult();
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleRemove = (id) => {
    clearPreviousResult();
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearAll = () => {
    clearPreviousResult();
    setItems([]);
    setErrorMsg(null);
  };

  const handleSortAZ = () => {
    clearPreviousResult();
    setItems((prev) =>
      [...prev].sort((a, b) => a.name.localeCompare(b.name, 'id'))
    );
  };

  const handlePageRangeChange = (id, value) => {
    clearPreviousResult();
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, pageRange: value } : item))
    );
  };

  const handleDragStart = (e, index) => {
    setDragIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  };

  const handleDragEnter = (e, index) => {
    e.preventDefault();
    if (dragIndex !== null && dragIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragIndex !== null && dragIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e, dropIndex) => {
    e.preventDefault();
    if (dragIndex !== null && dragIndex !== dropIndex) {
      moveItem(dragIndex, dropIndex);
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const { totalSelectedPages, hasRangeError } = useMemo(() => {
    let total = 0;
    let invalid = false;
    for (const item of items) {
      const { indices, error } = parsePageRanges(item.pageRange, item.pageCount);
      if (error) {
        invalid = true;
      } else {
        total += indices.length;
      }
    }
    return { totalSelectedPages: total, hasRangeError: invalid };
  }, [items]);

  const handleMerge = async () => {
    if (items.length === 0 || hasRangeError) return;
    setErrorMsg(null);
    clearPreviousResult();
    setIsMerging(true);
    setMergeProgress(0);

    try {
      const { mergePdfFiles } = await import('./utils/pdfUtils');
      const { bytes, totalPages, fallbackToLossless } = await mergePdfFiles(
        items,
        setMergeProgress,
        compressionLevel
      );
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      resultUrlRef.current = url;

      const cleanBase = outputName.trim() || 'dokumen-gabungan';
      const filename = cleanBase.toLowerCase().endsWith('.pdf')
        ? cleanBase
        : `${cleanBase}.pdf`;

      const totalOriginalSize = items.reduce((sum, item) => sum + item.size, 0);

      setResult({
        url,
        filename,
        totalPages,
        size: blob.size,
        originalSize: totalOriginalSize,
        compressionLevel,
        fallbackToLossless,
      });
    } catch (err) {
      setErrorMsg(err.message || 'Terjadi kesalahan saat menggabungkan PDF.');
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <div className="brand-logo">
            <FileStack size={24} />
          </div>
          <div>
            <h1 className="brand-title">Gabung PDF</h1>
            <p className="brand-subtitle">
              Susun ulang, pilih halaman, dan gabungkan file PDF dengan cepat
            </p>
          </div>
        </div>

        <div className="privacy-pill" title="Semua proses berjalan di browser Anda">
          <ShieldCheck size={16} />
          <span>100% Lokal &amp; Privat</span>
        </div>
      </header>

      <main className="app-main">
        {errorMsg && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} />
            <span>{errorMsg}</span>
          </div>
        )}

        {items.length === 0 ? (
          <DropZone
            onFilesSelected={handleFilesSelected}
            disabled={isLoadingFiles}
          />
        ) : (
          <div className="workspace">
            <div className="toolbar">
              <div className="toolbar-summary">
                <strong>{items.length}</strong> file •{' '}
                <strong>{totalSelectedPages}</strong> total halaman dipilih
              </div>

              <div className="toolbar-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleSortAZ}
                  disabled={items.length < 2 || isMerging}
                >
                  <ArrowDownAZ size={15} />
                  <span>Urutkan A-Z</span>
                </button>
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-sm"
                  onClick={handleClearAll}
                  disabled={isMerging}
                >
                  <Trash2 size={15} />
                  <span>Hapus Semua</span>
                </button>
              </div>
            </div>

            <div className="pdf-list">
              {items.map((item, idx) => (
                <PdfItemCard
                  key={item.id}
                  item={item}
                  index={idx}
                  total={items.length}
                  isDragging={dragIndex === idx}
                  isDragOver={dragOverIndex === idx}
                  onDragStart={handleDragStart}
                  onDragEnter={handleDragEnter}
                  onDragOver={handleDragOver}
                  onDragEnd={handleDragEnd}
                  onDrop={handleDrop}
                  onMoveUp={(i) => moveItem(i, i - 1)}
                  onMoveDown={(i) => moveItem(i, i + 1)}
                  onRemove={handleRemove}
                  onPageRangeChange={handlePageRangeChange}
                />
              ))}
            </div>

            <DropZone
              compact
              onFilesSelected={handleFilesSelected}
              disabled={isLoadingFiles || isMerging}
            />

            <section className="compression-panel" aria-label="Pengaturan kompresi PDF">
              <div className="compression-header">
                <Gauge size={17} />
                <span>Tingkat Kompresi PDF</span>
              </div>
              <div className="compression-options">
                {COMPRESSION_PRESETS.map((preset) => {
                  const isActive = compressionLevel === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`compression-option ${
                        isActive ? 'compression-option--active' : ''
                      }`}
                      onClick={() => {
                        clearPreviousResult();
                        setCompressionLevel(preset.id);
                      }}
                      disabled={isMerging}
                      aria-pressed={isActive}
                    >
                      <div className="compression-option-top">
                        <span className="compression-option-title">
                          {preset.label}
                        </span>
                        <span
                          className={`compression-badge ${
                            preset.id === 'lossless'
                              ? 'compression-badge--recommended'
                              : ''
                          }`}
                        >
                          {preset.badge}
                        </span>
                      </div>
                      <p className="compression-option-desc">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="merge-bar">
              <div className="merge-filename-group">
                <label htmlFor="output-filename" className="merge-label">
                  Nama file hasil
                </label>
                <div className="merge-input-wrap">
                  <input
                    id="output-filename"
                    type="text"
                    className="merge-filename-input"
                    value={outputName}
                    onChange={(e) => setOutputName(e.target.value)}
                    placeholder="dokumen-gabungan"
                    disabled={isMerging}
                  />
                  <span className="merge-ext">.pdf</span>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-lg merge-submit-btn"
                onClick={handleMerge}
                disabled={
                  isMerging ||
                  isLoadingFiles ||
                  hasRangeError ||
                  totalSelectedPages === 0
                }
              >
                {isMerging ? (
                  <>
                    <Loader2 size={18} className="spin" />
                    <span>Menggabungkan... {mergeProgress}%</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={18} />
                    <span>
                      {items.length > 1
                        ? `Gabung & Kompres ${items.length} PDF`
                        : 'Kompres PDF'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {isLoadingFiles && (
          <div className="loading-banner">
            <Loader2 size={18} className="spin" />
            <span>Membaca file PDF dan membuat pratinjau...</span>
          </div>
        )}

        <MergeResult result={result} />
      </main>
    </div>
  );
}
