/** JSON-LD an toàn để chèn vào <script>: chặn "</script>" trong nội dung người dùng nhập. */
export function jsonLdHtml(data: unknown): { __html: string } {
  return { __html: JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') };
}
