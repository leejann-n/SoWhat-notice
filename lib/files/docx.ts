// FR-03 Word(.docx) 읽기. mammoth가 만든 HTML을 글자로 바꾼다: 표는 "칸 | 칸", 링크는 "글자 (주소)".

const BLOCK = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "BLOCKQUOTE", "TABLE", "SECTION"]);

const squash = (text: string) => text.replace(/\s+/g, " ").trim();

function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof Element)) return "";
  if (node.tagName === "BR") return " ";
  const inner = [...node.childNodes].map(inline).join("");
  if (node.tagName === "A") {
    const href = node.getAttribute("href") ?? "";
    const label = squash(inner);
    return /^https?:\/\//i.test(href) && label !== href ? `${inner} (${href})` : inner;
  }
  // 칸 안의 문단은 이어 붙여 한 줄로 만든다
  return BLOCK.has(node.tagName) ? ` ${inner} ` : inner;
}

function lines(node: Node, out: string[]) {
  for (const child of node.childNodes) {
    if (!(child instanceof Element)) {
      const text = squash(child.textContent ?? "");
      if (text) out.push(text);
      continue;
    }
    if (child.tagName === "TABLE") {
      for (const row of child.querySelectorAll("tr")) {
        const cells = [...row.children].map((cell) => squash(inline(cell)));
        if (cells.some(Boolean)) out.push(cells.join(" | "));
      }
    } else if (child.tagName === "UL" || child.tagName === "OL") {
      for (const li of child.children) {
        const text = squash(inline(li));
        if (text) out.push(`- ${text}`);
      }
    } else if (BLOCK.has(child.tagName) && child.querySelector("table, ul, ol")) {
      lines(child, out);
    } else {
      const text = squash(inline(child));
      if (text) out.push(text);
    }
  }
}

export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out: string[] = [];
  lines(doc.body, out);
  return out.join("\n");
}

/** .docx 파일을 글자로 읽는다. mammoth는 이 화면에서 처음 쓸 때만 불러온다 */
export async function readDocx(data: ArrayBuffer): Promise<string> {
  const mammoth = await import("mammoth/mammoth.browser");
  const { value } = await mammoth.convertToHtml({ arrayBuffer: data });
  return htmlToText(value);
}
