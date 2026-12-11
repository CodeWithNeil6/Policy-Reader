import io
from unittest.mock import patch

import fitz
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.main import app
from app.services.ocr_service import preprocess_image_for_ocr
from tests.test_processing_and_extraction import (
    USER_A_ID,
    USER_B_ID,
    _act_as,
    _make_token,
    _seed_doc,
    proc_env,  # noqa: F401
)


def _make_text_image_bytes(fmt: str = "PNG", size=(800, 200), blank: bool = False, exif_rotate: bool = False) -> bytes:
    img = Image.new("RGB", size, color="white")
    if not blank:
        draw = ImageDraw.Draw(img)
        draw.text((40, 60), "Clause 8.1: Security Deposit INR 4,50,000 due 01 Jan 2027.", fill="black")
    buf = io.BytesIO()
    if exif_rotate:
        exif = Image.Exif()
        exif[0x0112] = 6  # Rotate 90 CW
        img.save(buf, format=fmt, exif=exif.tobytes())
    else:
        img.save(buf, format=fmt)
    return buf.getvalue()


def _make_scanned_pdf(pages: list[bytes | str]) -> bytes:
    """Build a PDF where str entries are digital text pages and bytes entries are embedded PNG scan pages."""
    doc = fitz.open()
    for item in pages:
        page = doc.new_page()
        if isinstance(item, str):
            if item:
                page.insert_text((72, 72), item)
        else:
            page.insert_image(fitz.Rect(36, 36, 540, 240), stream=item)
    buf = io.BytesIO()
    doc.save(buf)
    doc.close()
    return buf.getvalue()


def test_scanned_pdf_and_mixed_pdf_ocr(proc_env):
    _act_as(USER_A_ID, proc_env)
    client = TestClient(app)
    token = _make_token(USER_A_ID)

    scan_img = _make_text_image_bytes("PNG")
    # Mixed PDF: Page 1 digital text, Page 2 scanned image, Page 3 blank
    mixed_pdf = _make_scanned_pdf([
        "Section 1: Digital Lease Agreement between Lessor and Lessee.",
        scan_img,
        "",
    ])
    doc_id = _seed_doc(proc_env, USER_A_ID, "mixed_lease.pdf", "application/pdf", mixed_pdf)

    ocr_calls = {"count": 0}

    def fake_data(*_args, **_kwargs):
        ocr_calls["count"] += 1
        return {
            "text": ["Clause", "8.1:", "Security", "Deposit", "INR", "4,50,000", "01", "Jan", "2027"],
            "conf": ["92", "89", "95", "91", "94", "88", "90", "91", "93"],
        }

    with (
        patch("app.services.ocr_service._resolve_tesseract_cmd", return_value="tesseract"),
        patch("pytesseract.image_to_data", side_effect=fake_data),
        patch("pytesseract.image_to_string", return_value="Clause 8.1: Security Deposit INR 4,50,000 due 01 Jan 2027."),
    ):
        res = client.post(f"/api/v1/documents/{doc_id}/process", headers={"Authorization": f"Bearer {token}"})

    assert res.status_code == 200
    assert res.json()["overall_status"] == "completed_with_warnings"
    assert res.json()["total_pages"] == 3
    assert res.json()["processed_pages"] == 2
    # Page 1 digital text did NOT trigger OCR; Page 2 ran OCR; Page 3 blank was skipped before Tesseract!
    assert ocr_calls["count"] == 1

    content = client.get(f"/api/v1/documents/{doc_id}/content", headers={"Authorization": f"Bearer {token}"}).json()
    assert [p["page_number"] for p in content["pages"]] == [1, 2, 3]
    assert content["pages"][0]["extraction_method"] == "digital_pdf"
    assert content["pages"][0]["ocr_confidence"] is None
    assert content["pages"][1]["extraction_method"] == "ocr"
    assert content["pages"][1]["ocr_confidence"] > 85.0
    assert "INR 4,50,000" in content["pages"][1]["raw_text"]
    assert content["pages"][2]["is_unreadable"] is True


def test_multipage_scanned_pdf_and_low_confidence_warning(proc_env):
    _act_as(USER_A_ID, proc_env)
    client = TestClient(app)
    token = _make_token(USER_A_ID)

    scan1 = _make_text_image_bytes("PNG")
    scan2 = _make_text_image_bytes("PNG")
    scanned_pdf = _make_scanned_pdf([scan1, scan2])
    doc_id = _seed_doc(proc_env, USER_A_ID, "scanned_2pages.pdf", "application/pdf", scanned_pdf)

    with (
        patch("app.services.ocr_service._resolve_tesseract_cmd", return_value="tesseract"),
        patch("pytesseract.image_to_data", return_value={"text": ["blurry", "text"], "conf": ["34", "38"]}),
        patch("pytesseract.image_to_string", return_value="blurry text"),
    ):
        res = client.post(f"/api/v1/documents/{doc_id}/process", headers={"Authorization": f"Bearer {token}"})

    assert res.status_code == 200
    assert res.json()["overall_status"] == "completed_with_warnings"
    content = client.get(f"/api/v1/documents/{doc_id}/content", headers={"Authorization": f"Bearer {token}"}).json()
    assert content["pages"][0]["ocr_confidence"] == 36.0
    assert content["pages"][0]["is_unreadable"] is True
    assert "Low OCR confidence" in content["pages"][0]["unreadable_reason"]


