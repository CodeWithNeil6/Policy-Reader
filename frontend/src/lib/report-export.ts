import type { AnalysisReportExport } from "@/types/policy-reader";

export function downloadReportAsPrintableHtml(report: AnalysisReportExport): void {
  const esc = (s: string | null | undefined) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${esc(report.overview.documentName)} — Policy Reader Report</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #1A1C1A; max-width: 820px; margin: 32px auto; padding: 0 20px; line-height: 1.5; }
    h1 { font-size: 22px; margin-bottom: 4px; color: #062516; }
    h2 { font-size: 16px; border-bottom: 1px solid #C2C8C1; padding-bottom: 6px; margin-top: 24px; color: #062516; }
    .meta { font-family: monospace; font-size: 12px; color: #424843; }
    .warn { background: #FEF0D6; border: 1px solid #8F4F00; padding: 12px; border-radius: 8px; margin: 16px 0; color: #4A2500; }
    .card { border: 1px solid #C2C8C1; border-radius: 8px; padding: 12px; margin-bottom: 12px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #EEEEEB; }
    .high { background: #FFDAD6; color: #410002; }
    .medium { background: #FEF0D6; color: #4A2500; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #C2C8C1; padding: 8px; text-align: left; font-size: 13px; }
    th { background: #F4F4F0; }
    .disclaimer { font-size: 12px; color: #424843; background: #F4F4F0; padding: 12px; border-radius: 8px; margin-top: 24px; }
  </style>
</head>
<body>
  <div class="meta">POLICY READER — DOCUMENT INTELLIGENCE REPORT · GENERATED ${esc(new Date(report.generatedAt).toLocaleString())}</div>
  <h1>${esc(report.overview.documentName)}</h1>
  <div class="meta">${esc(report.overview.documentType)} · ${report.overview.coverage.pagesProcessed} / ${report.overview.coverage.totalPages} PAGES PROCESSED · ${esc(report.overview.coverage.verificationStatus)}</div>
  ${report.warningNotice ? `<div class="warn"><strong>Warning:</strong> ${esc(report.warningNotice)}</div>` : ""}
  <h2>1. Executive Summary</h2>
  <p>${esc(report.overview.executiveSummary)}</p>
  <h2>2. Findings & Review Priorities</h2>
  ${report.findings
    .map(
      (f) => `
    <div class="card">
      <div><span class="badge ${f.priority === "high" ? "high" : f.priority === "medium" ? "medium" : ""}">${esc(f.priority.toUpperCase())}</span> <strong>${esc(f.title)}</strong> <span class="meta">(Page ${f.pageNumber}, ${esc(f.clauseReference)})</span></div>
      <p><strong>Explanation:</strong> ${esc(f.simplifiedExplanation)}</p>
      <p><strong>Original Clause:</strong> &ldquo;${esc(f.originalClause)}&rdquo;</p>
      <p><strong>Suggested Clarification:</strong> ${esc(f.suggestedClarification)}</p>
    </div>`
    )
    .join("")}
  <h2>3. Extracted Information</h2>
  <table>
    <thead><tr><th>Field</th><th>Value</th><th>Source</th><th>Status</th></tr></thead>
    <tbody>
      ${report.extractedFields
        .map(
          (e) =>
            `<tr><td>${esc(e.fieldName)}</td><td>${esc(e.extractedValue ?? "Not available")}</td><td>${e.pageNumber ? `Page ${e.pageNumber} · ${esc(e.clauseReference)}` : "—"}</td><td>${esc(e.verificationStatus)}</td></tr>`
        )
        .join("")}
    </tbody>
  </table>
  <div class="disclaimer"><strong>Legal Disclaimer:</strong> ${esc(report.disclaimer)}</div>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const w = window.open(url, "_blank", "noopener,noreferrer");
  if (w) {
    w.addEventListener("load", () => {
      w.print();
    });
  } else {
    const a = window.document.createElement("a");
    a.href = url;
    a.download = `${report.overview.documentName.replace(/\.[^.]+$/, "")}_report.html`;
    a.click();
  }
}
