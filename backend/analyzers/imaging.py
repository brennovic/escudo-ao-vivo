"""Features globais e heatmaps forenses aproximados para recortes com contexto."""
from __future__ import annotations

import base64
import binascii
from typing import Any

import cv2
import numpy as np
from .config import SETTINGS

cv2.setNumThreads(1)  # menos oversubscription com conexões WebSocket concorrentes
SIZE = 256
FFT_SIZE = 128
MAX_IMAGE_BYTES = SETTINGS.max_image_bytes
MAX_INPUT_SIDE = 1024

# Matrizes e filtros invariantes são criados uma vez, não a cada frame.
_Y, _X = np.mgrid[:SIZE, :SIZE].astype(np.float32)
_FFT_HANN = np.outer(np.hanning(FFT_SIZE), np.hanning(FFT_SIZE)).astype(np.float32)
_FFT_Y, _FFT_X = np.mgrid[:FFT_SIZE, :FFT_SIZE].astype(np.float32)
_FFT_RADIUS = np.hypot(_FFT_X - FFT_SIZE // 2, _FFT_Y - FFT_SIZE // 2)
_FFT_RADIAL_BINS = np.minimum(_FFT_RADIUS.astype(np.int32), FFT_SIZE // 2 - 1)
_FFT_RADIAL_COUNTS = np.bincount(_FFT_RADIAL_BINS.ravel(), minlength=FFT_SIZE // 2)
_DILATE_KERNEL = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
_CHEEK_KERNEL = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31))
_SRM_FILTERS = (
    np.array([[0, 0, 0, 0, 0], [0, -1, 2, -1, 0], [0, 2, -4, 2, 0],
              [0, -1, 2, -1, 0], [0, 0, 0, 0, 0]], np.float32) / 4,
    np.array([[-1, 2, -2, 2, -1], [2, -6, 8, -6, 2], [-2, 8, -12, 8, -2],
              [2, -6, 8, -6, 2], [-1, 2, -2, 2, -1]], np.float32) / 12,
)
_FALLBACK_FACE = (((_X - 128) / 86) ** 2 + ((_Y - 128) / 112) ** 2 <= 1).astype(np.uint8)
HEATMAP_SIZE = SETTINGS.heatmap_grid_size
_HEAT_GRID = np.linspace(0, SIZE, HEATMAP_SIZE + 1, dtype=np.int32)


class FrameInputError(ValueError):
    """Entrada de frame inválida ou acima dos limites aceitos."""


def decode_data_url(data_url: str, expected_size: int | None = None) -> np.ndarray:
    """Decodifica sem reduzir a resolução enviada; valida limites antes do uso."""
    if not isinstance(data_url, str) or not data_url.startswith("data:image/") or "," not in data_url:
        raise FrameInputError("Campo image deve ser uma data URL de imagem")
    header, encoded = data_url.split(",", 1)
    if not any(kind in header.lower() for kind in ("image/jpeg", "image/png", "image/webp")):
        raise FrameInputError("Formato de imagem não suportado")
    if len(encoded) > (MAX_IMAGE_BYTES * 4 // 3 + 8):
        raise FrameInputError("Imagem excede o limite de tamanho")
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise FrameInputError("Base64 inválido") from exc
    if not raw or len(raw) > MAX_IMAGE_BYTES:
        raise FrameInputError("Imagem vazia ou acima do limite de tamanho")
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise FrameInputError("Imagem inválida")
    h, w = img.shape[:2]
    if h < 32 or w < 32 or h > MAX_INPUT_SIDE or w > MAX_INPUT_SIDE:
        raise FrameInputError("Dimensões da imagem fora do intervalo permitido")
    if expected_size is not None and (h != expected_size or w != expected_size):
        raise FrameInputError("Dimensões codificadas não correspondem a image_size")
    return img


def _landmark_mask(points: Any, size: int = SIZE) -> np.ndarray | None:
    """Cria máscara com landmarks recortados no limite do canvas."""
    if not isinstance(points, list) or len(points) < 8:
        return None
    try:
        pts = np.asarray(points, dtype=np.float32).reshape(-1, 2)
    except (TypeError, ValueError):
        return None
    if not np.isfinite(pts).all():
        return None
    pts = np.clip(pts, 0, size - 1)
    hull = cv2.convexHull(np.rint(pts).astype(np.int32))
    mask = np.zeros((size, size), np.uint8)
    cv2.fillConvexPoly(mask, hull, 1)
    return mask if cv2.countNonZero(mask) >= size * size * 0.04 else None


def _region_mask(points: Any, size: int = SIZE) -> np.ndarray | None:
    if not isinstance(points, list) or not points:
        return None
    if points and isinstance(points[0], list) and points[0] and isinstance(points[0][0], (list, tuple)):
        combined = np.zeros((size, size), np.uint8)
        for polygon in points:
            region = _region_mask(polygon, size)
            if region is not None:
                combined |= region
        return combined if cv2.countNonZero(combined) else None
    if len(points) < 3:
        return None
    try:
        pts = np.asarray(points, np.float32).reshape(-1, 2)
    except (TypeError, ValueError):
        return None
    if not np.isfinite(pts).all():
        return None
    pts = np.clip(pts, 0, size - 1)
    mask = np.zeros((size, size), np.uint8)
    cv2.fillConvexPoly(mask, cv2.convexHull(np.rint(pts).astype(np.int32)), 1)
    return mask


def _resize_landmarks(landmarks: dict[str, Any], width: int, height: int,
                      target_size: int) -> dict[str, Any]:
    """Reprojeta polígonos para o canvas quadrado usado por cada extrator."""
    output: dict[str, Any] = {}
    sx, sy = target_size / max(width, 1), target_size / max(height, 1)
    for key, value in landmarks.items():
        if not isinstance(value, list) or not value:
            continue
        nested = bool(isinstance(value[0], list) and value[0]
                      and isinstance(value[0][0], (list, tuple)))
        polygons = value if nested else [value]
        transformed = [[[float(p[0]) * sx, float(p[1]) * sy] for p in polygon] for polygon in polygons]
        output[key] = transformed if nested else transformed[0]
    return output


def to_gray(img: np.ndarray) -> np.ndarray:
    """Luminância BGR com NumPy para evitar conversões de cor caras em frames pequenos."""
    b, g, r = img[..., 0], img[..., 1], img[..., 2]
    gray = 0.114 * b.astype(np.float32) + 0.587 * g + 0.299 * r
    return np.clip(gray, 0, 255).astype(np.uint8)


def _lap_var(gray: np.ndarray, mask: np.ndarray) -> float:
    lap = cv2.Laplacian(gray, cv2.CV_32F, ksize=3)
    values = lap[mask > 0]
    return float(np.var(values)) if values.size else 0.0


def _masked_var(response: np.ndarray, mask: np.ndarray) -> float:
    values = response[mask > 0]
    return float(np.var(values)) if values.size else 0.0


def _srm_features(img: np.ndarray, face_mask: np.ndarray, outside_mask: np.ndarray) -> dict[str, float]:
    """Dois filtros SRM em verde e crominância R-B, com MAD por região."""
    result: dict[str, float] = {}
    # SRM em canais cromáticos B,G,R; o downsample reduz o custo em ~4x.
    small_img = cv2.resize(img, (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_AREA)
    small_face = cv2.resize(face_mask, (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_NEAREST)
    small_context = cv2.resize(outside_mask, (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_NEAREST)
    channels = (small_img[..., 1].astype(np.float32),
                small_img[..., 2].astype(np.float32) - small_img[..., 0].astype(np.float32))
    for ch_name, channel in zip(("g", "rb"), channels):
        for i, kernel in enumerate(_SRM_FILTERS):
            residual = cv2.filter2D(channel, cv2.CV_32F, kernel, borderType=cv2.BORDER_REFLECT)
            for region, mask in (("face", small_face), ("context", small_context)):
                sampled_residual = residual[::4, ::4]
                sampled_mask = mask[::4, ::4]
                values = sampled_residual[sampled_mask > 0]
                if values.size < 32:
                    scale = 0.0
                else:
                    median = np.median(values)
                    scale = float(np.median(np.abs(values - median)) * 1.4826)
                result[f"srm_{ch_name}_{i}_{region}"] = scale
    face_vals = [v for k, v in result.items() if k.endswith("_face")]
    context_vals = [v for k, v in result.items() if k.endswith("_context")]
    result["srm_face_median"] = float(np.median(face_vals))
    result["srm_context_median"] = float(np.median(context_vals))
    result["srm_face_context_delta"] = result["srm_face_median"] - result["srm_context_median"]
    return result


def _spectrum_features(gray: np.ndarray) -> dict[str, float]:
    """FFT Hann + perfil radial; registra a grade JPEG 8x8 separadamente."""
    small = cv2.resize(gray, (FFT_SIZE, FFT_SIZE), interpolation=cv2.INTER_AREA)
    centered = small.astype(np.float32) - float(np.mean(small))
    power = np.abs(np.fft.fftshift(np.fft.fft2(centered * _FFT_HANN))) ** 2
    radial_sum = np.bincount(_FFT_RADIAL_BINS.ravel(), weights=power.ravel(), minlength=FFT_SIZE // 2)
    profile = radial_sum / np.maximum(_FFT_RADIAL_COUNTS, 1)
    # JPEG 8x8 costuma deixar energia em frequências de grade; medimos essa energia
    # à parte e a retiramos do HF agregado para que não seja confundida com síntese.
    fx = np.fft.fftshift(np.fft.fftfreq(FFT_SIZE))
    fy = np.fft.fftshift(np.fft.fftfreq(FFT_SIZE))
    grid_x = np.minimum(np.abs(fx - 0.125), np.abs(fx + 0.125)) < 0.012
    grid_y = np.minimum(np.abs(fy - 0.125), np.abs(fy + 0.125)) < 0.012
    grid = np.logical_or(np.broadcast_to(grid_x, power.shape), np.broadcast_to(grid_y[:, None], power.shape))
    high = _FFT_RADIUS > FFT_SIZE * 0.18
    hf = float(power[high & ~grid].sum() / (power[~grid].sum() + 1e-8))
    grid_energy = float(power[grid & high].sum() / (power[high].sum() + 1e-8))
    # Perfil radial normalizado, compacto e fixo para treinamento e inferência.
    bins = np.array_split(profile, 16)
    result = {f"fft_radial_{i:02d}": float(np.mean(b)) for i, b in enumerate(bins)}
    result["fft_hf_ratio"] = hf
    result["jpeg_grid_energy"] = grid_energy
    return result


def _flow_features(previous_gray: np.ndarray, gray: np.ndarray, dt_s: float,
                   face_mask: np.ndarray) -> dict[str, float]:
    """Fluxo LK com transformação global estimada e removida; unidades px/s."""
    dt = max(float(dt_s), 1e-3)
    points = cv2.goodFeaturesToTrack(previous_gray, maxCorners=160, qualityLevel=0.01,
                                     minDistance=5, mask=(face_mask * 255), blockSize=7)
    if points is None or len(points) < 8:
        return {"flow_residual_px_s": 0.0, "flow_global_px_s": 0.0, "flow_valid": 0.0}
    moved, status, _ = cv2.calcOpticalFlowPyrLK(previous_gray, gray, points, None,
                                                 winSize=(15, 15), maxLevel=2)
    valid = status.ravel() == 1
    src, dst = points.reshape(-1, 2)[valid], moved.reshape(-1, 2)[valid]
    if len(src) < 8:
        return {"flow_residual_px_s": 0.0, "flow_global_px_s": 0.0, "flow_valid": 0.0}
    affine, inliers = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC,
                                                 ransacReprojThreshold=2.0)
    if affine is None:
        return {"flow_residual_px_s": 0.0, "flow_global_px_s": 0.0, "flow_valid": 0.0}
    predicted = cv2.transform(src.reshape(1, -1, 2), affine).reshape(-1, 2)
    residual = np.linalg.norm(dst - predicted, axis=1)
    global_disp = np.linalg.norm(dst - src, axis=1)
    return {"flow_residual_px_s": float(np.median(residual) / dt),
            "flow_global_px_s": float(np.median(global_disp) / dt), "flow_valid": float(len(src))}


def extract_features(img_bgr: np.ndarray, landmarks: dict[str, Any] | None = None,
                     previous_gray: np.ndarray | None = None, dt_s: float | None = None) -> tuple[dict[str, float], dict[str, Any]]:
    """Extrai features numéricas e qualidade; não aplica score nem limiares de fake."""
    source_h, source_w = img_bgr.shape[:2]
    img = cv2.resize(img_bgr, (SIZE, SIZE), interpolation=cv2.INTER_AREA) if img_bgr.shape[:2] != (SIZE, SIZE) else img_bgr
    gray = to_gray(img)
    lap_response = cv2.Laplacian(gray, cv2.CV_32F, ksize=3)
    lm = _resize_landmarks(landmarks, source_w, source_h, SIZE) if isinstance(landmarks, dict) else {}
    face_mask = _landmark_mask(lm.get("face_oval"))
    landmark_mask_used = face_mask is not None
    if face_mask is None:
        face_mask = _FALLBACK_FACE.copy()
    face_mask = cv2.erode(face_mask, _DILATE_KERNEL, iterations=1)
    outer = cv2.dilate(face_mask, _DILATE_KERNEL, iterations=2)
    boundary = (outer > 0) & (face_mask == 0)
    outside = (outer == 0).astype(np.uint8)
    inside = face_mask.astype(np.uint8)
    gradient_x = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gradient_y = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    gradient = cv2.magnitude(gradient_x, gradient_y)

    eye_mask = np.zeros((SIZE, SIZE), np.uint8)
    for key in ("left_eye", "right_eye"):
        region = _region_mask(lm.get(key))
        if region is not None:
            eye_mask |= region
    if cv2.countNonZero(eye_mask) < 10:
        # Sem landmarks oculares, feature explicitamente sinalizada como ausente.
        eye_var = 0.0
        eye_valid = 0.0
    else:
        eye_var = _masked_var(lap_response, eye_mask)
        eye_valid = 1.0
    cheeks = _region_mask(lm.get("cheeks"))
    cheeks_valid = cheeks is not None
    if cheeks is None:
        cheeks = cv2.erode(face_mask, _CHEEK_KERNEL, iterations=1)
        if cv2.countNonZero(eye_mask):
            cheeks[eye_mask > 0] = 0
    cheek_var = _masked_var(lap_response, cheeks)

    b, g, r = (img[..., i].astype(np.float32) for i in (0, 1, 2))
    chroma_1, chroma_2 = b - g, r - g
    face_select, context_select = inside > 0, outside > 0
    face_luma = float(np.mean(gray[face_select])) if face_select.any() else 0.0
    context_luma = float(np.mean(gray[context_select])) if context_select.any() else 0.0
    face_chroma = float((np.std(chroma_1[face_select]) + np.std(chroma_2[face_select])) / 2) if face_select.any() else 0.0
    context_chroma = float((np.std(chroma_1[context_select]) + np.std(chroma_2[context_select])) / 2) if context_select.any() else 0.0
    # Orelhas/pescoço só entram quando o cliente os fornece como polígonos.
    ears_mask = _region_mask(lm.get("ears"))
    neck_mask = _region_mask(lm.get("neck"))
    extra_regions = [r for r in (ears_mask, neck_mask) if r is not None]
    extra_mask = np.zeros((SIZE, SIZE), np.uint8)
    for region in extra_regions:
        extra_mask |= region
    extra_select = extra_mask > 0
    extra_luma = float(np.mean(gray[extra_select])) if extra_select.any() else 0.0
    extra_chroma = float((np.std(chroma_1[extra_select]) + np.std(chroma_2[extra_select])) / 2) if extra_select.any() else 0.0
    ears_select = ears_mask > 0 if ears_mask is not None else np.zeros((SIZE, SIZE), dtype=bool)
    neck_select = neck_mask > 0 if neck_mask is not None else np.zeros((SIZE, SIZE), dtype=bool)
    ears_luma = float(np.mean(gray[ears_select])) if ears_select.any() else 0.0
    neck_luma = float(np.mean(gray[neck_select])) if neck_select.any() else 0.0
    ears_chroma = float((np.std(chroma_1[ears_select]) + np.std(chroma_2[ears_select])) / 2) if ears_select.any() else 0.0
    neck_chroma = float((np.std(chroma_1[neck_select]) + np.std(chroma_2[neck_select])) / 2) if neck_select.any() else 0.0
    brightness = float(np.mean(gray))
    lap = _masked_var(lap_response, inside)
    occlusion_coverage = (float(np.count_nonzero((eye_mask > 0) & (gray < 8)) /
                                (cv2.countNonZero(eye_mask) + 1e-6)) if eye_valid else 0.0)

    features: dict[str, float] = {
        "face_laplacian_var": lap,
        "face_brightness": brightness,
        "face_contrast": float(np.std(gray[inside > 0])) if inside.any() else 0.0,
        "boundary_gradient_mean": float(np.mean(gradient[boundary])) if boundary.any() else 0.0,
        "face_gradient_mean": float(np.mean(gradient[inside > 0])) if inside.any() else 0.0,
        "eye_laplacian_var": eye_var,
        "cheek_laplacian_var": cheek_var,
        "eye_cheek_sharpness_ratio": eye_var / (cheek_var + 1e-6) if eye_valid else 0.0,
        "eye_feature_valid": eye_valid,
        "face_luma": face_luma,
        "context_luma": context_luma,
        "face_context_luma_delta": face_luma - context_luma,
        "face_chroma_std": face_chroma,
        "context_chroma_std": context_chroma,
        "face_context_chroma_delta": face_chroma - context_chroma,
        "ears_neck_luma": extra_luma,
        "face_ears_neck_luma_delta": face_luma - extra_luma if extra_select.any() else 0.0,
        "ears_neck_chroma": extra_chroma,
        "face_ears_neck_chroma_delta": face_chroma - extra_chroma if extra_select.any() else 0.0,
        "ears_neck_valid": float(bool(extra_select.any())),
        "ears_luma": ears_luma,
        "face_ears_luma_delta": face_luma - ears_luma if ears_select.any() else 0.0,
        "ears_chroma": ears_chroma,
        "face_ears_chroma_delta": face_chroma - ears_chroma if ears_select.any() else 0.0,
        "ears_valid": float(ears_select.any()),
        "neck_luma": neck_luma,
        "face_neck_luma_delta": face_luma - neck_luma if neck_select.any() else 0.0,
        "neck_chroma": neck_chroma,
        "face_neck_chroma_delta": face_chroma - neck_chroma if neck_select.any() else 0.0,
        "neck_valid": float(neck_select.any()),
        "occlusion_dark_eye_fraction": occlusion_coverage,
        "landmark_mask_used": float(landmark_mask_used),
    }
    features.update(_srm_features(img, inside, outside))
    features.update(_spectrum_features(gray))
    if previous_gray is not None and dt_s is not None:
        previous_small = cv2.resize(previous_gray, (SIZE, SIZE), interpolation=cv2.INTER_AREA) if previous_gray.shape[:2] != (SIZE, SIZE) else previous_gray
        features.update(_flow_features(previous_small, gray, dt_s, inside))
    else:
        features.update({"flow_residual_px_s": 0.0, "flow_global_px_s": 0.0, "flow_valid": 0.0})

    quality = {
        "blur": lap < SETTINGS.quality_blur_laplacian_min,
        "brightness": brightness < SETTINGS.quality_brightness_min or brightness > SETTINGS.quality_brightness_max,
        "face_mask_valid": bool(landmark_mask_used),
        "landmark_features_valid": bool(landmark_mask_used and eye_valid and cheeks_valid
                                         and ears_select.any() and neck_select.any()),
        "face_area_fraction": float(np.mean(inside > 0)),
        "occlusion_suspected": occlusion_coverage > SETTINGS.quality_occlusion_eye_fraction_max,
        "usable": (lap >= SETTINGS.quality_blur_laplacian_min
                   and SETTINGS.quality_brightness_min <= brightness <= SETTINGS.quality_brightness_max
                   and occlusion_coverage <= SETTINGS.quality_occlusion_eye_fraction_max
                   and bool(inside.any()) and landmark_mask_used),
        "thresholds_provisional": SETTINGS.quality_thresholds_provisional,
    }
    return features, quality


def face_metrics(img_bgr: np.ndarray, landmarks: dict[str, Any] | None = None) -> dict[str, float]:
    """Compatibilidade temporária: features completas, sem score heurístico."""
    return extract_features(img_bgr, landmarks)[0]


def extract_heatmap(img_bgr: np.ndarray, landmarks: dict[str, Any] | None = None,
                    previous_gray: np.ndarray | None = None,
                    segmentation: np.ndarray | None = None) -> dict[str, Any]:
    """Produz submapas por patch; escalas são provisórias até haver calibração espacial."""
    # A grade de 16 células é calculada em canvas compacto para manter a latência CPU.
    # A captura 384 continua sendo validada e decodificada sem alteração antes deste passo.
    map_size = SIZE
    img = cv2.resize(img_bgr, (map_size, map_size), interpolation=cv2.INTER_AREA) if img_bgr.shape[:2] != (map_size, map_size) else img_bgr
    gray = to_gray(img).astype(np.float32)
    lm = _resize_landmarks(landmarks or {}, img_bgr.shape[1], img_bgr.shape[0], map_size)
    face = _landmark_mask(lm.get("face_oval"), map_size)
    if face is None:
        yy, xx = np.mgrid[:map_size, :map_size].astype(np.float32)
        center = map_size / 2
        face = (((xx - center) / (map_size * 0.336)) ** 2 + ((yy - center) / (map_size * 0.438)) ** 2 <= 1).astype(np.uint8)
    kernel_size = max(3, int(round(9 * map_size / SIZE)) | 1)
    dilation_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (kernel_size, kernel_size))
    dilated = cv2.dilate(face, dilation_kernel, iterations=2)
    boundary = (dilated > 0) & (face == 0)

    lap = cv2.Laplacian(gray, cv2.CV_32F, ksize=3)
    gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    grad = cv2.magnitude(gx, gy)
    # Resíduo de alta frequência com dois kernels SRM compactos já pré-computados.
    residuals = [np.abs(cv2.filter2D(gray, cv2.CV_32F, k, borderType=cv2.BORDER_REFLECT)) for k in _SRM_FILTERS]
    srm = (residuals[0] + residuals[1]) * 0.5
    bgr = img.astype(np.float32)
    chroma = np.std(bgr, axis=2)
    if previous_gray is not None:
        prev = cv2.resize(previous_gray, (map_size, map_size)).astype(np.float32)
        # Remove a translação dominante entre recortes antes de medir flicker residual.
        shift, _ = cv2.phaseCorrelate(prev, gray)
        warp = np.array([[1, 0, shift[0]], [0, 1, shift[1]]], dtype=np.float32)
        prev_aligned = cv2.warpAffine(prev, warp, (map_size, map_size), flags=cv2.INTER_LINEAR,
                                      borderMode=cv2.BORDER_REFLECT)
        temporal = np.abs(gray - prev_aligned)
    else:
        temporal = np.zeros_like(gray)

    # Cada célula resume seu patch; normalizações robustas evitam dependência de unidades absolutas.
    def cell_mean(array: np.ndarray) -> np.ndarray:
        # Reshape reduz a grade inteira em operações NumPy vetorizadas.
        patch = array.reshape(HEATMAP_SIZE, map_size // HEATMAP_SIZE,
                              HEATMAP_SIZE, map_size // HEATMAP_SIZE)
        return patch.mean(axis=(1, 3))

    lap_mean, lap_sq_mean = cell_mean(lap), cell_mean(lap * lap)
    grad_mean, gray_mean = cell_mean(grad), cell_mean(gray)
    gray_sq_mean, chroma_mean = cell_mean(gray * gray), cell_mean(chroma)
    chroma_sq_mean = cell_mean(chroma * chroma)
    boundary_count = cell_mean(boundary.astype(np.float32))
    boundary_grad = cell_mean(grad * boundary.astype(np.float32))
    raw = {
        "blur": 1.0 / (np.maximum(lap_sq_mean - lap_mean * lap_mean, 0.0) + 1.0),
        "seam": boundary_grad / np.maximum(boundary_count, 1e-4),
        # Baixa energia de textura junto com baixo contraste local marca suavização.
        "texture": 1.0 / (grad_mean + np.sqrt(np.maximum(gray_sq_mean - gray_mean * gray_mean, 0.0)) + 1.0),
        "srm_frequency": cell_mean(srm),
        "color_light": np.sqrt(np.maximum(chroma_sq_mean - chroma_mean * chroma_mean, 0.0))
                       + 0.25 * np.sqrt(np.maximum(gray_sq_mean - gray_mean * gray_mean, 0.0)),
        "temporal": cell_mean(temporal),
    }

    def robust_map(values: np.ndarray) -> np.ndarray:
        # Escore de desvio relativo; cena uniforme produz zeros, não células vermelhas artificiais.
        center = float(np.median(values))
        mad = float(np.median(np.abs(values - center))) * 1.4826
        if not np.isfinite(mad) or mad <= 1e-6:
            return np.zeros_like(values, dtype=np.float32)
        deviation = np.maximum(values - center, 0.0)
        return np.clip(deviation / (3.0 * mad), 0.0, 1.0).astype(np.float32)

    maps = {
        "blur": robust_map(raw["blur"]),
        "seam": robust_map(raw["seam"]),
        "texture": robust_map(raw["texture"]),
        "srm_frequency": robust_map(raw["srm_frequency"]),
        "color_light": robust_map(raw["color_light"]),
        "temporal": robust_map(raw["temporal"]),
    }
    # Um score heurístico atende à visualização até que haja máscaras anotadas e modelo calibrado.
    stack = np.stack(list(maps.values()))
    final = np.mean(stack, axis=0)
    final = cv2.GaussianBlur(final, (3, 3), 0.65)
    names = {"blur": "Borrão ou nitidez localizada", "seam": "Possível borda de emenda",
             "texture": "Textura local excessivamente lisa", "srm_frequency": "Ruído ou frequência diferente da vizinhança",
             "color_light": "Mudança local de cor ou iluminação", "temporal": "Variação entre frames"}
    regions: list[dict[str, Any]] = []
    ys, xs = np.where(face > 0)
    hair = np.zeros_like(face)
    if len(xs):
        pad = map_size / SIZE
        top = max(0, int(ys.min()) - int(44 * pad))
        hair[top:min(map_size, int(ys.min()) + int(12 * pad)),
             max(0, int(xs.min()) - int(12 * pad)):min(map_size, int(xs.max()) + int(13 * pad))] = 1
        hair[face > 0] = 0
    ears = _region_mask(lm.get("ears"), map_size)
    neck = _region_mask(lm.get("neck"), map_size)
    clothing = np.zeros_like(face)
    clothing[int(map_size * 0.70):, :] = 1
    clothing[(dilated > 0)] = 0
    region_specs = (("pele do rosto", face), ("contorno do rosto", boundary.astype(np.uint8)),
                    ("cabelo aproximado", hair), ("orelhas aproximadas", ears if ears is not None else np.zeros_like(face)),
                    ("pescoço aproximado", neck if neck is not None else np.zeros_like(face)),
                    ("roupa aproximada", clothing), ("fundo próximo", (dilated == 0).astype(np.uint8)))
    regions_source = "approx"
    if segmentation is not None:
        labels = cv2.resize(segmentation.astype(np.uint8), (map_size, map_size), interpolation=cv2.INTER_NEAREST)
        region_specs = (("fundo", (labels == 0).astype(np.uint8)), ("cabelo", (labels == 1).astype(np.uint8)),
                        ("pele do pescoço / corpo", (labels == 2).astype(np.uint8)),
                        ("pele do rosto", (labels == 3).astype(np.uint8)),
                        ("roupa", (labels == 4).astype(np.uint8)), ("outros", (labels == 5).astype(np.uint8)),
                        ("contorno do rosto", boundary.astype(np.uint8)))
        regions_source = "segmentation"
    for label, mask in region_specs:
        # Limita a explicação às células com amostras da região indicada.
        cell_mask = cv2.resize(mask, (HEATMAP_SIZE, HEATMAP_SIZE), interpolation=cv2.INTER_AREA) > 0
        if not cell_mask.any():
            continue
        scores = np.where(cell_mask, final, -1.0)
        index = np.unravel_index(int(np.argmax(scores)), scores.shape)
        if scores[index] >= SETTINGS.heatmap_reason_threshold:
            regions.append({"region": label, "reason": names[max(maps, key=lambda key: float(maps[key][index]))],
                            "score": round(float(scores[index]), 3), "cell": [int(index[1]), int(index[0])]})
    rounded = lambda m: np.round(np.clip(m, 0, 1), 2).tolist()
    return {"grid": rounded(final), "signals": {key: rounded(value) for key, value in maps.items()},
            "regions": regions, "size": HEATMAP_SIZE, "method": "heuristica_patch_provisoria",
            "regions_source": regions_source,
            "calibrated": False, "notice": "Mapa exploratório; suspeita não comprova manipulação."}


def optical_flow_instability(previous_gray: np.ndarray, current_bgr: np.ndarray) -> float:
    """Compatibilidade: dispersão do fluxo LK compensado, em px/s para dt=1 s."""
    gray = to_gray(cv2.resize(current_bgr, (SIZE, SIZE)))
    return _flow_features(previous_gray, gray, 1.0, _FALLBACK_FACE)["flow_residual_px_s"]
