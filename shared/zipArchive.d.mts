export interface ZipInputEntry {
  name: string;
  data: Buffer | Uint8Array | string;
}

export interface ExtractZipOptions {
  maxEntries?: number;
  maxTotalBytes?: number;
}

export interface ExtractZipResult {
  files: string[];
  totalBytes: number;
}

export function computeCrc32(buf: Buffer | Uint8Array): number;
export function sanitizeZipEntryName(rawName: string, allowDirectory?: boolean): string;
export function createZipBuffer(entries: ZipInputEntry[]): Buffer;
export function extractZipToDirectory(
  zipSource: string | Buffer,
  destDir: string,
  options?: ExtractZipOptions,
): ExtractZipResult;
