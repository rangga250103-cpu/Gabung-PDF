import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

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
 * Parse a 1-based page range expression (e.g., "1-3, 5") into sorted/ordered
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

/**
 * Render the first page of a PDF buffer into a PNG data URL thumbnail.
 * Returns null if rendering fails so the UI can fall back to an icon.
 */
async function renderFirstPageThumbnail(arrayBuffer) {
  try {
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer.slice(0) });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);

    const targetWidth = 140;
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = targetWidth / baseViewport.width;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    await page.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/png');
    await pdf.destroy();
    return dataUrl;
  } catch {
    return null;
  }
}

/**
 * Read a File object, validate it as a PDF, count its pages, and generate a thumbnail.
 */
export async function inspectPdfFile(file) {
  const arrayBuffer = await file.arrayBuffer();

  let pageCount = 0;
  try {
    const pdfDoc = await PDFDocument.load(arrayBuffer, {
      ignoreEncryption: false,
    });
    pageCount = pdfDoc.getPageCount();
  } catch (err) {
    const message = err?.message || '';
    if (message.toLowerCase().includes('encrypted')) {
      throw new Error(
        `File "${file.name}" terenkripsi / dilindungi kata sandi dan tidak dapat digabung.`
      );
    }
    throw new Error(
      `File "${file.name}" bukan PDF yang valid atau file rusak.`
    );
  }

  if (pageCount === 0) {
    throw new Error(`File "${file.name}" tidak memiliki halaman.`);
  }

  const thumbnail = await renderFirstPageThumbnail(arrayBuffer);

  return {
    id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
    file,
    name: file.name,
    size: file.size,
    pageCount,
    pageRange: '',
    thumbnail,
    arrayBuffer,
  };
}

/**
 * Merge an ordered list of inspected PDF items into a single PDF Uint8Array.
 */
export async function mergePdfFiles(items, onProgress) {
  const mergedPdf = await PDFDocument.create();
  let totalCopiedPages = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const { indices, error } = parsePageRanges(item.pageRange, item.pageCount);
    if (error) {
      throw new Error(`Error pada "${item.name}": ${error}`);
    }
    if (indices.length === 0) continue;

    const srcDoc = await PDFDocument.load(item.arrayBuffer);
    const copiedPages = await mergedPdf.copyPages(srcDoc, indices);
    for (const page of copiedPages) {
      mergedPdf.addPage(page);
    }

    totalCopiedPages += copiedPages.length;
    if (onProgress) {
      onProgress(Math.round(((i + 1) / items.length) * 100));
    }
  }

  if (totalCopiedPages === 0) {
    throw new Error('Tidak ada halaman yang dipilih untuk digabungkan.');
  }

  const bytes = await mergedPdf.save();
  return { bytes, totalPages: totalCopiedPages };
}
