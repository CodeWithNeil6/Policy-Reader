import type {
  AnalysisFinding,
  ChatMessage,
  DocumentCategory,
  DocumentOverview,
  DocumentRecord,
  ExtractedFieldItem,
  ProcessingStatus,
  UserProfile,
} from "@/types/policy-reader";

export const DEMO_USER: UserProfile = {
  id: "demo-user-as-01",
  fullName: "Ananya Sharma",
  email: "ananya.sharma@example.com",
  initials: "AS",
  preferredLanguage: "en",
  retentionDays: 90,
  themePreference: "light",
  emailVerified: true,
  createdAt: "2026-11-12T09:00:00Z",
  lastActiveAt: "2026-12-10T11:20:00Z",
};

export const STANDARD_EXTRACTION_TEMPLATES: Record<DocumentCategory, string[]> = {
  "Rental Agreement": [
    "Monthly Rent",
    "Security Deposit",
    "Agreement Duration",
    "Notice Period",
    "Maintenance Charges",
    "Late Payment Penalties",
  ],
  "Employment Contract": [
    "Employer",
    "Employee",
    "Salary",
    "Working Hours",
    "Probation Period",
    "Notice Period",
  ],
  "Loan Agreement": [
    "Loan Amount",
    "Interest Rate",
    "EMI",
    "Duration",
    "Processing Fees",
    "Late Charges",
  ],
  "Land & Property": [
    "Owner names stated in the document",
    "Survey number",
    "Plot number",
    "Land area",
    "Property location",
    "Mentioned price",
  ],
  "Insurance Policy": [
    "Policyholder",
    "Premium",
    "Coverage Amount",
    "Waiting Periods",
    "Deductibles",
    "Exclusions",
  ],
  "Privacy Policy": [
    "Personal Data Collected",
    "Third-Party Sharing",
    "Data Retention",
    "User Deletion Rights",
  ],
  "Terms & Conditions": [
    "Service Provider",
    "Cancellation Policy",
    "Liability Cap",
    "Governing Law",
  ],
  "Service Agreement": [
    "Service Scope",
    "Payment Terms",
    "Termination Notice",
    "Indemnity",
  ],
  Other: ["Parties Involved", "Effective Date", "Financial Obligations", "Termination Terms"],
};

