import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parsePageRanges } from './pageRange';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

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
