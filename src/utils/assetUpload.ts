export const MAX_RESUME_BYTES = 650_000; // ~650 KB PDF (~867 KB base64, safely under Firestore 1 MiB cap)
export const MAX_IMAGE_INPUT_BYTES = 10_000_000; // Accept up to 10 MB raw photo before client-side resize
export const MAX_COMPRESSED_IMAGE_DATA_URL_LEN = 320_000;

export interface PreparedUploadAsset {
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  dataUrl: string;
  sizeBytes: number;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function estimateDataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return 0;
  }
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function validatePdfFileMeta(fileName: string, mimeType: string, sizeBytes: number): string | null {
  const lowerName = fileName.trim().toLowerCase();
  const isPdfMime = mimeType === 'application/pdf' || mimeType === '';
  if (!lowerName.endsWith('.pdf') && mimeType !== 'application/pdf') {
    return 'Please select a valid PDF file (.pdf).';
  }
  if (!isPdfMime && !lowerName.endsWith('.pdf')) {
    return 'Only PDF documents are supported for resume uploads.';
  }
  if (sizeBytes <= 0) {
    return 'The selected PDF file is empty.';
  }
  if (sizeBytes > MAX_RESUME_BYTES) {
    return `Resume PDF must be under ${formatFileSize(MAX_RESUME_BYTES)} for instant Firebase cloud sync (selected: ${formatFileSize(sizeBytes)}).`;
  }
  return null;
}

export function validateImageFileMeta(fileName: string, mimeType: string, sizeBytes: number): string | null {
  const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/jpg']);
  const lowerName = fileName.trim().toLowerCase();
  const hasAllowedExt = /\.(jpe?g|png|webp)$/.test(lowerName);
  if (!allowedMimes.has(mimeType) && !hasAllowedExt) {
    return 'Please select a JPG, PNG, or WebP image.';
  }
  if (sizeBytes <= 0) {
    return 'The selected image file is empty.';
  }
  if (sizeBytes > MAX_IMAGE_INPUT_BYTES) {
    return 'Image file must be under 10 MB.';
  }
  return null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file contents.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Selected file is not a readable image.'));
    img.src = src;
  });
}

export async function compressProfileImage(file: File): Promise<PreparedUploadAsset> {
  const validationError = validateImageFileMeta(file.name, file.type, file.size);
  if (validationError) {
    throw new Error(validationError);
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const maxDimension = 512;
  const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is unavailable in this browser.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let quality = 0.85;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > MAX_COMPRESSED_IMAGE_DATA_URL_LEN && quality > 0.4) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  if (dataUrl.length > MAX_COMPRESSED_IMAGE_DATA_URL_LEN) {
    throw new Error('Could not compress image small enough for cloud sync. Try a smaller photo.');
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'profile-photo';
  return {
    fileName: `${baseName.slice(0, 140)}.jpg`,
    mimeType: 'image/jpeg',
    dataUrl,
    sizeBytes: Math.max(1, estimateDataUrlByteSize(dataUrl)),
  };
}

export async function prepareResumePdfUpload(file: File): Promise<PreparedUploadAsset> {
  const validationError = validatePdfFileMeta(file.name, file.type, file.size);
  if (validationError) {
    throw new Error(validationError);
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const normalizedDataUrl = rawDataUrl.startsWith('data:application/pdf;base64,')
    ? rawDataUrl
    : `data:application/pdf;base64,${rawDataUrl.slice(rawDataUrl.indexOf(',') + 1)}`;

  if (normalizedDataUrl.length > 920_000) {
    throw new Error('Resume PDF exceeds the maximum cloud document size (650 KB).');
  }

  const cleanName = file.name.trim().slice(0, 160) || 'Resume.pdf';
  return {
    fileName: cleanName.toLowerCase().endsWith('.pdf') ? cleanName : `${cleanName}.pdf`,
    mimeType: 'application/pdf',
    dataUrl: normalizedDataUrl,
    sizeBytes: Math.max(1, Math.min(700_000, file.size || estimateDataUrlByteSize(normalizedDataUrl))),
  };
}

export function dataUrlToBlobUrl(dataUrl: string): string | null {
  if (typeof window === 'undefined' || !dataUrl.startsWith('data:')) {
    return null;
  }
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(5, commaIdx);
    const mimeType = header.split(';')[0] || 'application/octet-stream';
    const binary = window.atob(dataUrl.slice(commaIdx + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
