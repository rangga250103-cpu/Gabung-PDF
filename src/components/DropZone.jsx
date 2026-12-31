import { useRef, useState } from 'react';
import { FileUp, Plus } from 'lucide-react';

export default function DropZone({
  onFilesSelected,
  compact = false,
  disabled = false,
  multiple = true,
  title = 'Seret & lepas file PDF di sini',
  subtitle = 'atau klik untuk memilih beberapa file PDF dari perangkat Anda',
  ctaLabel = 'Pilih File PDF',
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    onFilesSelected(files);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;
    handleFiles(e.dataTransfer?.files);
  };

  const handleChange = (e) => {
    handleFiles(e.target.files);
    e.target.value = '';
  };

  return (
    <div
      className={`dropzone ${compact ? 'dropzone--compact' : ''} ${
        isDragging ? 'dropzone--active' : ''
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => !disabled && inputRef.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      aria-label="Unggah file PDF"
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple={multiple}
        onChange={handleChange}
        className="sr-only"
        disabled={disabled}
      />

      {compact ? (
        <div className="dropzone-compact-inner">
          <Plus size={18} />
          <span>Tambah atau seret file PDF ke sini</span>
        </div>
      ) : (
        <div className="dropzone-inner">
          <div className="dropzone-icon">
            <FileUp size={32} strokeWidth={1.8} />
          </div>
          <h2 className="dropzone-title">{title}</h2>
          <p className="dropzone-subtitle">{subtitle}</p>
          <span className="btn btn-primary dropzone-cta">{ctaLabel}</span>
        </div>
      )}
    </div>
  );
}