export const DEMO_DOCUMENTS: DocumentRecord[] = [
  {
    id: "doc-pr-8841",
    caseId: "PR-8841",
    title: "Commercial_Lease_Agreement_2026.pdf",
    fileName: "Commercial_Lease_Agreement_2026.pdf",
    mimeType: "application/pdf",
    fileSizeBytes: 2_480_000,
    category: "Rental Agreement",
    uploadedAt: "2026-12-10T08:15:00Z",
    lastAnalyzedAt: "2026-12-10T08:18:30Z",
    lastAccessedAt: "2026-12-10T11:10:00Z",
    pageCount: 18,
    processedPages: 18,
    status: "completed",
    isDemo: true,
    pages: [
      {
        pageNumber: 1,
        sectionLabel: "SECTION 1",
        heading: "1. Parties, Premises, and Term",
        ocrConfidence: 100,
        rawText:
          "THIS COMMERCIAL LEASE AGREEMENT is executed on 01 December 2026 between Kaveri Estates Pvt. Ltd. (hereinafter 'Lessor') and Northstar Design Studio LLP (hereinafter 'Lessee') for Suite 402, Kamala Mills Compound, Lower Parel, Mumbai - 400013.",
        clauses: [
          {
            id: "clause-1-1",
            clauseNumber: "1.1",
            heading: "Parties and Demised Premises",
            pageNumber: 1,
            sectionTitle: "1. Parties, Premises, and Term",
            text: "This Commercial Lease Agreement is executed on 01 December 2026 between Kaveri Estates Pvt. Ltd. (\"Lessor\") and Northstar Design Studio LLP (\"Lessee\") for the commercial office premises situated at Suite 402, 4th Floor, Kamala Mills Compound, Lower Parel, Mumbai - 400013, measuring 1,450 sq. ft. carpet area.",
          },
          {
            id: "clause-1-2",
            clauseNumber: "1.2",
            heading: "Agreement Duration",
            pageNumber: 1,
            sectionTitle: "1. Parties, Premises, and Term",
            text: "The lease term shall be thirty-six (36) months commencing from 01 January 2027 (\"Effective Date\") and expiring on 31 December 2029, unless earlier terminated in accordance with Section 8.",
          },
        ],
      },
      {
        pageNumber: 2,
        sectionLabel: "SECTION 2–3",
        heading: "2. Monthly Rent, Escalation, and Maintenance",
        ocrConfidence: 100,
        rawText:
          "Monthly rent is INR 75,000 payable on or before the 5th of each calendar month, with a 5% annual escalation and INR 6,500 monthly CAM maintenance charges.",
        clauses: [
          {
            id: "clause-2-1",
            clauseNumber: "2.1",
            heading: "Monthly Lease Rent",
            pageNumber: 2,
            sectionTitle: "2. Monthly Rent, Escalation, and Maintenance",
            text: "The Lessee shall pay a monthly rent of INR 75,000 (Rupees Seventy-Five Thousand only), exclusive of applicable GST, payable in advance on or before the fifth (5th) day of each calendar month.",
          },
          {
            id: "clause-2-2",
            clauseNumber: "2.2",
            heading: "Annual Escalation",
            pageNumber: 2,
            sectionTitle: "2. Monthly Rent, Escalation, and Maintenance",
            text: "Upon completion of every twelve (12) months from the Effective Date, the monthly rent shall automatically escalate by five percent (5%) over the last paid monthly rent.",
          },
          {
            id: "clause-3-1",
            clauseNumber: "3.1",
            heading: "Common Area Maintenance (CAM) Charges",
            pageNumber: 2,
            sectionTitle: "2. Monthly Rent, Escalation, and Maintenance",
            text: "The Lessee shall additionally pay INR 6,500 per month towards Common Area Maintenance, security, and lift upkeep, subject to actual society revisions.",
          },
        ],
      },
      {
        pageNumber: 3,
        sectionLabel: "SECTION 4",
        heading: "4. Payment Schedule and Late Charges",
        ocrConfidence: 100,
        rawText:
          "Rent paid after the 5th of the month accrues 18% annual interest compounded monthly.",
        clauses: [
          {
            id: "clause-4-4",
            clauseNumber: "4.4",
            heading: "Late Payment Interest",
            pageNumber: 3,
            sectionTitle: "4. Payment Schedule and Late Charges",
            text: "Any rent or maintenance amount remaining unpaid after the fifth (5th) calendar day of the month shall accrue interest at eighteen percent (18%) per annum, compounded monthly, from the due date until actual realization, with no grace-day waiver.",
          },
        ],
      },
      {
        pageNumber: 4,
        sectionLabel: "SECTION 5–7",
        heading: "5. Permitted Use, Alterations, and Sub-leasing",
        ocrConfidence: 100,
        rawText:
          "Permitted use restricted to design studio and software office operations. No sub-leasing without prior written consent of the Lessor.",
        clauses: [
          {
            id: "clause-5-1",
            clauseNumber: "5.1",
            heading: "Permitted Commercial Use",
            pageNumber: 4,
            sectionTitle: "5. Permitted Use, Alterations, and Sub-leasing",
            text: "The Premises shall be used solely for commercial design studio and IT consulting operations and for no residential, retail, or hazardous purpose.",
          },
          {
            id: "clause-6-2",
            clauseNumber: "6.2",
            heading: "Restriction on Sub-letting",
            pageNumber: 4,
            sectionTitle: "5. Permitted Use, Alterations, and Sub-leasing",
            text: "The Lessee shall not sub-let, assign, or part with possession of the Premises in whole or in part without the prior written consent of the Lessor.",
          },
        ],
      },
      {
        pageNumber: 5,
        sectionLabel: "SECTION 8",
        heading: "8. Security Deposit, Deductions, and Early Termination",
        ocrConfidence: 100,
        rawText:
          "Security deposit INR 4,50,000. Lessor deductions without itemized receipts unless disputed within 7 days. 24-month lock-in period. 90 days notice after lock-in.",
        clauses: [
          {
            id: "clause-8-1",
            clauseNumber: "8.1",
            heading: "Security Deposit & Deductions",
            pageNumber: 5,
            sectionTitle: "8. Security Deposit, Deductions, and Early Termination",
            text: "The Lessee shall deposit an interest-free security sum of INR 4,50,000 prior to possession. Upon expiration or termination, the Lessor may deduct painting, restoration, and alleged wear-and-tear charges at its sole assessment without furnishing itemized third-party receipts, unless disputed in writing within seven (7) calendar days.",
          },
          {
            id: "clause-8-2",
            clauseNumber: "8.2",
            heading: "Lock-in Period and Early Exit",
            pageNumber: 5,
            sectionTitle: "8. Security Deposit, Deductions, and Early Termination",
            text: "Neither party may terminate this Lease during the initial twenty-four (24) months (\"Lock-in Period\"). Should the Lessee vacate prior to the expiry of the Lock-in Period, the Lessee shall remain liable for the remaining monthly rent for the unexpired Lock-in Period, in addition to forfeiture of 100% of the Security Deposit.",
          },
          {
            id: "clause-8-3",
            clauseNumber: "8.3",
            heading: "Notice After Lock-in",
            pageNumber: 5,
            sectionTitle: "8. Security Deposit, Deductions, and Early Termination",
            text: "Following the Lock-in Period, either party may terminate by serving ninety (90) days prior written notice via registered post or acknowledged email.",
          },
        ],
      },
      ...Array.from({ length: 13 }, (_, idx) => {
        const pageNum = idx + 6;
        return {
          pageNumber: pageNum,
          sectionLabel: `SECTION ${idx + 9}`,
          heading:
            pageNum === 12
              ? "15. Dispute Resolution & Jurisdiction"
              : pageNum === 18
                ? "21. Execution & Witness Signatures"
                : `${idx + 9}. Standard Lease Covenants (Page ${pageNum})`,
          ocrConfidence: 100,
          rawText:
            pageNum === 12
              ? "Disputes shall be referred to sole arbitration in Mumbai under the Arbitration and Conciliation Act, 1996. Courts in Mumbai shall have exclusive jurisdiction."
              : pageNum === 18
                ? "IN WITNESS WHEREOF the parties have set their hands on 01 December 2026 in Mumbai."
                : `Standard operational covenants, utility metering, statutory compliance, and insurance clauses recorded on Page ${pageNum} of the Commercial Lease Agreement.`,
          clauses: [
            {
              id: `clause-${idx + 9}-1`,
              clauseNumber: `${idx + 9}.1`,
              heading:
                pageNum === 12
                  ? "Arbitration & Exclusive Jurisdiction"
                  : pageNum === 18
                    ? "Execution Block"
                    : "Standard Covenant",
              pageNumber: pageNum,
              sectionTitle: `Section ${idx + 9}`,
              text:
                pageNum === 12
                  ? "Any dispute arising out of or in connection with this Lease shall be resolved by a sole arbitrator appointed mutually, seated in Mumbai, governed by the laws of India."
                  : pageNum === 18
                    ? "Executed in duplicate by Authorized Signatory of Kaveri Estates Pvt. Ltd. and Managing Partner of Northstar Design Studio LLP."
                    : `The Lessee shall maintain commercial general liability coverage and comply with municipal fire-safety regulations applicable to Suite 402 (Page ${pageNum}).`,
            },
          ],
        };
      }),
    ],
  },
  {
    id: "doc-pr-8839",
    caseId: "PR-8839",
    title: "Sale_Deed_Survey_142_Pune.pdf",
    fileName: "Sale_Deed_Survey_142_Pune.pdf",
    mimeType: "application/pdf",
    fileSizeBytes: 6_420_000,
    category: "Land & Property",
    uploadedAt: "2026-12-09T14:30:00Z",
    lastAnalyzedAt: "2026-12-09T14:34:00Z",
    lastAccessedAt: "2026-12-09T18:20:00Z",
    pageCount: 12,
    processedPages: 11,
    status: "completed_with_warnings",
    warningSummary:
      "Page 7 returned low OCR confidence (34%) due to handwritten margin annotations and stamp overlap.",
    isDemo: true,
    pages: [
      {
        pageNumber: 1,
        sectionLabel: "DEED HEADER",
        heading: "Deed of Absolute Sale — Survey No. 142/2B",
        ocrConfidence: 98,
        rawText:
          "Deed of Absolute Sale executed between Ramesh Kulkarni (Vendor) and Meera Deshmukh (Purchaser) for Plot No. 18, Survey No. 142/2B, Baner, Pune measuring 2,400 sq. ft. for consideration of INR 1,45,00,000.",
        clauses: [
          {
            id: "deed-1-1",
            clauseNumber: "1.1",
            heading: "Parties & Consideration",
            pageNumber: 1,
            text: "This Deed of Absolute Sale is executed on 04 December 2026 between Mr. Ramesh V. Kulkarni (\"Vendor\") and Ms. Meera S. Deshmukh (\"Purchaser\") for a total sale consideration of INR 1,45,00,000.",
          },
          {
            id: "deed-1-2",
            clauseNumber: "1.2",
            heading: "Property Description",
            pageNumber: 1,
            text: "All that piece and parcel of residential non-agricultural land bearing Plot No. 18, Survey No. 142/2B, Village Baner, Taluka Haveli, District Pune, admeasuring 2,400 sq. ft.",
          },
        ],
      },
      ...Array.from({ length: 11 }, (_, idx) => {
        const pageNum = idx + 2;
        if (pageNum === 7) {
          return {
            pageNumber: 7,
            sectionLabel: "PAGE 7 · LOW OCR CONFIDENCE",
            heading: "Schedule II — Prior Encumbrance & Mutation Remarks",
            ocrConfidence: 34,
            isUnreadable: true,
            unreadableReason:
              "Low OCR confidence (34%) due to handwritten margin annotations and revenue stamp overlap. Re-upload a clearer scan of Page 7 before relying on encumbrance entries.",
            rawText: "[PARTIAL / UNREADABLE OCR CONTENT ON PAGE 7 — 34% CONFIDENCE]",
            clauses: [
              {
                id: "deed-7-unreadable",
                clauseNumber: "7.x",
                heading: "Unverified Handwritten Margin Entry",
                pageNumber: 7,
                text: "[Unreadable text due to stamp overlap and handwritten notes. Policy Reader has withheld automated conclusions for Page 7.]",
              },
            ],
          };
        }
        return {
          pageNumber: pageNum,
          sectionLabel: `SECTION ${pageNum}`,
          heading: `Deed Covenant & Title Recitals (Page ${pageNum})`,
          ocrConfidence: 96,
          rawText: `Recitals of prior title chain, payment tranche receipts, and municipal tax clearance recorded on Page ${pageNum}.`,
          clauses: [
            {
              id: `deed-${pageNum}-1`,
              clauseNumber: `${pageNum}.1`,
              heading: `Title & Transfer Covenant (${pageNum}.1)`,
              pageNumber: pageNum,
              text: `The Vendor confirms that municipal property taxes and NA assessment dues up to December 2026 have been cleared prior to execution (Page ${pageNum}).`,
            },
          ],
        };
      }),
    ],
  },
  {
    id: "doc-pr-8834",
    caseId: "PR-8834",
    title: "Senior_Designer_Employment_Offer.docx",
    fileName: "Senior_Designer_Employment_Offer.docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    fileSizeBytes: 842_000,
    category: "Employment Contract",
    uploadedAt: "2026-12-06T11:00:00Z",
    lastAnalyzedAt: "2026-12-06T11:02:10Z",
    lastAccessedAt: "2026-12-06T16:40:00Z",
    pageCount: 9,
    processedPages: 9,
    status: "completed",
    isDemo: true,
    pages: [
      {
        pageNumber: 1,
        sectionLabel: "SECTION 1–2",
        heading: "Appointment, Compensation, and Probation",
        ocrConfidence: 100,
        rawText:
          "Offer of employment as Senior Product Designer at Veridian Labs India Pvt. Ltd. Annual CTC INR 28,00,000. 6-month probation period. 60-day notice period post confirmation.",
        clauses: [
          {
            id: "emp-1-1",
            clauseNumber: "1.1",
            heading: "Compensation & Role",
            pageNumber: 1,
            text: "Veridian Labs India Pvt. Ltd. appoints the Employee as Senior Product Designer with an annual fixed compensation of INR 28,00,000, payable monthly.",
          },
          {
            id: "emp-2-1",
            clauseNumber: "2.1",
            heading: "Probation & Notice Period",
            pageNumber: 1,
            text: "The Employee shall serve a probation period of six (6) months. Post confirmation, either party may terminate employment with sixty (60) days written notice.",
          },
        ],
      },
      ...Array.from({ length: 8 }, (_, idx) => ({
        pageNumber: idx + 2,
        sectionLabel: `SECTION ${idx + 3}`,
        heading:
          idx + 2 === 4
            ? "5. Non-Compete & IP Assignment"
            : `Employment Covenants (Page ${idx + 2})`,
        ocrConfidence: 100,
        rawText:
          idx + 2 === 4
            ? "12-month post-employment non-compete restriction across competing fintech products and full IP assignment of work created using company resources."
            : `Standard confidentiality, leave entitlement, and code of conduct clauses on Page ${idx + 2}.`,
        clauses: [
          {
            id: `emp-${idx + 2}-1`,
            clauseNumber: `${idx + 2}.1`,
            heading: idx + 2 === 4 ? "Post-Termination Non-Compete" : "Standard Employment Term",
            pageNumber: idx + 2,
            text:
              idx + 2 === 4
                ? "For twelve (12) months following separation, the Employee shall not join or advise a direct competitor in India, and assigns all work-related intellectual property to the Company."
                : `Working hours are Monday to Friday, 9:30 AM to 6:30 PM IST, with 24 days annual paid leave (Page ${idx + 2}).`,
          },
        ],
      })),
    ],
  },
  {
    id: "doc-pr-8828",
    caseId: "PR-8828",
    title: "Health_Shield_Policy_Scan.pdf",
    fileName: "Health_Shield_Policy_Scan.pdf",
    mimeType: "application/pdf",
    fileSizeBytes: 3_120_000,
    category: "Insurance Policy",
    uploadedAt: "2026-12-04T09:45:00Z",
    lastAccessedAt: "2026-12-04T09:50:00Z",
    pageCount: 6,
    processedPages: 0,
    status: "failed",
    errorSummary: "Damaged PDF cross-reference table; file could not be decoded safely.",
    isDemo: true,
    pages: [],
  },
];

