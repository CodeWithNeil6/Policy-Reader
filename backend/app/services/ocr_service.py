import io
import os
import re
import shutil
import tempfile
from dataclasses import dataclass
from typing import Optional

from PIL import Image, ImageFilter, ImageOps, ImageStat

from app.core.config import get_settings

MAX_IMAGE_PIXELS = 25_000_000
MAX_OCR_DIMENSION = 3500
MIN_UPSCALE_WIDTH = 1000

Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS


class OcrUnavailableError(Exception):
    """Raised when the Tesseract OCR executable is not installed or unreachable."""


class OcrFailedError(Exception):
    """Raised when an image is corrupted, unsupported, or OCR fails."""


@dataclass(frozen=True)
class OcrPageResult:
    text: str
    confidence: Optional[float]
    is_low_confidence: bool
    is_blank: bool


def _resolve_tesseract_cmd() -> str:
    settings = get_settings()
    if settings.tesseract_cmd:
        if os.path.isfile(settings.tesseract_cmd):
            return settings.tesseract_cmd
        raise OcrUnavailableError("Configured OCR engine executable was not found.")

    found = shutil.which("tesseract")
    if found:
        return found

    for candidate in (
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
    ):
        if os.path.isfile(candidate):
            return candidate

    raise OcrUnavailableError(
        "Tesseract OCR is not installed on the server. Install Tesseract OCR to process scanned PDFs and images."
    )


def _normalize_ocr_text(raw: str) -> str:
    text = raw.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _is_blank_image(gray: Image.Image) -> bool:
    stat = ImageStat.Stat(gray)
    return stat.stddev[0] < 1.5


def preprocess_image_for_ocr(image: Image.Image) -> tuple[Image.Image, bool]:
    """
    Prepare an image for Tesseract OCR without distorting legal text, numbers, or punctuation:
    - EXIF orientation transpose
    - Grayscale conversion
    - Blank/uniform image detection
    - Gentle median noise reduction + autocontrast
    - Controlled upscaling for low-resolution images
    """
    oriented = ImageOps.exif_transpose(image)
    gray = oriented.convert("L")

    if _is_blank_image(gray):
        return gray, True

    w, h = gray.size
    if w < MIN_UPSCALE_WIDTH and max(w, h) * 2 <= MAX_OCR_DIMENSION:
        gray = gray.resize((w * 2, h * 2), Image.Resampling.LANCZOS)
    elif max(w, h) > MAX_OCR_DIMENSION:
        scale = MAX_OCR_DIMENSION / float(max(w, h))
        gray = gray.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)

    denoised = gray.filter(ImageFilter.MedianFilter(size=3))
    enhanced = ImageOps.autocontrast(denoised, cutoff=1)
    return enhanced, False


def run_ocr_on_pil_image(image: Image.Image, language: Optional[str] = None) -> OcrPageResult:
    import pytesseract

    settings = get_settings()
    lang = language or settings.ocr_default_language
    tesseract_cmd = _resolve_tesseract_cmd()
    pytesseract.pytesseract.tesseract_cmd = tesseract_cmd

    processed, is_blank = preprocess_image_for_ocr(image)
    if is_blank:
        return OcrPageResult(text="", confidence=None, is_low_confidence=False, is_blank=True)

    # Attempt safe temporary-directory execution if needed and extract word confidences
    with tempfile.TemporaryDirectory(prefix="pr_ocr_") as _tmp_dir:
        try:
            data = pytesseract.image_to_data(
                processed,
                lang=lang,
                config="--psm 3",
                timeout=settings.ocr_timeout_seconds,
                output_type=pytesseract.Output.DICT,
            )
            raw_text = pytesseract.image_to_string(
                processed,
                lang=lang,
                config="--psm 3",
                timeout=settings.ocr_timeout_seconds,
            )
        except pytesseract.TesseractNotFoundError:
            raise OcrUnavailableError(
                "Tesseract OCR executable is not installed or unavailable on PATH."
            )
        except RuntimeError as exc:
            raise OcrFailedError(f"OCR processing timed out or failed: {type(exc).__name__}")
        except Exception as exc:
            raise OcrFailedError(f"OCR execution failed: {type(exc).__name__}")
        finally:
            processed.close()

    normalized = _normalize_ocr_text(raw_text or "")
    confs = []
    for c, word in zip(data.get("conf", []), data.get("text", [])):
        if str(word).strip():
            try:
                val = float(c)
                if val >= 0:
                    confs.append(val)
            except (TypeError, ValueError):
                continue

    mean_conf: Optional[float] = round(sum(confs) / len(confs), 2) if confs else None
    is_low = mean_conf is not None and mean_conf < settings.ocr_low_confidence_threshold

    if not normalized:
        return OcrPageResult(text="", confidence=mean_conf, is_low_confidence=is_low, is_blank=True)

    return OcrPageResult(
        text=normalized,
        confidence=mean_conf,
        is_low_confidence=is_low,
        is_blank=False,
    )


def run_ocr_on_image_bytes(file_bytes: bytes, mime_type: str) -> OcrPageResult:
    try:
        with Image.open(io.BytesIO(file_bytes)) as img:
            img.load()
            return run_ocr_on_pil_image(img)
    except (OcrUnavailableError, OcrFailedError):
        raise
    except Image.DecompressionBombError:
        raise OcrFailedError(f"Image ({mime_type}) exceeds safe pixel dimensions.")
    except Exception as exc:
        raise OcrFailedError(f"Corrupted or unreadable image ({mime_type}): {type(exc).__name__}")