def test_image_preprocessing_blank_rotated_lowres_and_corrupted(proc_env):
    _act_as(USER_A_ID, proc_env)
    client = TestClient(app)
    token = _make_token(USER_A_ID)

    # Low-resolution image gets upscaled cleanly by preprocess_image_for_ocr
    low_res_img = Image.new("RGB", (300, 100), color="white")
    ImageDraw.Draw(low_res_img).text((10, 20), "Test", fill="black")
    processed, is_blank = preprocess_image_for_ocr(low_res_img)
    assert is_blank is False
    assert processed.size == (600, 200)

    # Rotated EXIF JPEG
    rot_bytes = _make_text_image_bytes("JPEG", size=(600, 200), exif_rotate=True)
    d_rot = _seed_doc(proc_env, USER_A_ID, "rotated.jpg", "image/jpeg", rot_bytes)
    with (
        patch("app.services.ocr_service._resolve_tesseract_cmd", return_value="tesseract"),
        patch("pytesseract.image_to_data", return_value={"text": ["Clause"], "conf": ["88"]}),
        patch("pytesseract.image_to_string", return_value="Clause"),
    ):
        r_rot = client.post(f"/api/v1/documents/{d_rot}/process", headers={"Authorization": f"Bearer {token}"})
    assert r_rot.status_code == 200
    assert r_rot.json()["overall_status"] == "completed"

    # Blank PNG -> completed_with_warnings, 0 processed pages
    blank_bytes = _make_text_image_bytes("PNG", blank=True)
    d_blank = _seed_doc(proc_env, USER_A_ID, "blank.png", "image/png", blank_bytes)
    with patch("app.services.ocr_service._resolve_tesseract_cmd", return_value="tesseract"):
        r_blank = client.post(f"/api/v1/documents/{d_blank}/process", headers={"Authorization": f"Bearer {token}"})
    assert r_blank.status_code == 200
    assert r_blank.json()["overall_status"] == "completed_with_warnings"
    assert r_blank.json()["processed_pages"] == 0

    # Corrupted image -> 422 and job marked failed
    d_bad = _seed_doc(proc_env, USER_A_ID, "corrupt.png", "image/png", b"NOT_A_VALID_PNG")
    with patch("app.services.ocr_service._resolve_tesseract_cmd", return_value="tesseract"):
        r_bad = client.post(f"/api/v1/documents/{d_bad}/process", headers={"Authorization": f"Bearer {token}"})
    assert r_bad.status_code == 422
    assert proc_env["documents"][d_bad]["status"] == "failed"


def test_missing_tesseract_executable_and_safe_retry(proc_env):
    _act_as(USER_A_ID, proc_env)
    client = TestClient(app)
    token = _make_token(USER_A_ID)

    img_bytes = _make_text_image_bytes("PNG")
    doc_id = _seed_doc(proc_env, USER_A_ID, "scan.png", "image/png", img_bytes)

    # Missing Tesseract executable -> 503 and job marked failed
    with (
        patch("shutil.which", return_value=None),
        patch("os.path.isfile", return_value=False),
    ):
        res_503 = client.post(f"/api/v1/documents/{doc_id}/process", headers={"Authorization": f"Bearer {token}"})
    assert res_503.status_code == 503
    assert proc_env["documents"][doc_id]["status"] == "failed"

    # Safe retry once Tesseract is available -> succeeds with retry_count == 1
    with (
        patch("app.services.ocr_service._resolve_tesseract_cmd", return_value="tesseract"),
        patch("pytesseract.image_to_data", return_value={"text": ["Valid"], "conf": ["95"]}),
        patch("pytesseract.image_to_string", return_value="Valid"),
    ):
        res_ok = client.post(f"/api/v1/documents/{doc_id}/process", headers={"Authorization": f"Bearer {token}"})
    assert res_ok.status_code == 200
    assert res_ok.json()["retry_count"] == 1
    assert res_ok.json()["overall_status"] == "completed"


def test_ocr_cross_user_isolation(proc_env):
    img_bytes = _make_text_image_bytes("WEBP")
    doc_a = _seed_doc(proc_env, USER_A_ID, "private.webp", "image/webp", img_bytes)

    _act_as(USER_B_ID, proc_env)
    token_b = _make_token(USER_B_ID)
    client = TestClient(app)
    assert client.post(f"/api/v1/documents/{doc_a}/process", headers={"Authorization": f"Bearer {token_b}"}).status_code == 404
    assert client.get(f"/api/v1/documents/{doc_a}/content", headers={"Authorization": f"Bearer {token_b}"}).status_code == 404
