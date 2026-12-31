import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownAZ,
  FileStack,
  FileText,
  Gauge,
  Loader2,
  Minimize2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import DropZone from './components/DropZone';
import PdfItemCard from './components/PdfItemCard';
import MergeResult from './components/MergeResult';
import { formatFileSize, parsePageRanges } from './utils/pageRange';
import { COMPRESSION_PRESETS } from './utils/compressionPresets';
import './App.css';

function buildOutputFilename(baseName, fallback) {
  const cleanBase = (baseName || '').trim() || fallback;
  return cleanBase.toLowerCase().endsWith('.pdf')
    ? cleanBase
    : `${cleanBase}.pdf`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState('merge');

  // --- Merge Tab State ---
  const [items, setItems] = useState([]);
  const [outputName, setOutputName] = useState('dokumen-gabungan');
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [mergeProgress, setMergeProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState(null);
  const [result, setResult] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const resultUrlRef = useRef(null);

  // --- Compress Tab State ---
  const [compressItem, setCompressItem] = useState(null);
  const [compressOutputName, setCompressOutputName] = useState('');
  const [compressionLevel, setCompressionLevel] = useState('lossless');
  const [isLoadingCompressFile, setIsLoadingCompressFile] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressProgress, setCompressProgress] = useState(0);
  const [compressError, setCompressError] = useState(null);
  const [compressResult, setCompressResult] = useState(null);
  const compressResultUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      if (compressResultUrlRef.current) {
        URL.revokeObjectURL(compressResultUrlRef.current);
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

  const clearPreviousCompressResult = () => {
    if (compressResultUrlRef.current) {
      URL.revokeObjectURL(compressResultUrlRef.current);
      compressResultUrlRef.current = null;
    }
    setCompressResult(null);
  };

  // --- Merge Tab Handlers ---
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
      const { bytes, totalPages } = await mergePdfFiles(
        items,
        setMergeProgress,
        'lossless'
      );
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      resultUrlRef.current = url;

      setResult({
        url,
        filename: buildOutputFilename(outputName, 'dokumen-gabungan'),
        totalPages,
        size: blob.size,
      });
    } catch (err) {
      setErrorMsg(err.message || 'Terjadi kesalahan saat menggabungkan PDF.');
    } finally {
      setIsMerging(false);
    }
  };

  // --- Compress Tab Handlers ---
  const handleCompressFileSelected = async (files) => {
    setCompressError(null);
    const pdfFile = files.find(
      (f) =>
        f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (!pdfFile) {
      setCompressError('Harap pilih file dengan format .pdf.');
      return;
    }

    setIsLoadingCompressFile(true);
    try {
      const { inspectPdfFile } = await import('./utils/pdfUtils');
      const inspected = await inspectPdfFile(pdfFile);
      clearPreviousCompressResult();
      setCompressItem(inspected);
      const base = inspected.name.replace(/\.pdf$/i, '');
      setCompressOutputName(`${base}-kompres`);
    } catch (err) {
      setCompressError(err.message || `Gagal membaca ${pdfFile.name}`);
    } finally {
      setIsLoadingCompressFile(false);
    }
  };

  const handleRemoveCompressItem = () => {
    clearPreviousCompressResult();
    setCompressItem(null);
    setCompressError(null);
  };

  const handleCompress = async () => {
    if (!compressItem) return;
    setCompressError(null);
    clearPreviousCompressResult();
    setIsCompressing(true);
    setCompressProgress(0);

    try {
      const { mergePdfFiles } = await import('./utils/pdfUtils');
      const { bytes, totalPages, fallbackToLossless } = await mergePdfFiles(
        [compressItem],
        setCompressProgress,
        compressionLevel
      );
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      compressResultUrlRef.current = url;

      setCompressResult({
        url,
        filename: buildOutputFilename(compressOutputName, 'dokumen-kompres'),
        totalPages,
        size: blob.size,
        originalSize: compressItem.size,
        compressionLevel,
        fallbackToLossless,
      });
    } catch (err) {
      setCompressError(err.message || 'Terjadi kesalahan saat mengompresi PDF.');
    } finally {
      setIsCompressing(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <div className="brand-logo">
            {activeTab === 'merge' ? (
              <FileStack size={24} />
            ) : (
              <Minimize2 size={24} />
            )}
          </div>
          <div>
            <h1 className="brand-title">
              {activeTab === 'merge' ? 'Gabung PDF' : 'Kompres PDF'}
            </h1>
            <p className="brand-subtitle">
              {activeTab === 'merge'
                ? 'Susun ulang, pilih halaman, dan gabungkan file PDF dengan cepat'
                : 'Perkecil ukuran file PDF dengan pilihan kualitas sesuai kebutuhan'}
            </p>
          </div>
        </div>

        <div className="privacy-pill" title="Semua proses berjalan di browser Anda">
          <ShieldCheck size={16} />
          <span>100% Lokal &amp; Privat</span>
        </div>
      </header>

      <nav className="tab-bar" aria-label="Pilih fitur PDF">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'merge' ? 'tab-btn--active' : ''}`}
          onClick={() => setActiveTab('merge')}
        >
          <FileStack size={17} />
          <span>Gabung PDF</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${
            activeTab === 'compress' ? 'tab-btn--active' : ''
          }`}
          onClick={() => setActiveTab('compress')}
        >
          <Minimize2 size={17} />
          <span>Kompres PDF</span>
        </button>
      </nav>

      <main className="app-main">
        {activeTab === 'merge' ? (
          <>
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
                          Gabung {items.length > 1 ? `${items.length} PDF` : 'PDF'}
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

            <MergeResult
              result={result}
              title="PDF Berhasil Digabungkan!"
            />
          </>
        ) : (
          <>
            {compressError && (
              <div className="alert alert-error" role="alert">
                <AlertCircle size={18} />
                <span>{compressError}</span>
              </div>
            )}

            {!compressItem ? (
              <DropZone
                multiple={false}
                onFilesSelected={handleCompressFileSelected}
                disabled={isLoadingCompressFile}
                title="Seret & lepas file PDF untuk dikompres"
                subtitle="atau klik untuk memilih 1 file PDF dari perangkat Anda"
                ctaLabel="Pilih File PDF"
              />
            ) : (
              <div className="workspace">
                <div className="pdf-card">
                  <div className="pdf-card-thumb">
                    {compressItem.thumbnail ? (
                      <img
                        src={compressItem.thumbnail}
                        alt={`Pratinjau ${compressItem.name}`}
                      />
                    ) : (
                      <FileText size={26} className="pdf-card-thumb-fallback" />
                    )}
                  </div>

                  <div className="pdf-card-info">
                    <div className="pdf-card-name" title={compressItem.name}>
                      {compressItem.name}
                    </div>
                    <div className="pdf-card-meta">
                      <span>{formatFileSize(compressItem.size)}</span>
                      <span>•</span>
                      <span>{compressItem.pageCount} halaman</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    onClick={handleRemoveCompressItem}
                    disabled={isCompressing}
                  >
                    <Trash2 size={15} />
                    <span>Ganti File</span>
                  </button>
                </div>

                <section
                  className="compression-panel"
                  aria-label="Pengaturan kompresi PDF"
                >
                  <div className="compression-header">
                    <Gauge size={17} />
                    <span>Pilih Tingkat Kompresi</span>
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
                            clearPreviousCompressResult();
                            setCompressionLevel(preset.id);
                          }}
                          disabled={isCompressing}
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
                    <label
                      htmlFor="compress-output-filename"
                      className="merge-label"
                    >
                      Nama file hasil
                    </label>
                    <div className="merge-input-wrap">
                      <input
                        id="compress-output-filename"
                        type="text"
                        className="merge-filename-input"
                        value={compressOutputName}
                        onChange={(e) => setCompressOutputName(e.target.value)}
                        placeholder="dokumen-kompres"
                        disabled={isCompressing}
                      />
                      <span className="merge-ext">.pdf</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary btn-lg merge-submit-btn"
                    onClick={handleCompress}
                    disabled={isCompressing || isLoadingCompressFile}
                  >
                    {isCompressing ? (
                      <>
                        <Loader2 size={18} className="spin" />
                        <span>Mengompresi... {compressProgress}%</span>
                      </>
                    ) : (
                      <>
                        <Minimize2 size={18} />
                        <span>Kompres PDF</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {isLoadingCompressFile && (
              <div className="loading-banner">
                <Loader2 size={18} className="spin" />
                <span>Membaca file PDF dan membuat pratinjau...</span>
              </div>
            )}

            <MergeResult
              result={compressResult}
              title="PDF Berhasil Dikompresi!"
            />
          </>
        )}
      </main>
    </div>
  );
}
