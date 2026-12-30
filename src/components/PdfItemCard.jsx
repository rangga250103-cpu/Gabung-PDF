import { ArrowDown, ArrowUp, FileText, GripVertical, Trash2 } from 'lucide-react';
import { formatFileSize, parsePageRanges } from '../utils/pageRange';

export default function PdfItemCard({
  item,
  index,
  total,
  isDragging,
  isDragOver,
  onDragStart,
  onDragEnter,
  onDragOver,
  onDragEnd,
  onDrop,
  onMoveUp,
  onMoveDown,
  onRemove,
  onPageRangeChange,
}) {
  const { indices, error } = parsePageRanges(item.pageRange, item.pageCount);
  const selectedCount = error ? 0 : indices.length;

  return (
    <div
      className={`pdf-card ${isDragging ? 'pdf-card--dragging' : ''} ${
        isDragOver ? 'pdf-card--dragover' : ''
      }`}
      draggable
      onDragStart={(e) => onDragStart(e, index)}
      onDragEnter={(e) => onDragEnter(e, index)}
      onDragOver={(e) => onDragOver(e, index)}
      onDragEnd={onDragEnd}
      onDrop={(e) => onDrop(e, index)}
    >
      <div className="pdf-card-drag" title="Seret untuk mengubah urutan">
        <GripVertical size={18} />
      </div>

      <div className="pdf-card-order">{index + 1}</div>

      <div className="pdf-card-thumb">
        {item.thumbnail ? (
          <img src={item.thumbnail} alt={`Pratinjau ${item.name}`} />
        ) : (
          <FileText size={26} className="pdf-card-thumb-fallback" />
        )}
      </div>

      <div className="pdf-card-info">
        <div className="pdf-card-name" title={item.name}>
          {item.name}
        </div>
        <div className="pdf-card-meta">
          <span>{formatFileSize(item.size)}</span>
          <span>•</span>
          <span>{item.pageCount} halaman</span>
          {item.pageRange.trim() && !error && (
            <>
              <span>•</span>
              <span className="pdf-card-selected-badge">
                {selectedCount} dipilih
              </span>
            </>
          )}
        </div>

        <div className="pdf-card-range">
          <label htmlFor={`range-${item.id}`} className="pdf-card-range-label">
            Halaman:
          </label>
          <input
            id={`range-${item.id}`}
            type="text"
            className={`pdf-card-range-input ${error ? 'input-error' : ''}`}
            placeholder={`Semua (1-${item.pageCount})`}
            value={item.pageRange}
            onChange={(e) => onPageRangeChange(item.id, e.target.value)}
          />
          {error && <span className="pdf-card-range-error">{error}</span>}
        </div>
      </div>

      <div className="pdf-card-actions">
        <button
          type="button"
          className="icon-btn"
          onClick={() => onMoveUp(index)}
          disabled={index === 0}
          title="Pindah ke atas"
          aria-label={`Pindah ${item.name} ke atas`}
        >
          <ArrowUp size={16} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => onMoveDown(index)}
          disabled={index === total - 1}
          title="Pindah ke bawah"
          aria-label={`Pindah ${item.name} ke bawah`}
        >
          <ArrowDown size={16} />
        </button>
        <button
          type="button"
          className="icon-btn icon-btn--danger"
          onClick={() => onRemove(item.id)}
          title="Hapus file"
          aria-label={`Hapus ${item.name}`}
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
}
