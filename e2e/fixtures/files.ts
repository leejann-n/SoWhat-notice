// E2E용 PDF·Word 파일을 코드로 만든다(저장소에 바이너리를 두지 않는다). 모두 진짜 파일 형식이다.
import JSZip from "jszip";

/** PDF 한 쪽: 쪽 내용(content stream)과, 있으면 링크 주소 */
interface PdfPage {
  content: string;
  link?: string;
}

/** 표준 글꼴(Helvetica)만 쓰는 최소 PDF. 글자가 있는 쪽은 영문으로 쓴다(글꼴을 넣지 않으려고) */
export function buildPdf(pages: PdfPage[]): Buffer {
  const objects: string[] = [];
  const pageIds = pages.map((_, i) => 4 + i * 2);
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  pages.forEach((page, i) => {
    const id = 4 + i * 2;
    const annots = page.link
      ? ` /Annots [<< /Type /Annot /Subtype /Link /Rect [50 640 300 660] /Border [0 0 0] /A << /S /URI /URI (${page.link}) >> >>]`
      : "";
    objects[id] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R${annots} >>`;
    objects[id + 1] = `<< /Length ${Buffer.byteLength(page.content, "latin1")} >>\nstream\n${page.content}\nendstream`;
  });

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(out, "latin1");
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) out += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const textContent = (lines: string[]) =>
  `BT /F1 14 Tf 50 780 Td 20 TL ${lines.map((line) => `(${line}) Tj T*`).join(" ")} ET`;

export const TEXT_PDF_LINES = [
  "Please submit the project document by December 9 at 12:30 PM.",
  "Write the title in the form [Name] Project document submission.",
  "Apply with the Google form linked below.",
];
export const TEXT_PDF_LINK = "https://forms.gle/abc123";

/** 글자가 있는 PDF (링크 포함). pages쪽 */
export function textPdf(pages = 1): Buffer {
  return buildPdf(
    Array.from({ length: pages }, (_, i) => ({
      content: textContent(TEXT_PDF_LINES),
      link: i === 0 ? TEXT_PDF_LINK : undefined,
    })),
  );
}

/** 글자가 없고 그림(회색 사각형)만 있는 스캔본 모양 PDF. pages쪽 */
export function scanPdf(pages: number): Buffer {
  return buildPdf(Array.from({ length: pages }, () => ({ content: "0.6 g 60 80 475 680 re f 0.2 g 120 400 350 40 re f" })));
}

const esc = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const paragraph = (text: string) => `<w:p><w:r><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
const cell = (text: string) => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${paragraph(text)}</w:tc>`;
const row = (cells: string[]) => `<w:tr>${cells.map(cell).join("")}</w:tr>`;

/** 문단 두 개와 표(2×3)가 있는 .docx */
export async function docxWithTable(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraph(
      "12월 프로젝트 문서 제출 안내입니다.",
    )}<w:tbl>${row(["항목", "마감", "방법"])}${row(["보고서", "12월 9일 12:30", "질문게시판"])}</w:tbl>${paragraph(
      "문의는 단톡방에 남겨 주세요.",
    )}<w:sectPr/></w:body></w:document>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}
