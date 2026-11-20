import { CROP_PADDING, CROP_SIZE, JPEG_QUALITY } from "../config";

// Polígonos MediaPipe Face Mesh enviados no mesmo referencial do JPEG.
const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365,
  379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162,
  21, 54, 103, 67, 109];
const LEFT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const RIGHT_EYE = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398];
const LEFT_CHEEK = [50, 101, 118, 117, 123, 147, 187, 205, 206, 203, 36, 142, 126, 209];
const RIGHT_CHEEK = [280, 330, 347, 346, 352, 376, 411, 425, 426, 423, 266, 371, 355, 429];

// Canvas fora da tela: copia o VÍDEO (limpo), nunca o canvas da malha, senão o
// desenho colorido contaminaria a análise do Python.
const off = document.createElement("canvas");
off.width = off.height = CROP_SIZE;
const ctx = off.getContext("2d");

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

/** Recorta o rosto com margem configurada (aceita <video> ou <canvas>). */
export function cropFace(video, landmarks, jpegQuality = JPEG_QUALITY) {
  const vw = video.videoWidth || video.width;
  const vh = video.videoHeight || video.height;
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  for (const p of landmarks) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const faceSide = Math.max((maxX - minX) * vw, (maxY - minY) * vh);
  const side = Math.min(faceSide * (1 + 2 * CROP_PADDING), vw, vh);
  const sx = clamp(((minX + maxX) / 2) * vw - side / 2, 0, Math.max(0, vw - side));
  const sy = clamp(((minY + maxY) / 2) * vh - side / 2, 0, Math.max(0, vh - side));

  ctx.drawImage(video, sx, sy, side, side, 0, 0, CROP_SIZE, CROP_SIZE);
  const polygon = (indices) => indices.map(i => {
    const p = landmarks[i];
    return [Math.max(0, Math.min(CROP_SIZE - 1, (p.x * vw - sx) / side * CROP_SIZE)),
      Math.max(0, Math.min(CROP_SIZE - 1, (p.y * vh - sy) / side * CROP_SIZE))];
  });
  const oval = polygon(FACE_OVAL);
  const faceLeft = Math.min(...oval.map(p => p[0])), faceRight = Math.max(...oval.map(p => p[0]));
  const faceTop = Math.min(...oval.map(p => p[1])), faceBottom = Math.max(...oval.map(p => p[1]));
  const midY = (faceTop + faceBottom) * 0.52, band = (faceBottom - faceTop) * 0.22;
  const earBand = (x0, x1) => [[x0, midY - band], [x1, midY - band], [x1, midY + band], [x0, midY + band]];
  const chin = oval[FACE_OVAL.indexOf(152)];
  const faceWidthCrop = faceRight - faceLeft;
  const neck = [[chin[0] - faceWidthCrop * 0.18, chin[1]], [chin[0] + faceWidthCrop * 0.18, chin[1]],
    [chin[0] + faceWidthCrop * 0.30, CROP_SIZE - 1], [chin[0] - faceWidthCrop * 0.30, CROP_SIZE - 1]];
  const bounded = (poly) => poly.map(([x, y]) => [Math.max(0, Math.min(CROP_SIZE - 1, x)),
    Math.max(0, Math.min(CROP_SIZE - 1, y))]);
  return {
    image: off.toDataURL("image/jpeg", jpegQuality), face_px: Math.round(faceSide),
    image_size: CROP_SIZE, scene_rect: [sx / vw, sy / vh, side / vw, side / vh],
    landmarks: {
      face_oval: oval, left_eye: polygon(LEFT_EYE), right_eye: polygon(RIGHT_EYE),
      cheeks: [polygon(LEFT_CHEEK), polygon(RIGHT_CHEEK)],
      ears: [bounded(earBand(faceLeft - faceWidthCrop * 0.16, faceLeft + faceWidthCrop * 0.04)),
        bounded(earBand(faceRight - faceWidthCrop * 0.04, faceRight + faceWidthCrop * 0.16))],
      neck: bounded(neck),
    },
  };
}
