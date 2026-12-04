const SAFE_ELEMENTS = new Set([
  'article', 'section', 'div', 'span', 'main', 'header', 'footer',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'blockquote', 'b', 'strong',
  'i', 'em', 'u', 's', 'del', 'small', 'sub', 'sup', 'pre', 'code',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th',
  'br', 'hr',
]);
const INACTIVE = new Set([
  'script', 'style', 'head', 'meta', 'base', 'link', 'iframe', 'object',
  'embed', 'canvas', 'svg', 'math', 'audio', 'video', 'template', 'noscript',
  'input', 'textarea', 'button', 'select', 'option',
]);
const BLOCK = new Set([
  'article', 'section', 'div', 'main', 'header', 'footer', 'h1', 'h2', 'h3',
  'h4', 'h5', 'h6', 'p', 'blockquote', 'pre', 'ul', 'ol', 'li', 'dl', 'dt',
  'dd', 'table', 'caption', 'tr',
]);

export const escapeHtml = (text: string): string => text.replace(
  /[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
);

/**
 * Parse untrusted markup in a template (not in the live document). Only
 * build new, inert text/structural markup; never copy URL or event attributes.
 */
export function sanitizeDocumentHtml(
  html: string,
  output: 'html' | 'text',
): string {
  const template = document.createElement('template');
  // A full document parsed as an HTML fragment unwraps <head> and <body>.
  // Drop the head first so even its plain title text cannot become content.
  template.innerHTML = html.replace(/<head\b[^>]*>[\s\S]*?<\/head\s*>/giu, '');
  const chunks: string[] = [];
  function visit(node: Node, depth = 0): void {
    if (depth > 256) throw new Error('Document is nested too deeply.');
    if (node.nodeType === 3) {
      const text = node.nodeValue || '';
      chunks.push(output === 'html' ? escapeHtml(text) : text.replace(/[\t\r\n ]+/gu, ' '));
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element;
    const name = element.localName.toLowerCase();
    if (INACTIVE.has(name) || element.hasAttribute('hidden')) return;
    if (name === 'img') {
      const alternative = element.getAttribute('alt')?.trim() || '';
      if (alternative) chunks.push(output === 'html' ? escapeHtml(alternative) : alternative);
      return;
    }
    if (output === 'html' && SAFE_ELEMENTS.has(name)) {
      if (name === 'br' || name === 'hr') { chunks.push(`<${name}>`); return; }
      const dir = element.getAttribute('dir')?.toLowerCase();
      chunks.push(`<${name}${dir === 'ltr' || dir === 'rtl' || dir === 'auto' ? ` dir="${dir}"` : ''}>`);
      for (const child of element.childNodes) visit(child, depth + 1);
      chunks.push(`</${name}>`);
      return;
    }
    if (output === 'text') {
      if (BLOCK.has(name) || name === 'br' || name === 'hr') chunks.push('\n');
      if (name === 'li') chunks.push('- ');
    }
    for (const child of element.childNodes) visit(child, depth + 1);
    if (output === 'text') {
      if (BLOCK.has(name)) chunks.push('\n');
      else if ((name === 'td' || name === 'th') && element.nextElementSibling) chunks.push(' | ');
    }
  }
  for (const node of template.content.childNodes) visit(node);
  const result = chunks.join('');
  return output === 'html' ? result : result
    .replace(/[\t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
