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

const MAX_RAW_BYTES = 25 * 1024 * 1024;
const MAX_FAST_PATH_BYTES = 900 * 1024;
const MAX_DATA_URL_LENGTH = 1_800_000;

function readFileAsDataUrl(file: File): Promise<string> {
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
    reader.readAsDataURL(file);
  });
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
          'تعذر فتح هذه الصورة في المتصفح. جرّب صورة بصيغة PNG أو JPG أو WEBP أو GIF أو SVG.'
        )
      );
    };
    img.src = objectUrl;
  });
}

export async function readAndOptimizeImageFile(file: File): Promise<string> {
  if (file.size > MAX_RAW_BYTES) {
    throw new Error('حجم ملف الصورة كبير جداً (الحد الأقصى 25 ميجابايت).');
  }

  const mime = (file.type || '').toLowerCase().trim();
  const ext = (file.name.split('.').pop() || '').toLowerCase().trim();

  if (mime && !mime.startsWith('image/') && !KNOWN_IMAGE_EXTENSIONS.has(ext)) {
    throw new Error('يرجى اختيار ملف صورة صالح.');
  }

  // Fast path: small standard PNG/JPG/WEBP can be returned directly without re-encoding
  if (file.size <= MAX_FAST_PATH_BYTES && DIRECT_IMAGE_TYPES.has(mime)) {
    const rawDataUrl = await readFileAsDataUrl(file);
    if (
      /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(rawDataUrl) &&
      rawDataUrl.length <= MAX_DATA_URL_LENGTH
    ) {
      return rawDataUrl.replace(/\s+/g, '');
    }
  }

  // Universal canvas normalization & adaptive compression:
  // converts AVIF, GIF, SVG, BMP, ICO, JFIF, unknown MIME types, or large photos cleanly.
  const img = await loadFileIntoImage(file);
  const srcWidth = img.naturalWidth > 0 ? img.naturalWidth : 512;
  const srcHeight = img.naturalHeight > 0 ? img.naturalHeight : 512;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر معالجة الصورة في المتصفح.');
  }

  const dimensionCaps = [1440, 1024, 720, 480];
  const qualitySteps = [0.88, 0.76, 0.62, 0.48];
  const formats: Array<'image/webp' | 'image/jpeg'> = ['image/webp', 'image/jpeg'];

  for (const maxDim of dimensionCaps) {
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
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    for (const format of formats) {
      for (const quality of qualitySteps) {
        const candidate = canvas.toDataURL(format, quality);
        if (
          /^data:image\/(png|jpeg|webp);base64,/i.test(candidate) &&
          candidate.length <= MAX_DATA_URL_LENGTH
        ) {
          return candidate;
        }
      }
    }
  }

  throw new Error('تعذر ضغط الصورة لتناسب الحد المسموح. يرجى اختيار صورة أصغر.');
}