export const DEMO_PROCESSING_STATUS: Record<string, ProcessingStatus> = {
  "doc-pr-8841": {
    documentId: "doc-pr-8841",
    overallStatus: "completed",
    currentStage: "completed",
    progressPercent: 100,
    statusDescription: "All 18 pages extracted, structured, analysed, and verified against source text.",
    processedPages: 18,
    totalPages: 18,
    sectionsIdentified: 21,
    sectionsAnalysed: 21,
    tablesIdentified: 2,
    unreadablePages: [],
    extractionQuality: "high",
    verificationStatus: "verified",
    processingErrors: [],
    updatedAt: "2026-12-10T08:18:30Z",
    stages: [
      { stage: "uploaded", label: "Uploaded", status: "completed", detail: "Stored in isolated workspace case PR-8841." },
      { stage: "validating", label: "Validating", status: "completed", detail: "PDF integrity verified · 18 pages · 2.4 MB." },
      { stage: "extracting_text", label: "Extracting text", status: "completed", detail: "Digital text extracted across all 18 pages." },
      { stage: "ocr_processing", label: "OCR processing", status: "completed", detail: "OCR verification check passed (no image-only gaps)." },
      { stage: "structuring", label: "Structuring document", status: "completed", detail: "21 sections and 2 schedules indexed with page boundaries." },
      { stage: "ai_analysis", label: "AI analysis", status: "completed", detail: "Rental agreement strategy applied across all 21 sections." },
      { stage: "verification", label: "Verification", status: "completed", detail: "All findings and values cross-checked with source clauses." },
      { stage: "completed", label: "Completed", status: "completed", detail: "Full analysis report and isolated chat index ready." },
    ],
  },
  "doc-pr-8839": {
    documentId: "doc-pr-8839",
    overallStatus: "completed_with_warnings",
    currentStage: "verification",
    progressPercent: 88,
    statusDescription:
      "Page 7 returned low OCR confidence (34%) due to handwritten margin annotations and stamp overlap. Partial report is available with warnings.",
    processedPages: 11,
    totalPages: 12,
    sectionsIdentified: 14,
    sectionsAnalysed: 13,
    tablesIdentified: 3,
    unreadablePages: [
      {
        pageNumber: 7,
        reason: "Handwritten margin annotations and revenue stamp overlap (34% OCR confidence).",
        ocrConfidence: 34,
      },
    ],
    extractionQuality: "partial",
    verificationStatus: "partial_coverage",
    processingErrors: ["Page 7 OCR confidence 34% below 75% verification threshold."],
    updatedAt: "2026-12-09T14:34:00Z",
    stages: [
      { stage: "uploaded", label: "Uploaded", status: "completed", detail: "Stored in isolated workspace case PR-8839." },
      { stage: "validating", label: "Validating", status: "completed", detail: "PDF integrity verified · 12 pages detected · 6.4 MB." },
      { stage: "extracting_text", label: "Extracting text", status: "completed", detail: "Digital wrapper read; routed scanned pages to OCR." },
      { stage: "ocr_processing", label: "OCR processing", status: "warning", detail: "Pages 1–6 and 8–12 extracted cleanly. Page 7 flagged (34% confidence)." },
      { stage: "structuring", label: "Structuring document", status: "completed", detail: "14 sections, 3 schedules/tables indexed with page boundaries." },
      { stage: "ai_analysis", label: "AI analysis", status: "completed", detail: "Land & property strategy applied across 11 readable pages." },
      { stage: "verification", label: "Verification", status: "warning", detail: "Pages 1–6 and 8–12 verified. Page 7 unverified." },
      { stage: "completed", label: "Completed", status: "warning", detail: "Held for Page 7 re-upload; partial analysis unlocked with warning banner." },
    ],
  },
  "doc-pr-8834": {
    documentId: "doc-pr-8834",
    overallStatus: "completed",
    currentStage: "completed",
    progressPercent: 100,
    statusDescription: "All 9 pages extracted, structured, and verified.",
    processedPages: 9,
    totalPages: 9,
    sectionsIdentified: 11,
    sectionsAnalysed: 11,
    tablesIdentified: 1,
    unreadablePages: [],
    extractionQuality: "high",
    verificationStatus: "verified",
    processingErrors: [],
    updatedAt: "2026-12-06T11:02:10Z",
    stages: [
      { stage: "uploaded", label: "Uploaded", status: "completed", detail: "Stored in isolated workspace case PR-8834." },
      { stage: "validating", label: "Validating", status: "completed", detail: "DOCX integrity verified · 9 pages." },
      { stage: "extracting_text", label: "Extracting text", status: "completed", detail: "All paragraphs and compensation table extracted." },
      { stage: "ocr_processing", label: "OCR processing", status: "completed", detail: "Skipped (native DOCX text)." },
      { stage: "structuring", label: "Structuring document", status: "completed", detail: "11 sections indexed." },
      { stage: "ai_analysis", label: "AI analysis", status: "completed", detail: "Employment contract strategy completed." },
      { stage: "verification", label: "Verification", status: "completed", detail: "All findings verified against source clauses." },
      { stage: "completed", label: "Completed", status: "completed", detail: "Full analysis ready." },
    ],
  },
  "doc-pr-8828": {
    documentId: "doc-pr-8828",
    overallStatus: "failed",
    currentStage: "validating",
    progressPercent: 15,
    statusDescription: "Document extraction halted because the uploaded PDF structure is corrupted.",
    processedPages: 0,
    totalPages: 6,
    sectionsIdentified: 0,
    sectionsAnalysed: 0,
    tablesIdentified: 0,
    unreadablePages: [{ pageNumber: 1, reason: "Corrupted PDF stream header." }],
    extractionQuality: "failed",
    verificationStatus: "failed",
    processingErrors: ["Damaged PDF cross-reference table; please export a fresh PDF copy and re-upload."],
    updatedAt: "2026-12-04T09:46:00Z",
    stages: [
      { stage: "uploaded", label: "Uploaded", status: "completed", detail: "File received (3.1 MB)." },
      { stage: "validating", label: "Validating", status: "failed", detail: "Damaged PDF cross-reference table detected." },
      { stage: "extracting_text", label: "Extracting text", status: "pending", detail: "Halted pending valid file." },
      { stage: "ocr_processing", label: "OCR processing", status: "pending", detail: "Not started." },
      { stage: "structuring", label: "Structuring document", status: "pending", detail: "Not started." },
      { stage: "ai_analysis", label: "AI analysis", status: "pending", detail: "Not started." },
      { stage: "verification", label: "Verification", status: "pending", detail: "Not started." },
      { stage: "completed", label: "Completed", status: "pending", detail: "Not started." },
    ],
  },
};

