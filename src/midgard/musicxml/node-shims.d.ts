/** Ambient shims so the G2 CLI compiles without installing @types/node. */
declare module 'node:fs' {
  export function readFileSync(path: string): Uint8Array;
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
