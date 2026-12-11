import io
import re
from dataclasses import dataclass
from typing import List, Optional

from app.services.ocr_service import (
    OcrFailedError,
    OcrUnavailableError,
    run_ocr_on_image_bytes,
)


class ExtractionFailedError(Exception):
    """Raised when a document cannot be extracted (corrupted, encrypted, empty, bad encoding)."""


@dataclass(frozen=True)
class ExtractedPageData:
    page_number: int
    section_label: str
    heading: Optional[str]
    raw_text: str
    extraction_method: str
    ocr_confidence: Optional[float] = None
    is_unreadable: bool = False
    unreadable_reason: Optional[str] = None


@dataclass(frozen=True)
class ExtractionOutcome:
    status: str  # 'completed' | 'completed_with_warnings' | 'ocr_processing' | 'failed'
    page_count: int
    processed_pages: int
    pages: List[ExtractedPageData]
    message: str


def _normalize_text(raw: str) -> str:
    text = raw.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _extract_pdf(file_bytes: bytes) -> ExtractionOutcome:
    import fitz  # PyMuPDF

    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
    except Exception as exc:
        raise ExtractionFailedError(f"Corrupted or unreadable PDF file: {type(exc).__name__}")

    try:
        if doc.needs_pass:
            raise ExtractionFailedError(
                "PDF is password-protected and cannot be extracted without unlocking."
            )
        if doc.page_count == 0:
            raise ExtractionFailedError("PDF contains zero pages.")

        pages: List[ExtractedPageData] = []
        readable_count = 0
        warning_count = 0
        ocr_pages_used = 0

        for idx in range(doc.page_count):
            page = doc.load_page(idx)
            page_num = idx + 1
            raw = _normalize_text(page.get_text("text") or "")

            if raw and len(raw) >= 10:
                readable_count += 1
                first_line = raw.splitlines()[0][:100] if raw.splitlines() else None
                pages.append(
                    ExtractedPageData(
                        page_number=page_num,
                        section_label=f"PAGE {page_num}",
                        heading=first_line,
                        raw_text=raw,
                        extraction_method="digital_pdf",
                        ocr_confidence=None,
                        is_unreadable=False,
                    )
                )
            else:
                # Render scanned/image-only PDF page at ~144 DPI and run local Tesseract OCR
                ocr_pages_used += 1
                pix = page.get_pixmap(matrix=fitz.Matrix(2.0, 2.0), alpha=False)
                try:
                    png_bytes = pix.tobytes("png")
                finally:
                    pix = None

                ocr_res = run_ocr_on_image_bytes(png_bytes, "image/png")
                if ocr_res.is_blank or not ocr_res.text:
                    warning_count += 1
                    pages.append(
                        ExtractedPageData(
                            page_number=page_num,
                            section_label=f"PAGE {page_num} · BLANK / UNREADABLE",
                            heading=None,
                            raw_text="",
                            extraction_method="ocr",
                            ocr_confidence=ocr_res.confidence,
                            is_unreadable=True,
                            unreadable_reason="Page appears blank or contains no readable text after OCR.",
                        )
                    )
                elif ocr_res.is_low_confidence:
                    readable_count += 1
                    warning_count += 1
                    first_line = ocr_res.text.splitlines()[0][:100]
                    pages.append(
                        ExtractedPageData(
                            page_number=page_num,
                            section_label=f"PAGE {page_num} · LOW OCR CONFIDENCE",
                            heading=first_line,
                            raw_text=ocr_res.text,
                            extraction_method="ocr",
                            ocr_confidence=ocr_res.confidence,
                            is_unreadable=True,
                            unreadable_reason=(
                                f"Low OCR confidence ({ocr_res.confidence:.1f}%). "
                                "Manual review or clearer scan recommended."
                            ),
                        )
                    )
                else:
                    readable_count += 1
                    first_line = ocr_res.text.splitlines()[0][:100]
                    pages.append(
                        ExtractedPageData(
                            page_number=page_num,
                            section_label=f"PAGE {page_num} · OCR",
                            heading=first_line,
                            raw_text=ocr_res.text,
                            extraction_method="ocr",
                            ocr_confidence=ocr_res.confidence,
                            is_unreadable=False,
                        )
                    )

        if warning_count > 0:
            return ExtractionOutcome(
                status="completed_with_warnings",
                page_count=doc.page_count,
                processed_pages=readable_count,
                pages=pages,
                message=(
                    f"Processed {doc.page_count} PDF page(s) ({ocr_pages_used} via OCR). "
                    f"{warning_count} page(s) were blank or had low OCR confidence."
                ),
            )

        return ExtractionOutcome(
            status="completed",
            page_count=doc.page_count,
            processed_pages=readable_count,
            pages=pages,
            message=(
                f"Successfully extracted all {doc.page_count} PDF page(s)"
                + (f" ({ocr_pages_used} via OCR)." if ocr_pages_used > 0 else ".")
            ),
        )
    finally:
        doc.close()


