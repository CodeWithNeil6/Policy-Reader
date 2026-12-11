import re
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple


@dataclass(frozen=True)
class ClassificationResult:
    category: str
    confidence: str  # 'high' | 'medium' | 'low'
    purpose: str
    parties: List[Dict[str, str]]
    key_dates: List[str]
    monetary_values: List[str]
    language: str


@dataclass(frozen=True)
class DetectedSection:
    order_index: int
    page_number: int
    section_number: Optional[str]
    clause_number: Optional[str]
    heading: Optional[str]
    body_text: str
    extraction_method: str


@dataclass(frozen=True)
class StructuredChunk:
    chunk_index: int
    page_number: int
    section_order_index: int
    clause_number: Optional[str]
    content: str
    token_count: int


_CATEGORY_KEYWORDS: List[Tuple[str, List[str], str]] = [
    (
        "Rental Agreement",
        ["lease", "lessor", "lessee", "tenant", "landlord", "monthly rent", "security deposit", "lock-in", "premises"],
        "Governs property lease terms, rent, security deposit, and occupancy obligations.",
    ),
    (
        "Employment Contract",
        ["employer", "employee", "salary", "ctc", "probation", "notice period", "non-compete", "appointment", "resignation"],
        "Defines employment compensation, probation, notice period, confidentiality, and IP terms.",
    ),
    (
        "Loan Agreement",
        ["borrower", "lender", "principal", "interest rate", "emi", "repayment", "foreclosure", "collateral", "loan"],
        "Establishes loan principal, interest calculation, repayment schedule, fees, and default terms.",
    ),
    (
        "Insurance Policy",
        ["policyholder", "insurer", "premium", "sum insured", "deductible", "claim", "waiting period", "exclusions", "coverage"],
        "Specifies insurance coverage, premiums, waiting periods, exclusions, and claim procedures.",
    ),
    (
        "Privacy Policy",
        ["personal data", "cookies", "third-party", "data retention", "gdpr", "privacy policy", "consent", "data controller"],
        "Explains how personal data is collected, shared, retained, and deleted.",
    ),
    (
        "Terms & Conditions",
        ["terms of service", "terms and conditions", "acceptable use", "limitation of liability", "governing law", "account termination"],
        "Sets rules for using a service, liability limits, cancellation, and dispute resolution.",
    ),
    (
        "Land & Property",
        ["sale deed", "survey number", "survey no", "plot no", "vendor", "purchaser", "encumbrance", "conveyance", "sq. ft."],
        "Records property transfer, land identifiers, consideration price, and title covenants.",
    ),
    (
        "Service Agreement",
        ["service provider", "client", "deliverables", "statement of work", "milestone", "sla", "indemnity"],
        "Defines scope of services, deliverables, payment terms, and termination conditions.",
    ),
]


def classify_document_content(pages: List[dict]) -> ClassificationResult:
    full_text = "\n".join(p.get("raw_text", "") for p in pages if p.get("raw_text")).strip()
    lower = full_text.lower()

    # Language detection (basic script check)
    if re.search(r"[\u0900-\u097F]", full_text):
        language = "hi"
    elif re.search(r"[\u0A80-\u0AFF]", full_text):
        language = "gu"
    elif full_text:
        language = "en"
    else:
        language = "unknown"

    best_cat = "Other"
    best_score = 0
    best_purpose = "General legal or informational document."

    for cat, keywords, purpose in _CATEGORY_KEYWORDS:
        score = sum(1 for kw in keywords if kw in lower)
        if score > best_score:
            best_score = score
            best_cat = cat
            best_purpose = purpose

    if best_score >= 3:
        confidence = "high"
    elif best_score >= 2:
        confidence = "medium"
    else:
        confidence = "low"
        if best_score < 2:
            best_cat = "Other"
            best_purpose = "Document category could not be determined with high confidence; general review strategy applied."

    # Lightweight party extraction ("between X and Y")
    parties: List[Dict[str, str]] = []
    between_match = re.search(
        r"between\s+([A-Z][A-Za-z0-9\s.,&()-]{2,60}?)\s+(?:\([^)]+\)\s+)?and\s+([A-Z][A-Za-z0-9\s.,&()-]{2,60}?)(?:\s*\(|,|\n|\.)",
        full_text,
    )
    if between_match:
        parties.append({"role": "Party 1", "name": between_match.group(1).strip(), "source": "stated"})
        parties.append({"role": "Party 2", "name": between_match.group(2).strip(), "source": "stated"})

    # Extract key dates & monetary values
    dates = list(
        dict.fromkeys(
            re.findall(
                r"\b(?:\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/\d{2,4})\b",
                full_text,
            )
        )
    )[:10]
    money = list(
        dict.fromkeys(
            re.findall(
                r"(?:INR|Rs\.?|USD|\$|EUR|€)\s?[\d,]+(?:\.\d{1,2})?",
                full_text,
            )
        )
    )[:12]

    return ClassificationResult(
        category=best_cat,
        confidence=confidence,
        purpose=best_purpose,
        parties=parties,
        key_dates=dates,
        monetary_values=money,
        language=language,
    )


