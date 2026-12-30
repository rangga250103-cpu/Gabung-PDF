import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parsePageRanges } from './pageRange';
import { getCompressionPreset } from './compressionPresets';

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
    await loadingTask.destroy();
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

function canvasToJpegBuffer(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal mengonversi halaman ke gambar JPEG.'));
          return;
        }
        blob.arrayBuffer().then(resolve, reject);
      },
      'image/jpeg',
      quality
    );
  });
}

async function reencodePdfWithJpeg(rawBytes, scale, quality, onProgress) {
  const loadingTask = pdfjsLib.getDocument({ data: rawBytes.slice(0) });
  const srcPdf = await loadingTask.promise;
  const outPdf = await PDFDocument.create();

  try {
    const numPages = srcPdf.numPages;
    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await srcPdf.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const renderViewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(renderViewport.width));
      canvas.height = Math.max(1, Math.round(renderViewport.height));

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context tidak tersedia.');
      }

      // Fill white background so transparent PDFs don't render black in JPEG
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport: renderViewport }).promise;
      const jpgBuffer = await canvasToJpegBuffer(canvas, quality);
      const jpgImage = await outPdf.embedJpg(jpgBuffer);

      const outPage = outPdf.addPage([baseViewport.width, baseViewport.height]);
      outPage.drawImage(jpgImage, {
        x: 0,
        y: 0,
        width: baseViewport.width,
        height: baseViewport.height,
      });

      // Release canvas memory promptly
      canvas.width = 0;
      canvas.height = 0;

      if (onProgress) {
        onProgress(25 + Math.round((pageNum / numPages) * 70));
      }
    }
  } finally {
    try {
      await srcPdf.cleanup?.();
      await loadingTask.destroy?.();
    } catch {
      // Ignore cleanup errors
    }
  }

  const compressedBytes = await outPdf.save({
    useObjectStreams: true,
    addDefaultPage: false,
    updateFieldAppearances: false,
  });

  if (onProgress) onProgress(100);
  return compressedBytes;
}

/**
 * Merge an ordered list of inspected PDF items and apply the selected compression preset.
 */
export async function mergePdfFiles(
  items,
  onProgress,
  compressionId = 'lossless'
) {
  const preset = getCompressionPreset(compressionId);
  const isLossless = !preset.scale || !preset.quality;
  const mergeWeight = isLossless ? 95 : 25;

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
      onProgress(Math.round(((i + 1) / items.length) * mergeWeight));
    }
  }

  if (totalCopiedPages === 0) {
    throw new Error('Tidak ada halaman yang dipilih untuk digabungkan.');
  }

  const rawBytes = await mergedPdf.save({
    useObjectStreams: true,
    addDefaultPage: false,
    updateFieldAppearances: false,
  });

  if (isLossless) {
    if (onProgress) onProgress(100);
    return { bytes: rawBytes, totalPages: totalCopiedPages, fallbackToLossless: false };
  }

  const compressedBytes = await reencodePdfWithJpeg(
    rawBytes,
    preset.scale,
    preset.quality,
    onProgress
  );

  // Never return a larger file than the lossless output
  if (compressedBytes.length >= rawBytes.length) {
    return { bytes: rawBytes, totalPages: totalCopiedPages, fallbackToLossless: true };
  }

  return { bytes: compressedBytes, totalPages: totalCopiedPages, fallbackToLossless: false };
}
