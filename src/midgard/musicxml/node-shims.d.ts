/** Ambient shims so MusicXML CLIs compile without installing @types/node. */
declare module 'node:fs' {
  export function readFileSync(path: string): Uint8Array;
  export function writeFileSync(path: string, data: string | Uint8Array, encoding?: string): void;
  export function mkdirSync(path: string, options?: { recursive?: boolean }): void;
  export function existsSync(path: string): boolean;
}
declare module 'node:path' {
  export function join(...parts: string[]): string;
}

declare const process: {
  cwd(): string;
  exit(code?: number): never;
};

declare const Buffer: {
  from(data: Uint8Array): { toString(enc: string): string };
};
