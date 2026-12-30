/**
 * Format byte count into a human-readable string (B, KB, MB).
 */
export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Parse a 1-based page range expression (e.g., "1-3, 5") into
 * 0-based page indices. Empty input selects all pages.
 */
export function parsePageRanges(rangeStr, totalPages) {
  const trimmed = (rangeStr || '').trim();
  if (!trimmed) {
    return {
      indices: Array.from({ length: totalPages }, (_, i) => i),
      error: null,
    };
  }

  const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) {
    return {
      indices: Array.from({ length: totalPages }, (_, i) => i),
      error: null,
    };
  }

  const indices = [];
  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        return {
          indices: [],
          error: `Halaman harus antara 1 dan ${totalPages}`,
        };
      }
      if (start > end) {
        return {
          indices: [],
          error: `Rentang tidak valid: ${start}-${end}`,
        };
      }
      for (let p = start; p <= end; p++) {
        indices.push(p - 1);
      }
      continue;
    }

    if (/^\d+$/.test(part)) {
      const page = Number(part);
      if (page < 1 || page > totalPages) {
        return {
          indices: [],
          error: `Halaman ${page} di luar batas (1-${totalPages})`,
        };
      }
      indices.push(page - 1);
      continue;
    }

    return {
      indices: [],
      error: `Format tidak valid: "${part}" (contoh: 1-3, 5)`,
    };
  }

  return { indices, error: null };
}
