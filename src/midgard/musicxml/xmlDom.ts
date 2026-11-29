/**
 * XML document access for MusicXML.
 * Prefers native DOMParser; provides a minimal Element-compatible fallback
 * so Node verification can run without installing a DOM package.
 */

export interface XmlElementLike {
  readonly tagName: string;
  readonly localName: string;
  readonly children: readonly XmlElementLike[];
  readonly textContent: string;
  getAttribute(name: string): string | null;
  elements(): XmlElementLike[];
  element(name: string): XmlElementLike | null;
  elementsNamed(name: string): XmlElementLike[];
}

export interface XmlDocumentLike {
  readonly documentElement: XmlElementLike | null;
  readonly parseError: string | null;
}

class MiniElement implements XmlElementLike {
  tagName: string;
  localName: string;
  attrs: Record<string, string>;
  childNodes: MiniElement[];
  textParts: string[];

  constructor(name: string, attrs: Record<string, string> = {}) {
    this.tagName = name;
    this.localName = name.includes(':') ? name.slice(name.indexOf(':') + 1) : name;
    this.attrs = attrs;
    this.childNodes = [];
    this.textParts = [];
  }

  get children(): readonly XmlElementLike[] {
    return this.childNodes;
  }

  get textContent(): string {
    if (this.childNodes.length === 0) return this.textParts.join('');
    let s = this.textParts.join('');
    for (const c of this.childNodes) s += c.textContent;
    return s;
  }

  getAttribute(name: string): string | null {
    return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name]! : null;
  }

  elements(): XmlElementLike[] {
    return this.childNodes.slice();
  }

  element(name: string): XmlElementLike | null {
    const want = name.toLowerCase();
    return this.childNodes.find((c) => c.localName.toLowerCase() === want) ?? null;
  }

  elementsNamed(name: string): XmlElementLike[] {
    const want = name.toLowerCase();
    return this.childNodes.filter((c) => c.localName.toLowerCase() === want);
  }
}

function parseAttributes(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    attrs[m[1]!] = m[2] ?? m[3] ?? '';
  }
  return attrs;
}

/**
 * Minimal stack XML parser (MusicXML-sized documents; no DTD expansion).
 * Strips DOCTYPE before parse. Not a general XML compliance engine.
 */
export function parseXmlMinimal(xmlText: string): XmlDocumentLike {
  let text = xmlText.replace(/^\uFEFF/, '');
  text = text.replace(/<!DOCTYPE[^>[]*(?:\[[^\]]*\])?[^>]*>/i, '');
  // Remove comments and processing instructions that can confuse the scanner.
  text = text.replace(/<!--[\s\S]*?-->/g, '');
  text = text.replace(/<\?[\s\S]*?\?>/g, '');

  const rootWrap = new MiniElement('#document');
  const stack: MiniElement[] = [rootWrap];
  const re = /<(\/)?([A-Za-z_][\w:.-]*)([^>]*)>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const idx = m.index;
    if (idx > last) {
      const chunk = text.slice(last, idx);
      if (chunk.trim()) stack[stack.length - 1]!.textParts.push(chunk);
    }
    last = re.lastIndex;
    const closing = !!m[1];
    const name = m[2]!;
    const rest = m[3] ?? '';
    const selfClosing = /\/\s*$/.test(rest);
    const attrRaw = rest.replace(/\/\s*$/, '');
    if (closing) {
      if (stack.length <= 1) {
        return { documentElement: null, parseError: `Unexpected closing tag </${name}>` };
      }
      stack.pop();
      continue;
    }
    const el = new MiniElement(name, parseAttributes(attrRaw));
    stack[stack.length - 1]!.childNodes.push(el);
    if (!selfClosing) stack.push(el);
  }
  if (stack.length !== 1) {
    return { documentElement: null, parseError: 'Unclosed XML element(s)' };
  }
  const documentElement = rootWrap.childNodes[0] ?? null;
  if (!documentElement) {
    return { documentElement: null, parseError: 'No root element' };
  }
  return { documentElement, parseError: null };
}

class DomElementAdapter implements XmlElementLike {
  constructor(private readonly el: Element) {}

  get tagName(): string {
    return this.el.tagName;
  }

  get localName(): string {
    return this.el.localName || this.el.tagName;
  }

  get children(): readonly XmlElementLike[] {
    return this.elements();
  }

  get textContent(): string {
    return this.el.textContent ?? '';
  }

  getAttribute(name: string): string | null {
    return this.el.getAttribute(name);
  }

  elements(): XmlElementLike[] {
    const out: XmlElementLike[] = [];
    for (const child of Array.from(this.el.children)) {
      out.push(new DomElementAdapter(child));
    }
    return out;
  }

  element(name: string): XmlElementLike | null {
    const want = name.toLowerCase();
    for (const child of Array.from(this.el.children)) {
      const local = (child.localName || child.tagName).toLowerCase();
      if (local === want) return new DomElementAdapter(child);
    }
    return null;
  }

  elementsNamed(name: string): XmlElementLike[] {
    const want = name.toLowerCase();
    const out: XmlElementLike[] = [];
    for (const child of Array.from(this.el.children)) {
      const local = (child.localName || child.tagName).toLowerCase();
      if (local === want) out.push(new DomElementAdapter(child));
    }
    return out;
  }
}

/** Parse MusicXML text. Uses DOMParser when available; otherwise the minimal parser. */
export function parseMusicXmlDocument(xmlText: string): XmlDocumentLike {
  if (typeof DOMParser !== 'undefined') {
    const stripped = xmlText.replace(/^\uFEFF/, '').replace(/<!DOCTYPE[^>[]*(?:\[[^\]]*\])?[^>]*>/i, '');
    const doc = new DOMParser().parseFromString(stripped, 'text/xml');
    const err = doc.querySelector('parsererror');
    if (err) {
      return {
        documentElement: null,
        parseError: err.textContent?.trim() || 'XML parse error',
      };
    }
    if (!doc.documentElement) {
      return { documentElement: null, parseError: 'No root element' };
    }
    return {
      documentElement: new DomElementAdapter(doc.documentElement),
      parseError: null,
    };
  }
  return parseXmlMinimal(xmlText);
}

export function textOf(el: XmlElementLike | null | undefined): string {
  return (el?.textContent ?? '').trim();
}

export function intOf(el: XmlElementLike | null | undefined, fallback = NaN): number {
  const t = textOf(el);
  if (!t) return fallback;
  const n = Number.parseInt(t, 10);
  return Number.isFinite(n) ? n : fallback;
}
