import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  computeCrc32,
  createZipBuffer,
  extractZipToDirectory,
  sanitizeZipEntryName,
} from '../zipArchive.mjs';

/**
 * Helper that builds a raw single-entry STORED ZIP without path sanitization,
 * allowing tests to verify extractZipToDirectory's Zip-Slip and flag defenses.
 */
function buildRawZipWithUnsafeName(
  rawName: string,
  payload: Buffer,
  options?: { flags?: number; overrideCrc?: number; overrideUncompressedSize?: number },
): Buffer {
  const nameBuf = Buffer.from(rawName, 'utf8');
  const crc = options?.overrideCrc ?? computeCrc32(payload);
  const flags = options?.flags ?? 0x0800;
  const uncompressedSize = options?.overrideUncompressedSize ?? payload.length;

  const localHeader = Buffer.alloc(30);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(flags, 6);
  localHeader.writeUInt16LE(0, 8); // STORE
  localHeader.writeUInt16LE(0, 10);
  localHeader.writeUInt16LE(0, 12);
  localHeader.writeUInt32LE(crc >>> 0, 14);
  localHeader.writeUInt32LE(payload.length, 18);
  localHeader.writeUInt32LE(uncompressedSize, 22);
  localHeader.writeUInt16LE(nameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28);

  const centralOffset = localHeader.length + nameBuf.length + payload.length;
  const centralHeader = Buffer.alloc(46);
  centralHeader.writeUInt32LE(0x02014b50, 0);
  centralHeader.writeUInt16LE(20, 4);
  centralHeader.writeUInt16LE(20, 6);
  centralHeader.writeUInt16LE(flags, 8);
  centralHeader.writeUInt16LE(0, 10); // STORE
  centralHeader.writeUInt16LE(0, 12);
  centralHeader.writeUInt16LE(0, 14);
  centralHeader.writeUInt32LE(crc >>> 0, 16);
  centralHeader.writeUInt32LE(payload.length, 20);
  centralHeader.writeUInt32LE(uncompressedSize, 24);
  centralHeader.writeUInt16LE(nameBuf.length, 28);
  centralHeader.writeUInt16LE(0, 30);
  centralHeader.writeUInt16LE(0, 32);
  centralHeader.writeUInt16LE(0, 34);
  centralHeader.writeUInt16LE(0, 36);
  centralHeader.writeUInt32LE(0, 38);
  centralHeader.writeUInt32LE(0, 42);

  const centralDirSize = centralHeader.length + nameBuf.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(centralOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([localHeader, nameBuf, payload, centralHeader, nameBuf, eocd]);
}

describe('shared/zipArchive', () => {
  const tmpDirs: string[] = [];

  function makeTmpDir(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tmpDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tmpDirs.length > 0) {
      fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
    }
  });

  it('computes IEEE 802.3 CRC-32 accurately', () => {
    expect(computeCrc32(Buffer.alloc(0))).toBe(0);
    expect(computeCrc32(Buffer.from('123456789', 'ascii'))).toBe(0xcbf43926);
    expect(computeCrc32(Buffer.from('ExamStudio 热更新', 'utf8'))).toBeGreaterThan(0);
  });

  it('round-trips both Store (tiny/incompressible) and Deflate (compressible) entries cleanly', () => {
    const outDir = makeTmpDir('exam-zip-rt-');
    const tinyBuf = Buffer.from([0x01, 0x02, 0x03]); // stored (method=0)
    const bigText = Buffer.from('ExamStudio software engineering question bank. '.repeat(200), 'utf8'); // deflated (method=8)
    const unicodeContent = Buffer.from('{"title":"软件工程智能题库"}', 'utf8');

    const zipBuf = createZipBuffer([
      { name: 'tiny.bin', data: tinyBuf },
      { name: 'nested/dir/compressible.txt', data: bigText },
      { name: 'seed/中文文件.json', data: unicodeContent },
    ]);

    // Verify PKZIP magic bytes
    expect(zipBuf.subarray(0, 4).toString('binary')).toBe('PK\x03\x04');

    // Verify that tinyBuf used STORE and bigText used DEFLATE by checking compressed size < raw size
    expect(zipBuf.length).toBeLessThan(bigText.length);

    const zipPath = path.join(outDir, 'bundle.zip');
    const extractDir = path.join(outDir, 'extracted');
    fs.writeFileSync(zipPath, zipBuf);

    const res = extractZipToDirectory(zipPath, extractDir);
    expect(res.files.sort()).toEqual([
      'nested/dir/compressible.txt',
      'seed/中文文件.json',
      'tiny.bin',
    ]);
    expect(res.totalBytes).toBe(tinyBuf.length + bigText.length + unicodeContent.length);

    expect(fs.readFileSync(path.join(extractDir, 'tiny.bin')).equals(tinyBuf)).toBe(true);
    expect(fs.readFileSync(path.join(extractDir, 'nested/dir/compressible.txt')).equals(bigText)).toBe(true);
    expect(fs.readFileSync(path.join(extractDir, 'seed/中文文件.json')).equals(unicodeContent)).toBe(true);
  });

  it('blocks Zip-Slip traversal, absolute paths, Windows drive paths, and NUL bytes', () => {
    const dangerousPaths = [
      '../escape.txt',
      'foo/../../escape.txt',
      '/etc/passwd',
      '\\Windows\\System32\\evil.dll',
      'C:/Users/evil.txt',
      'D:\\evil.txt',
      'good/file\0.txt',
    ];

    for (const bad of dangerousPaths) {
      expect(() => sanitizeZipEntryName(bad, false)).toThrow();
      expect(() => createZipBuffer([{ name: bad, data: Buffer.from('x') }])).toThrow();

      const outDir = makeTmpDir('exam-zip-slip-');
      const rawZip = buildRawZipWithUnsafeName(bad, Buffer.from('malicious'));
      expect(() => extractZipToDirectory(rawZip, outDir)).toThrow();
    }
  });

  it('rejects archives whose payload or CRC-32 has been tampered with', () => {
    const outDir = makeTmpDir('exam-zip-crc-');
    const payload = Buffer.from('integrity-protected-payload', 'utf8');
    const tamperedZip = buildRawZipWithUnsafeName('manifest.json', payload, {
      overrideCrc: (computeCrc32(payload) ^ 0x00ff00ff) >>> 0,
    });

    expect(() => extractZipToDirectory(tamperedZip, outDir)).toThrow(/CRC-32/);
  });

  it('rejects encrypted archives, excessive entry counts, and excessive uncompressed size', () => {
    const outDir = makeTmpDir('exam-zip-limits-');

    // 1. Encrypted archive (bit 0 of general purpose flag)
    const encryptedZip = buildRawZipWithUnsafeName('secret.txt', Buffer.from('secret'), {
      flags: 0x0801,
    });
    expect(() => extractZipToDirectory(encryptedZip, outDir)).toThrow(/加密/);

    // 2. Entry count exceeds maxEntries
    const multiZip = createZipBuffer([
      { name: 'a.txt', data: 'a' },
      { name: 'b.txt', data: 'b' },
      { name: 'c.txt', data: 'c' },
    ]);
    expect(() => extractZipToDirectory(multiZip, outDir, { maxEntries: 2 })).toThrow(/条目数超过安全上限/);

    // 3. Uncompressed total bytes exceeds maxTotalBytes
    const bigZip = createZipBuffer([
      { name: 'big.txt', data: Buffer.alloc(4096, 0x41) },
    ]);
    expect(() => extractZipToDirectory(bigZip, outDir, { maxTotalBytes: 1024 })).toThrow(/总体积超过安全上限/);
  });
});