export const DEMO_OVERVIEWS: Record<string, DocumentOverview> = {
  "doc-pr-8841": {
    documentId: "doc-pr-8841",
    documentName: "Commercial_Lease_Agreement_2026.pdf",
    documentType: "Rental Agreement",
    pageCount: 18,
    partiesInvolved: [
      { role: "Lessor (Landlord)", name: "Kaveri Estates Pvt. Ltd.", source: "stated" },
      { role: "Lessee (Tenant)", name: "Northstar Design Studio LLP", source: "stated" },
    ],
    documentDate: "01 Dec 2026",
    effectiveDate: "01 Jan 2027",
    expiryDate: "31 Dec 2029",
    mainPurpose:
      "36-month commercial office lease for Suite 402, Kamala Mills Compound, Lower Parel, Mumbai (1,450 sq. ft.).",
    executiveSummary:
      "This is a 36-month commercial office lease between Kaveri Estates Pvt. Ltd. (Lessor) and Northstar Design Studio LLP (Lessee) for Suite 402, Lower Parel, Mumbai, at INR 75,000/month with a 5% annual escalation and an interest-free security deposit of INR 4,50,000. Key items requiring attention before signing include a strict 24-month lock-in period with full remaining rent liability and unilateral deposit deduction language.",
    coverage: {
      pagesProcessed: 18,
      totalPages: 18,
      sectionsAnalysed: 21,
      totalSections: 21,
      unreadablePages: [],
      extractionQuality: "High (100% digital text)",
      verificationStatus: "Verified across 18 / 18 pages",
    },
    keyMetrics: [
      { label: "Monthly Rent", value: "INR 75,000", verification: "stated_in_document" },
      { label: "Security Deposit", value: "INR 4,50,000", verification: "stated_in_document" },
      { label: "Lock-in Period", value: "24 Months", verification: "stated_in_document" },
      { label: "Notice Period", value: "90 Days", verification: "stated_in_document" },
    ],
    uncertainties: [
      "GST rate and municipal tax split beyond base CAM of INR 6,500/month are referenced to 'actual society revisions' without a fixed cap.",
    ],
  },
  "doc-pr-8839": {
    documentId: "doc-pr-8839",
    documentName: "Sale_Deed_Survey_142_Pune.pdf",
    documentType: "Land & Property",
    pageCount: 12,
    partiesInvolved: [
      { role: "Vendor (Seller)", name: "Mr. Ramesh V. Kulkarni", source: "stated" },
      { role: "Purchaser (Buyer)", name: "Ms. Meera S. Deshmukh", source: "stated" },
    ],
    documentDate: "04 Dec 2026",
    effectiveDate: "04 Dec 2026",
    expiryDate: "Perpetual Transfer (Subject to Registration)",
    mainPurpose:
      "Absolute sale of Plot No. 18, Survey No. 142/2B, Baner, Pune (2,400 sq. ft.) for INR 1,45,00,000.",
    executiveSummary:
      "Partial analysis based on 11 of 12 pages. The deed records an outright sale of residential NA land at Baner, Pune for INR 1.45 Crore. Page 7 (Prior Encumbrance & Mutation Remarks) failed OCR verification (34% confidence), so Policy Reader cannot confirm whether any encumbrances or margin notes appear on that page.",
    coverage: {
      pagesProcessed: 11,
      totalPages: 12,
      sectionsAnalysed: 13,
      totalSections: 14,
      unreadablePages: [7],
      extractionQuality: "Partial (Page 7 low OCR confidence: 34%)",
      verificationStatus: "Incomplete coverage — Page 7 unverified",
    },
    keyMetrics: [
      { label: "Mentioned Price", value: "INR 1,45,00,000", verification: "stated_in_document" },
      { label: "Survey Number", value: "142/2B (Plot 18)", verification: "stated_in_document" },
      { label: "Land Area", value: "2,400 sq. ft.", verification: "stated_in_document" },
      { label: "Encumbrances (Page 7)", value: "Unverified (Low OCR)", verification: "unreadable" },
    ],
    uncertainties: [
      "Page 7 could not be read reliably (34% OCR confidence). Ownership stated in the deed is not an independent government title certification.",
    ],
  },
  "doc-pr-8834": {
    documentId: "doc-pr-8834",
    documentName: "Senior_Designer_Employment_Offer.docx",
    documentType: "Employment Contract",
    pageCount: 9,
    partiesInvolved: [
      { role: "Employer", name: "Veridian Labs India Pvt. Ltd.", source: "stated" },
      { role: "Employee", name: "Ananya Sharma", source: "stated" },
    ],
    documentDate: "06 Dec 2026",
    effectiveDate: "04 Jan 2027",
    expiryDate: "At-will / Ongoing",
    mainPurpose: "Full-time employment agreement for Senior Product Designer role.",
    executiveSummary:
      "Full-time employment offer with INR 28,00,000 annual fixed CTC, 6-month probation, 60-day notice period after confirmation, broad IP assignment, and a 12-month post-termination non-compete covenant.",
    coverage: {
      pagesProcessed: 9,
      totalPages: 9,
      sectionsAnalysed: 11,
      totalSections: 11,
      unreadablePages: [],
      extractionQuality: "High (Native DOCX)",
      verificationStatus: "Verified across 9 / 9 pages",
    },
    keyMetrics: [
      { label: "Annual Salary", value: "INR 28,00,000", verification: "stated_in_document" },
      { label: "Probation Period", value: "6 Months", verification: "stated_in_document" },
      { label: "Notice Period", value: "60 Days", verification: "stated_in_document" },
      { label: "Non-Compete", value: "12 Months", verification: "stated_in_document" },
    ],
    uncertainties: [],
  },
};

