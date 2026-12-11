const DIRECT_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const KNOWN_IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'jpe',
  'jfif',
  'webp',
  'gif',
  'avif',
  'bmp',
  'ico',
  'svg',
  'heic',
  'heif',
  'tif',
  'tiff',
]);

export type ImageUploadPreset = 'icon' | 'banner' | 'receipt';

const MAX_RAW_BYTES = 25 * 1024 * 1024;

interface PresetConfig {
  fastPathBytes: number;
  dimensionCaps: number[];
  maxDataUrlLength: number;
  qualitySteps: number[];
}

const PRESET_CONFIGS: Record<ImageUploadPreset, PresetConfig> = {
  icon: {
    fastPathBytes: 140 * 1024,
    dimensionCaps: [512, 360],
    maxDataUrlLength: 280_000,
    qualitySteps: [0.85, 0.72, 0.56],
  },
  banner: {
    fastPathBytes: 240 * 1024,
    dimensionCaps: [1280, 960, 720],
    maxDataUrlLength: 680_000,
    qualitySteps: [0.85, 0.72, 0.58],
  },
  receipt: {
    fastPathBytes: 280 * 1024,
    dimensionCaps: [1280, 960, 720],
    maxDataUrlLength: 850_000,
    qualitySteps: [0.84, 0.7, 0.56],
  },
};

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('تعذر قراءة ملف الصورة.'));
      }
    };
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.readAsDataURL(blob);
  });
}

async function encodeCanvasAsync(
  canvas: HTMLCanvasElement,
  format: 'image/webp' | 'image/jpeg',
  quality: number
): Promise<string | null> {
  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((result) => resolve(result), format, quality);
      } catch {
        resolve(null);
      }
    });
    if (blob && blob.type === format) {
      return readBlobAsDataUrl(blob);
    }
  }
  const fallback = canvas.toDataURL(format, quality);
  if (fallback.startsWith(`data:${format};base64,`)) {
    return fallback;
  }
  return null;
}

function loadFileIntoImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          'تعذر فتح هذه الصورة في المتصفح. جرّب صورة بصيغة PNG أو JPG أو WEBP أو GIF.'
        )
      );
    };
    img.src = objectUrl;
  });
}

export async function readAndOptimizeImageFile(
  file: File,
  preset: ImageUploadPreset = 'icon'
): Promise<string> {
  if (file.size > MAX_RAW_BYTES) {
    throw new Error('حجم ملف الصورة كبير جداً (الحد الأقصى 25 ميجابايت).');
  }

  const mime = (file.type || '').toLowerCase().trim();
  const ext = (file.name.split('.').pop() || '').toLowerCase().trim();

  if (mime && !mime.startsWith('image/') && !KNOWN_IMAGE_EXTENSIONS.has(ext)) {
    throw new Error('يرجى اختيار ملف صورة صالح.');
  }

  const config = PRESET_CONFIGS[preset];

  // Fast path: small standard PNG/JPG/WEBP can be returned directly without re-encoding
  if (file.size <= config.fastPathBytes && DIRECT_IMAGE_TYPES.has(mime)) {
    const rawDataUrl = await readBlobAsDataUrl(file);
    if (
      /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(rawDataUrl) &&
      rawDataUrl.length <= config.maxDataUrlLength
    ) {
      return rawDataUrl.replace(/\s+/g, '');
    }
  }

  // Try fast hardware-resized ImageBitmap first when supported (dramatically reduces RAM on 12MP+ mobile photos)
  const firstCap = config.dimensionCaps[0];
  let bitmapSource: ImageBitmap | null = null;
  let imgFallback: HTMLImageElement | null = null;
  let srcWidth = 512;
  let srcHeight = 512;

  try {
    if (typeof createImageBitmap === 'function') {
      const probe = await createImageBitmap(file);
      srcWidth = probe.width || 512;
      srcHeight = probe.height || 512;
      if (srcWidth > firstCap || srcHeight > firstCap) {
        const ratio = Math.min(firstCap / srcWidth, firstCap / srcHeight);
        const rw = Math.max(1, Math.round(srcWidth * ratio));
        const rh = Math.max(1, Math.round(srcHeight * ratio));
        probe.close();
        bitmapSource = await createImageBitmap(file, {
          resizeWidth: rw,
          resizeHeight: rh,
          resizeQuality: 'medium',
        });
        srcWidth = bitmapSource.width;
        srcHeight = bitmapSource.height;
      } else {
        bitmapSource = probe;
      }
    }
  } catch {
    if (bitmapSource) {
      bitmapSource.close();
      bitmapSource = null;
    }
  }

  if (!bitmapSource) {
    imgFallback = await loadFileIntoImage(file);
    srcWidth = imgFallback.naturalWidth > 0 ? imgFallback.naturalWidth : 512;
    srcHeight = imgFallback.naturalHeight > 0 ? imgFallback.naturalHeight : 512;
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmapSource?.close();
    throw new Error('تعذر معالجة الصورة في المتصفح.');
  }

  const formats: Array<'image/webp' | 'image/jpeg'> = ['image/webp', 'image/jpeg'];

  try {
    for (const maxDim of config.dimensionCaps) {
      let targetWidth = srcWidth;
      let targetHeight = srcHeight;
      if (targetWidth > maxDim || targetHeight > maxDim) {
        const ratio = Math.min(maxDim / targetWidth, maxDim / targetHeight);
        targetWidth = Math.max(1, Math.round(targetWidth * ratio));
        targetHeight = Math.max(1, Math.round(targetHeight * ratio));
      }

      canvas.width = targetWidth;
      canvas.height = targetHeight;
      ctx.clearRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(bitmapSource ?? imgFallback!, 0, 0, targetWidth, targetHeight);

      await yieldToMainThread();

      for (const format of formats) {
        for (const quality of config.qualitySteps) {
          const candidate = await encodeCanvasAsync(canvas, format, quality);
          if (
            candidate &&
            /^data:image\/(png|jpeg|webp);base64,/i.test(candidate) &&
            candidate.length <= config.maxDataUrlLength
          ) {
            return candidate;
          }
        }
      }
    }
  } finally {
    bitmapSource?.close();
    canvas.width = 0;
    canvas.height = 0;
  }

  throw new Error('تعذر ضغط الصورة لتناسب الحد المسموح. يرجى اختيار صورة أصغر.');
}