def _extract_docx(file_bytes: bytes) -> ExtractionOutcome:
    import docx
    from docx.oxml.table import CT_Tbl
    from docx.oxml.text.paragraph import CT_P
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    try:
        document = docx.Document(io.BytesIO(file_bytes))
    except Exception as exc:
        raise ExtractionFailedError(f"Corrupted or invalid DOCX file: {type(exc).__name__}")

    blocks: List[str] = []
    for child in document.element.body.iterchildren():
        if isinstance(child, CT_P):
            para_text = Paragraph(child, document).text.strip()
            if para_text:
                blocks.append(para_text)
        elif isinstance(child, CT_Tbl):
            tbl = Table(child, document)
            table_lines: List[str] = []
            for row in tbl.rows:
                cells = [c.text.strip().replace("\n", " ") for c in row.cells]
                if any(cells):
                    table_lines.append(" | ".join(cells))
            if table_lines:
                blocks.append("\n".join(table_lines))

    normalized = _normalize_text("\n\n".join(blocks))
    if not normalized:
        raise ExtractionFailedError("DOCX document contains no extractable text or tables.")

    first_line = normalized.splitlines()[0][:100] if normalized.splitlines() else None
    return ExtractionOutcome(
        status="completed",
        page_count=1,
        processed_pages=1,
        pages=[
            ExtractedPageData(
                page_number=1,
                section_label="DOCX CONTENT",
                heading=first_line,
                raw_text=normalized,
                extraction_method="docx",
                is_unreadable=False,
            )
        ],
        message="Successfully extracted paragraphs and tables from DOCX document.",
    )


def _extract_txt(file_bytes: bytes) -> ExtractionOutcome:
    if b"\x00" in file_bytes:
        raise ExtractionFailedError("Invalid text file (binary NUL bytes detected).")
    try:
        decoded = file_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ExtractionFailedError(
            "Unsupported text encoding. Only valid UTF-8 (with or without BOM) is supported."
        )

    normalized = _normalize_text(decoded)
    if not normalized:
        raise ExtractionFailedError("Text file is empty or contains only whitespace.")

    first_line = normalized.splitlines()[0][:100] if normalized.splitlines() else None
    return ExtractionOutcome(
        status="completed",
        page_count=1,
        processed_pages=1,
        pages=[
            ExtractedPageData(
                page_number=1,
                section_label="PLAIN TEXT",
                heading=first_line,
                raw_text=normalized,
                extraction_method="plain_text",
                is_unreadable=False,
            )
        ],
        message="Successfully extracted UTF-8 plain text.",
    )


def _extract_image(file_bytes: bytes, mime_type: str) -> ExtractionOutcome:
    try:
        ocr_res = run_ocr_on_image_bytes(file_bytes, mime_type)
    except OcrUnavailableError:
        raise
    except OcrFailedError as exc:
        raise ExtractionFailedError(str(exc))

    if ocr_res.is_blank or not ocr_res.text:
        return ExtractionOutcome(
            status="completed_with_warnings",
            page_count=1,
            processed_pages=0,
            pages=[
                ExtractedPageData(
                    page_number=1,
                    section_label="IMAGE · BLANK / NO TEXT",
                    heading=None,
                    raw_text="",
                    extraction_method="ocr",
                    ocr_confidence=ocr_res.confidence,
                    is_unreadable=True,
                    unreadable_reason="Image appears blank or contains no readable text.",
                )
            ],
            message="Image processed via OCR, but no readable text was detected.",
        )

    if ocr_res.is_low_confidence:
        first_line = ocr_res.text.splitlines()[0][:100]
        return ExtractionOutcome(
            status="completed_with_warnings",
            page_count=1,
            processed_pages=1,
            pages=[
                ExtractedPageData(
                    page_number=1,
                    section_label="IMAGE OCR · LOW CONFIDENCE",
                    heading=first_line,
                    raw_text=ocr_res.text,
                    extraction_method="ocr",
                    ocr_confidence=ocr_res.confidence,
                    is_unreadable=True,
                    unreadable_reason=(
                        f"Low OCR confidence ({ocr_res.confidence:.1f}%). "
                        "Manual review or clearer image recommended."
                    ),
                )
            ],
            message=f"Image extracted via OCR with low confidence ({ocr_res.confidence:.1f}%).",
        )

    first_line = ocr_res.text.splitlines()[0][:100]
    return ExtractionOutcome(
        status="completed",
        page_count=1,
        processed_pages=1,
        pages=[
            ExtractedPageData(
                page_number=1,
                section_label="IMAGE OCR",
                heading=first_line,
                raw_text=ocr_res.text,
                extraction_method="ocr",
                ocr_confidence=ocr_res.confidence,
                is_unreadable=False,
            )
        ],
        message="Successfully extracted text from image via OCR.",
    )


def extract_document_text(mime_type: str, file_bytes: bytes) -> ExtractionOutcome:
    """Dispatch text extraction (and local Tesseract OCR when needed) by MIME type."""
    if mime_type in ("image/jpeg", "image/png", "image/webp"):
        return _extract_image(file_bytes, mime_type)

    if mime_type == "application/pdf":
        return _extract_pdf(file_bytes)

    if mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        return _extract_docx(file_bytes)

    if mime_type == "text/plain":
        return _extract_txt(file_bytes)

    raise ExtractionFailedError(f"Unsupported MIME type for extraction: {mime_type}")