_CLAUSE_RE = re.compile(r"^(?:(\d+(?:\.\d+)+)|(?:Section|Clause|Article)\s+(\d+(?:\.\d+)*)|(\d+)\.)\s*(.*)$", re.IGNORECASE)


def detect_sections(pages: List[dict]) -> List[DetectedSection]:
    sections: List[DetectedSection] = []
    order_idx = 0
    current_section_num: Optional[str] = None

    for page in pages:
        page_num = int(page["page_number"])
        raw = (page.get("raw_text") or "").strip()
        method = page.get("extraction_method") or "digital_pdf"
        if not raw:
            continue

        paragraphs = [p.strip() for p in re.split(r"\n{2,}", raw) if p.strip()]
        for para in paragraphs:
            first_line = para.splitlines()[0].strip()
            match = _CLAUSE_RE.match(first_line)
            clause_num: Optional[str] = None
            heading: Optional[str] = None

            if match:
                sub_num, sec_num, top_num, rest = match.groups()
                if sub_num:
                    clause_num = sub_num
                    heading = rest[:100] if rest else None
                elif sec_num:
                    current_section_num = sec_num
                    clause_num = sec_num
                    heading = rest[:100] if rest else None
                elif top_num:
                    current_section_num = top_num
                    clause_num = top_num
                    heading = rest[:100] if rest else None
            elif len(first_line) <= 90 and first_line.isupper():
                heading = first_line

            sections.append(
                DetectedSection(
                    order_index=order_idx,
                    page_number=page_num,
                    section_number=current_section_num,
                    clause_number=clause_num,
                    heading=heading,
                    body_text=para,
                    extraction_method=method,
                )
            )
            order_idx += 1

    return sections


def build_structure_aware_chunks(
    sections: List[DetectedSection],
    max_chars: int = 1200,
    overlap_clauses: int = 1,
) -> List[StructuredChunk]:
    """
    Group intact clauses/sections into context-preserving chunks without splitting
    a legal clause mid-sentence unless a single clause exceeds max_chars.
    """
    if not sections:
        return []

    chunks: List[StructuredChunk] = []
    buf: List[DetectedSection] = []
    buf_len = 0
    chunk_idx = 0

    def _flush(items: List[DetectedSection]) -> None:
        nonlocal chunk_idx
        if not items:
            return
        text_parts = []
        for s in items:
            prefix = f"[Page {s.page_number}"
            if s.clause_number:
                prefix += f" | Clause {s.clause_number}"
            prefix += "] "
            text_parts.append(prefix + s.body_text)
        joined = "\n\n".join(text_parts)
        chunks.append(
            StructuredChunk(
                chunk_index=chunk_idx,
                page_number=items[0].page_number,
                section_order_index=items[0].order_index,
                clause_number=items[0].clause_number,
                content=joined,
                token_count=max(1, len(joined.split())),
            )
        )
        chunk_idx += 1

    for sec in sections:
        sec_len = len(sec.body_text)
        if buf and (buf_len + sec_len > max_chars):
            _flush(buf)
            buf = buf[-overlap_clauses:] if overlap_clauses > 0 else []
            buf_len = sum(len(x.body_text) for x in buf)

        buf.append(sec)
        buf_len += sec_len

    _flush(buf)
    return chunks