export const DEMO_FINDINGS: Record<string, AnalysisFinding[]> = {
  "doc-pr-8841": [
    {
      id: "find-8841-1",
      documentId: "doc-pr-8841",
      title: "Unitemized Security Deposit Deductions",
      priority: "high",
      isImportantPoint: true,
      originalClause:
        "The Lessee shall deposit an interest-free security sum of INR 4,50,000 prior to possession. Upon expiration or termination, the Lessor may deduct painting, restoration, and alleged wear-and-tear charges at its sole assessment without furnishing itemized third-party receipts, unless disputed in writing within seven (7) calendar days.",
      simplifiedExplanation:
        "The landlord can deduct repair and painting costs from your INR 4,50,000 deposit without showing bills, and you only have 7 days to dispute it in writing.",
      whyItMatters:
        "Without a requirement for itemized invoices or fair wear-and-tear exclusion, a large portion of your deposit could be withheld arbitrarily at move-out.",
      possibleConsequences:
        "Potential loss of INR 50,000–4,50,000 without documented proof of actual repair costs, plus a narrow 7-day dispute window.",
      suggestedClarification:
        "Can we require itemized vendor invoices for any deduction above INR 5,000, exclude normal wear and tear, and extend the dispute window to 21 days?",
      pageNumber: 5,
      clauseReference: "Clause 8.1",
      clauseId: "clause-8-1",
      verificationStatus: "verified",
      factVsInterpretation: "ai_interpretation",
    },
    {
      id: "find-8841-2",
      documentId: "doc-pr-8841",
      title: "24-Month Lock-in with Full Rent Penalty",
      priority: "high",
      isImportantPoint: true,
      originalClause:
        "Neither party may terminate this Lease during the initial twenty-four (24) months (\"Lock-in Period\"). Should the Lessee vacate prior to the expiry of the Lock-in Period, the Lessee shall remain liable for the remaining monthly rent for the unexpired Lock-in Period, in addition to forfeiture of 100% of the Security Deposit.",
      simplifiedExplanation:
        "Leaving before month 24 requires paying all remaining months of rent plus forfeiting 100% of your INR 4,50,000 security deposit.",
      whyItMatters:
        "Combines both full accelerated rent and total deposit forfeiture, creating severe exit liability if your business needs change.",
      possibleConsequences:
        "Exiting at month 12 could trigger INR 9,00,000+ in remaining rent plus forfeiture of INR 4,50,000 deposit.",
      suggestedClarification:
        "Can we cap early lock-in exit liability at 2–3 months' rent or allow a replacement tenant clause?",
      pageNumber: 5,
      clauseReference: "Clause 8.2",
      clauseId: "clause-8-2",
      verificationStatus: "verified",
      factVsInterpretation: "ai_interpretation",
    },
    {
      id: "find-8841-3",
      documentId: "doc-pr-8841",
      title: "Compound Late Payment Interest (18% p.a.)",
      priority: "medium",
      isImportantPoint: true,
      originalClause:
        "Any rent or maintenance amount remaining unpaid after the fifth (5th) calendar day of the month shall accrue interest at eighteen percent (18%) per annum, compounded monthly, from the due date until actual realization, with no grace-day waiver.",
      simplifiedExplanation:
        "Rent paid after the 5th of the month accrues 18% annual interest, compounded monthly, with no grace-day exception.",
      whyItMatters:
        "Even a 1-day banking delay after the 5th triggers compounding interest charges.",
      possibleConsequences:
        "Repeated late fees and potential default notice if transfers clear after the 5th.",
      suggestedClarification:
        "Can we add a 5-business-day grace period and switch to simple interest for genuine bank delays?",
      pageNumber: 3,
      clauseReference: "Clause 4.4",
      clauseId: "clause-4-4",
      verificationStatus: "verified",
      factVsInterpretation: "explicit_fact",
    },
    {
      id: "find-8841-4",
      documentId: "doc-pr-8841",
      title: "90-Day Termination Notice Required",
      priority: "low",
      isImportantPoint: true,
      originalClause:
        "Following the Lock-in Period, either party may terminate by serving ninety (90) days prior written notice via registered post or acknowledged email.",
      simplifiedExplanation:
        "After the 24-month lock-in period ends, you must still give 90 days written notice via registered post or acknowledged email before moving out.",
      whyItMatters:
        "Standard commercial leases typically use 60–90 days; missing the formal channel requirement could delay notice effectiveness.",
      possibleConsequences:
        "Verbal or unacknowledged notice may not stop monthly rent billing.",
      suggestedClarification:
        "Confirm the exact official email addresses for valid notice delivery in the signature schedule.",
      pageNumber: 5,
      clauseReference: "Clause 8.3",
      clauseId: "clause-8-3",
      verificationStatus: "stated_in_document",
      factVsInterpretation: "explicit_fact",
    },
    {
      id: "find-8841-5",
      documentId: "doc-pr-8841",
      title: "5% Annual Rent Escalation & Uncapped Society CAM Revisions",
      priority: "informational",
      isImportantPoint: false,
      originalClause:
        "Upon completion of every twelve (12) months from the Effective Date, the monthly rent shall automatically escalate by five percent (5%) over the last paid monthly rent.",
      simplifiedExplanation:
        "Base rent increases automatically by 5% each year (INR 75,000 -> INR 78,750 in Year 2 -> INR 82,688 in Year 3). CAM is currently INR 6,500/month.",
      whyItMatters:
        "Sets predictable annual base rent growth while CAM remains variable based on society revisions.",
      possibleConsequences:
        "Total monthly occupancy cost rises each year.",
      suggestedClarification:
        "Request a copy of the past 12 months' society CAM invoices to confirm typical adjustments.",
      pageNumber: 2,
      clauseReference: "Clause 2.2 & 3.1",
      clauseId: "clause-2-2",
      verificationStatus: "stated_in_document",
      factVsInterpretation: "explicit_fact",
    },
  ],
  "doc-pr-8839": [
    {
      id: "find-8839-1",
      documentId: "doc-pr-8839",
      title: "Page 7 Encumbrance Section Unreadable (34% OCR)",
      priority: "high",
      isImportantPoint: true,
      originalClause: "[Unreadable text due to stamp overlap and handwritten notes on Page 7.]",
      simplifiedExplanation:
        "Page 7 contains Schedule II (Prior Encumbrance & Mutation Remarks), which could not be read reliably because of handwritten margin notes and stamp overlap.",
      whyItMatters:
        "Encumbrance or lien remarks on Page 7 could directly affect whether the property is free of mortgages or disputes.",
      possibleConsequences:
        "Relying on an incomplete scan risks missing a recorded charge, easement, or mutation objection.",
      suggestedClarification:
        "Obtain a high-resolution scan or certified copy of Page 7 and verify an independent Encumbrance Certificate (EC).",
      pageNumber: 7,
      clauseReference: "Page 7 · Schedule II",
      clauseId: "deed-7-unreadable",
      verificationStatus: "unreadable",
      factVsInterpretation: "ai_interpretation",
    },
    {
      id: "find-8839-2",
      documentId: "doc-pr-8839",
      title: "Stated Consideration and Property Identification",
      priority: "informational",
      isImportantPoint: true,
      originalClause:
        "Plot No. 18, Survey No. 142/2B, Village Baner, Taluka Haveli, District Pune, admeasuring 2,400 sq. ft. for INR 1,45,00,000.",
      simplifiedExplanation:
        "The deed states Mr. Ramesh V. Kulkarni is selling Plot 18 (Survey 142/2B, Baner, Pune, 2,400 sq. ft.) to Ms. Meera S. Deshmukh for INR 1.45 Crore.",
      whyItMatters:
        "Confirms the key property identifiers stated in the document; must still be matched against official 7/12 extract and Sub-Registrar records.",
      possibleConsequences:
        "Stated deed ownership is not an independent legal title certification.",
      suggestedClarification:
        "Cross-verify Survey No. 142/2B and Plot 18 with the latest 7/12 extract and Sub-Registrar index.",
      pageNumber: 1,
      clauseReference: "Clause 1.1–1.2",
      clauseId: "deed-1-2",
      verificationStatus: "stated_in_document",
      factVsInterpretation: "explicit_fact",
    },
  ],
  "doc-pr-8834": [
    {
      id: "find-8834-1",
      documentId: "doc-pr-8834",
      title: "12-Month Post-Termination Non-Compete & Broad IP Assignment",
      priority: "high",
      isImportantPoint: true,
      originalClause:
        "For twelve (12) months following separation, the Employee shall not join or advise a direct competitor in India, and assigns all work-related intellectual property to the Company.",
      simplifiedExplanation:
        "Restricts working for a direct fintech competitor in India for 12 months after leaving and transfers work IP to the company.",
      whyItMatters:
        "Could restrict future job opportunities in your domain; enforceability varies by jurisdiction, but broad wording creates friction.",
      possibleConsequences:
        "Potential legal notices if joining a competing company within 12 months of resignation.",
      suggestedClarification:
        "Ask HR to narrow the restriction to non-solicitation of clients/employees and clarify prior personal portfolio IP exclusions.",
      pageNumber: 4,
      clauseReference: "Clause 4.1",
      clauseId: "emp-4-1",
      verificationStatus: "verified",
      factVsInterpretation: "ai_interpretation",
    },
  ],
};

