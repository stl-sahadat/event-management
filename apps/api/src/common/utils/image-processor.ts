// Module: Image Processor Utility
// Purpose: Sanitize user-uploaded photos via Sharp: strip EXIF/GPS metadata, auto-rotate, resize, convert to WebP/JPEG
// Key Features: EXIF GPS coordinate extraction for consent-gated separate storage, dimension bounding, memory safety

import sharp from "sharp";
import exifReader from "exif-reader";

export interface ProcessedImageResult {
  buffer: Buffer;
  format: "webp" | "jpeg";
  mimeType: "image/webp" | "image/jpeg";
  extension: ".webp" | ".jpg";
  width?: number;
  height?: number;
  gpsCoordinates: {
    latitude: number;
    longitude: number;
  } | null;
}

/**
 * Extracts GPS latitude/longitude from raw EXIF buffer if present.
 */
export function parseGpsFromExif(
  exifBuffer?: Buffer,
): { latitude: number; longitude: number } | null {
  if (!exifBuffer || exifBuffer.length === 0) return null;
  try {
    const parsed = exifReader(exifBuffer);
    const gps = (parsed as any)?.GPSInfo || (parsed as any)?.gps;
    if (!gps) return null;

    const latDms = gps.GPSLatitude;
    const latRef = (gps.GPSLatitudeRef || "N").toString().toUpperCase();
    const lngDms = gps.GPSLongitude;
    const lngRef = (gps.GPSLongitudeRef || "E").toString().toUpperCase();

    if (
      Array.isArray(latDms) &&
      Array.isArray(lngDms) &&
      latDms.length >= 3 &&
      lngDms.length >= 3
    ) {
      const lat =
        (Number(latDms[0]) +
          Number(latDms[1]) / 60 +
          Number(latDms[2]) / 3600) *
        (latRef === "S" ? -1 : 1);
      const lng =
        (Number(lngDms[0]) +
          Number(lngDms[1]) / 60 +
          Number(lngDms[2]) / 3600) *
        (lngRef === "W" ? -1 : 1);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return { latitude: lat, longitude: lng };
      }
    } else if (
      latDms !== undefined &&
      lngDms !== undefined &&
      Number.isFinite(Number(latDms)) &&
      Number.isFinite(Number(lngDms))
    ) {
      const lat = Number(latDms) * (latRef === "S" ? -1 : 1);
      const lng = Number(lngDms) * (lngRef === "W" ? -1 : 1);
      return { latitude: lat, longitude: lng };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Processes an input image buffer:
 * 1. Reads incoming EXIF to extract GPS (for consent-gated separate storage).
 * 2. Auto-rotates using EXIF orientation tag.
 * 3. Resizes down within 1920x1080 without enlargement.
 * 4. Converts to WebP or JPEG.
 * 5. Strips all EXIF, GPS, camera model, and identifying metadata.
 */
export async function processImageWithSharp(
  input: Buffer,
  targetFormat: "webp" | "jpeg" = "webp",
): Promise<ProcessedImageResult> {
  const meta = await sharp(input).metadata();
  const gpsCoordinates = parseGpsFromExif(meta.exif);

  let pipeline = sharp(input)
    .rotate() // auto-rotates by EXIF orientation
    .resize(1920, 1080, { fit: "inside", withoutEnlargement: true });

  let mimeType: "image/webp" | "image/jpeg";
  let extension: ".webp" | ".jpg";
  let format: "webp" | "jpeg";

  if (targetFormat === "jpeg") {
    pipeline = pipeline.jpeg({ quality: 85 });
    format = "jpeg";
    mimeType = "image/jpeg";
    extension = ".jpg";
  } else {
    pipeline = pipeline.webp({ quality: 85 });
    format = "webp";
    mimeType = "image/webp";
    extension = ".webp";
  }

  // Calling toBuffer() without withMetadata() / withExif() completely strips all EXIF/GPS
  const buffer = await pipeline.toBuffer();
  const outMeta = await sharp(buffer).metadata();

  return {
    buffer,
    format,
    mimeType,
    extension,
    width: outMeta.width,
    height: outMeta.height,
    gpsCoordinates,
  };
}