export const DEMO_EXTRACTED_FIELDS: Record<string, ExtractedFieldItem[]> = {
  "doc-pr-8841": [
    {
      id: "ext-8841-1",
      fieldName: "Monthly Rent",
      extractedValue: "INR 75,000 / month (+ GST, 5% annual escalation)",
      originalText: "The Lessee shall pay a monthly rent of INR 75,000 (Rupees Seventy-Five Thousand only)...",
      pageNumber: 2,
      clauseReference: "Clause 2.1",
      clauseId: "clause-2-1",
      verificationStatus: "verified",
      confidenceLabel: "High",
    },
    {
      id: "ext-8841-2",
      fieldName: "Security Deposit",
      extractedValue: "INR 4,50,000 (interest-free)",
      originalText: "The Lessee shall deposit an interest-free security sum of INR 4,50,000 prior to possession.",
      pageNumber: 5,
      clauseReference: "Clause 8.1",
      clauseId: "clause-8-1",
      verificationStatus: "verified",
      confidenceLabel: "High",
    },
    {
      id: "ext-8841-3",
      fieldName: "Agreement Duration",
      extractedValue: "36 Months (01 Jan 2027 – 31 Dec 2029) · 24-month lock-in",
      originalText: "The lease term shall be thirty-six (36) months commencing from 01 January 2027...",
      pageNumber: 1,
      clauseReference: "Clause 1.2",
      clauseId: "clause-1-2",
      verificationStatus: "verified",
      confidenceLabel: "High",
    },
    {
      id: "ext-8841-4",
      fieldName: "Notice Period",
      extractedValue: "90 Days (after 24-month lock-in)",
      originalText: "Following the Lock-in Period, either party may terminate by serving ninety (90) days prior written notice...",
      pageNumber: 5,
      clauseReference: "Clause 8.3",
      clauseId: "clause-8-3",
      verificationStatus: "verified",
      confidenceLabel: "High",
    },
    {
      id: "ext-8841-5",
      fieldName: "Maintenance Charges",
      extractedValue: "INR 6,500 / month (CAM, subject to society revisions)",
      originalText: "The Lessee shall additionally pay INR 6,500 per month towards Common Area Maintenance...",
      pageNumber: 2,
      clauseReference: "Clause 3.1",
      clauseId: "clause-3-1",
      verificationStatus: "verified",
      confidenceLabel: "High",
    },
    {
      id: "ext-8841-6",
      fieldName: "Late Payment Penalties",
      extractedValue: "18% p.a. compounded monthly after the 5th of the month",
      originalText: "Any rent or maintenance amount remaining unpaid after the fifth (5th) calendar day... shall accrue interest at 18% per annum, compounded monthly...",
      pageNumber: 3,
      clauseReference: "Clause 4.4",
      clauseId: "clause-4-4",
      verificationStatus: "verified",
      confidenceLabel: "High",
    },
  ],
  "doc-pr-8839": [
    {
      id: "ext-8839-1",
      fieldName: "Owner names stated in the document",
      extractedValue: "Mr. Ramesh V. Kulkarni (Vendor) -> Ms. Meera S. Deshmukh (Purchaser)",
      originalText: "executed between Mr. Ramesh V. Kulkarni (\"Vendor\") and Ms. Meera S. Deshmukh (\"Purchaser\")",
      pageNumber: 1,
      clauseReference: "Clause 1.1",
      clauseId: "deed-1-1",
      verificationStatus: "stated_in_document",
      confidenceLabel: "High",
    },
    {
      id: "ext-8839-2",
      fieldName: "Survey number",
      extractedValue: "Survey No. 142/2B",
      originalText: "Survey No. 142/2B, Village Baner, Taluka Haveli, District Pune",
      pageNumber: 1,
      clauseReference: "Clause 1.2",
      clauseId: "deed-1-2",
      verificationStatus: "stated_in_document",
      confidenceLabel: "High",
    },
    {
      id: "ext-8839-3",
      fieldName: "Plot number",
      extractedValue: "Plot No. 18",
      originalText: "residential non-agricultural land bearing Plot No. 18",
      pageNumber: 1,
      clauseReference: "Clause 1.2",
      clauseId: "deed-1-2",
      verificationStatus: "stated_in_document",
      confidenceLabel: "High",
    },
    {
      id: "ext-8839-4",
      fieldName: "Land area",
      extractedValue: "2,400 sq. ft.",
      originalText: "admeasuring 2,400 sq. ft.",
      pageNumber: 1,
      clauseReference: "Clause 1.2",
      clauseId: "deed-1-2",
      verificationStatus: "stated_in_document",
      confidenceLabel: "High",
    },
    {
      id: "ext-8839-5",
      fieldName: "Property location",
      extractedValue: "Village Baner, Taluka Haveli, District Pune",
      originalText: "Village Baner, Taluka Haveli, District Pune",
      pageNumber: 1,
      clauseReference: "Clause 1.2",
      clauseId: "deed-1-2",
      verificationStatus: "stated_in_document",
      confidenceLabel: "High",
    },
    {
      id: "ext-8839-6",
      fieldName: "Mentioned price",
      extractedValue: "INR 1,45,00,000",
      originalText: "for a total sale consideration of INR 1,45,00,000.",
      pageNumber: 1,
      clauseReference: "Clause 1.1",
      clauseId: "deed-1-1",
      verificationStatus: "stated_in_document",
      confidenceLabel: "High",
    },
    {
      id: "ext-8839-7",
      fieldName: "Prior Encumbrances / Mortgages",
      extractedValue: null,
      originalText: null,
      pageNumber: 7,
      clauseReference: "Schedule II (Page 7)",
      clauseId: "deed-7-unreadable",
      verificationStatus: "unreadable",
      confidenceLabel: "Unavailable",
    },
  ],
  "doc-pr-8834": [
    {
      id: "ext-8834-1",
      fieldName: "Employer",
      extractedValue: "Veridian Labs India Pvt. Ltd.",
      originalText: "Veridian Labs India Pvt. Ltd. appoints the Employee...",
      pageNumber: 1,
      clauseReference: "Clause 1.1",
      clauseId: "emp-1-1",
      verificationStatus: "verified",
      confidenceLabel: "High",
    },
    {
      id: "ext-8834-2",
      fieldName: "Employee",
      extractedValue: "Ananya Sharma",
      originalText: "Offer of employment to Ananya Sharma as Senior Product Designer",
      pageNumber: 1,
      clauseReference: "Clause 1.1",
      clauseId: "emp-1-1",
      verificationStatus: "verified",
      confidenceLabel: "High",
    },
    {
      id: "ext-8834-3",
      fieldName: "Salary",
      extractedValue: "INR 28,00,000 per annum",
      originalText: "annual fixed compensation of INR 28,00,000, payable monthly.",
      pageNumber: 1,
      clauseReference: "Clause 1.1",
      clauseId: "emp-1-1",
      verificationStatus: "verified",
      confidenceLabel: "High",
    },
    {
      id: "ext-8834-4",
      fieldName: "Working Hours",
      extractedValue: "Mon–Fri, 9:30 AM – 6:30 PM IST",
      originalText: "Working hours are Monday to Friday, 9:30 AM to 6:30 PM IST...",
      pageNumber: 2,
      clauseReference: "Clause 2.1",
      clauseId: "emp-2-1",
      verificationStatus: "verified",
      confidenceLabel: "High",
    },
    {
      id: "ext-8834-5",
      fieldName: "Probation Period",
      extractedValue: "6 Months",
      originalText: "The Employee shall serve a probation period of six (6) months.",
      pageNumber: 1,
      clauseReference: "Clause 2.1",
      clauseId: "emp-2-1",
      verificationStatus: "verified",
      confidenceLabel: "High",
    },
    {
      id: "ext-8834-6",
      fieldName: "Notice Period",
      extractedValue: "60 Days (post confirmation)",
      originalText: "either party may terminate employment with sixty (60) days written notice.",
      pageNumber: 1,
      clauseReference: "Clause 2.1",
      clauseId: "emp-2-1",
      verificationStatus: "verified",
      confidenceLabel: "High",
    },
  ],
};

export const DEMO_CHAT_HISTORY: Record<string, ChatMessage[]> = {
  "doc-pr-8841": [
    {
      id: "msg-8841-1",
      documentId: "doc-pr-8841",
      role: "user",
      content: "Can the landlord deduct from my security deposit without showing receipts?",
      createdAt: "2026-12-10T10:15:00Z",
    },
    {
      id: "msg-8841-2",
      documentId: "doc-pr-8841",
      role: "assistant",
      content:
        "Yes. Clause 8.1 explicitly allows the Lessor to deduct painting, restoration, and alleged wear-and-tear charges at its sole assessment without furnishing itemized third-party receipts, unless you dispute the deduction in writing within 7 calendar days.",
      createdAt: "2026-12-10T10:15:04Z",
      verificationLabel: "Verified document fact",
      citations: [
        {
          pageNumber: 5,
          clauseReference: "Clause 8.1",
          clauseId: "clause-8-1",
          excerpt:
            "the Lessor may deduct painting, restoration, and alleged wear-and-tear charges at its sole assessment without furnishing itemized third-party receipts, unless disputed in writing within seven (7) calendar days.",
        },
      ],
      followUpQuestions: [
        "What happens if I leave before 24 months?",
        "Are there any penalties for paying rent late?",
      ],
    },
  ],
  "doc-pr-8839": [
    {
      id: "msg-8839-1",
      documentId: "doc-pr-8839",
      role: "user",
      content: "Are there any prior mortgages or disputes mentioned in this sale deed?",
      createdAt: "2026-12-09T16:10:00Z",
    },
    {
      id: "msg-8839-2",
      documentId: "doc-pr-8839",
      role: "assistant",
      content:
        "Insufficient evidence for a complete answer. Pages 1–6 and 8–12 do not mention active litigation, however Page 7 (Schedule II — Prior Encumbrance & Mutation Remarks) failed OCR verification with 34% confidence due to stamp overlap and handwritten notes. Please re-upload a clearer scan of Page 7 before concluding there are no encumbrances.",
      createdAt: "2026-12-09T16:10:04Z",
      verificationLabel: "Insufficient evidence",
      citations: [
        {
          pageNumber: 7,
          clauseReference: "Schedule II (Page 7)",
          clauseId: "deed-7-unreadable",
          excerpt: "Low OCR confidence (34%) — handwritten margin annotations and stamp overlap.",
        },
      ],
      followUpQuestions: ["What is the stated sale price and survey number?"],
    },
  ],
};

export const SUGGESTED_CHAT_QUESTIONS = [
  "Summarize this document.",
  "What are my main responsibilities?",
  "Find all financial obligations.",
  "Are there any cancellation penalties?",
  "What should I clarify before signing?",
];
