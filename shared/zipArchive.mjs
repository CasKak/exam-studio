import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const LOCAL_FILE_HEADER_SIG = 0x04034b50;
const CENTRAL_DIR_HEADER_SIG = 0x02014b50;
const END_OF_CENTRAL_DIR_SIG = 0x06054b50;
const FLAG_UTF8 = 0x0800;
const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;

const DEFAULT_MAX_ENTRIES = 2000;
const DEFAULT_MAX_TOTAL_BYTES = 100 * 1024 * 1024; // 100 MiB

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Normalizes and validates a relative POSIX ZIP entry path to prevent Zip-Slip.
 */
export function sanitizeZipEntryName(rawName, allowDirectory = false) {
  if (typeof rawName !== 'string' || rawName.length === 0) {
    throw new Error('ZIP 条目路径为空。');
  }
  if (rawName.includes('\0')) {
    throw new Error(`ZIP 条目路径包含非法空字符：${rawName}`);
  }

  const normalized = rawName.replace(/\\/g, '/');
  const isDir = normalized.endsWith('/');
  if (isDir && !allowDirectory) {
    throw new Error(`不允许写入目录条目：${rawName}`);
  }
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
    throw new Error(`ZIP 条目包含非法绝对路径：${rawName}`);
  }

  const trimmed = isDir ? normalized.slice(0, -1) : normalized;
  const segments = trimmed.split('/').filter((s) => s.length > 0);
  if (segments.length === 0) {
    throw new Error(`ZIP 条目路径无效：${rawName}`);
  }
  for (const seg of segments) {
    if (seg === '.' || seg === '..') {
      throw new Error(`ZIP 条目包含非法路径穿越片段：${rawName}`);
    }
  }

  const clean = segments.join('/');
  return isDir ? `${clean}/` : clean;
}

/**
 * Encodes a list of `{ name, data }` entries into a standard PKZIP Buffer.
 */
export function createZipBuffer(entries) {
  if (!Array.isArray(entries)) {
    throw new Error('createZipBuffer 需要条目数组。');
  }

  const normalizedEntries = entries
    .map((entry) => {
      const name = sanitizeZipEntryName(entry.name, false);
      const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
      return { name, data };
    })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const seen = new Set();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  // Deterministic DOS timestamp (2026-01-01 00:00:00)
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;

  for (const entry of normalizedEntries) {
    if (seen.has(entry.name)) {
      throw new Error(`ZIP 条目重复：${entry.name}`);
    }
    seen.add(entry.name);

    const nameBuf = Buffer.from(entry.name, 'utf8');
    const crc = computeCrc32(entry.data);
    const uncompressedSize = entry.data.length;

    const deflated = zlib.deflateRawSync(entry.data, { level: 9 });
    const useDeflate = deflated.length < uncompressedSize;
    const method = useDeflate ? METHOD_DEFLATE : METHOD_STORE;
    const payload = useDeflate ? deflated : entry.data;
    const compressedSize = payload.length;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(LOCAL_FILE_HEADER_SIG, 0);
    localHeader.writeUInt16LE(20, 4); // version needed to extract (2.0)
    localHeader.writeUInt16LE(FLAG_UTF8, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressedSize, 18);
    localHeader.writeUInt32LE(uncompressedSize, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra length

    localParts.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(CENTRAL_DIR_HEADER_SIG, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(FLAG_UTF8, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressedSize, 20);
    centralHeader.writeUInt32LE(uncompressedSize, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk number start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(END_OF_CENTRAL_DIR_SIG, 0);
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // start disk
  eocd.writeUInt16LE(normalizedEntries.length, 8);
  eocd.writeUInt16LE(normalizedEntries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

function findEocdOffset(buf) {
  const minEocd = 22;
  if (buf.length < minEocd) return -1;
  const maxScan = Math.min(buf.length, 65535 + minEocd);
  const start = buf.length - minEocd;
  const stop = buf.length - maxScan;

  for (let i = start; i >= stop; i--) {
    if (buf.readUInt32LE(i) === END_OF_CENTRAL_DIR_SIG) {
      const commentLen = buf.readUInt16LE(i + 20);
      if (i + minEocd + commentLen === buf.length) {
        return i;
      }
    }
  }
  return -1;
}

/**
 * Extracts a ZIP archive (file path or Buffer) safely into `destDir`.
 * Enforces Zip-Slip protection, CRC-32 validation, and size/count limits.
 */
export function extractZipToDirectory(zipSource, destDir, options = {}) {
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;

  const buf = Buffer.isBuffer(zipSource) ? zipSource : fs.readFileSync(zipSource);
  if (buf.length < 22) {
    throw new Error('ZIP 文件长度过短，格式无效。');
  }

  const eocdOffset = findEocdOffset(buf);
  if (eocdOffset < 0) {
    throw new Error('未找到有效的 ZIP 中央目录结束标记（EOCD）。');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const centralDirSize = buf.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buf.readUInt32LE(eocdOffset + 16);

  if (totalEntries > maxEntries) {
    throw new Error(`ZIP 条目数超过安全上限（${totalEntries} > ${maxEntries}）。`);
  }
  if (centralDirOffset + centralDirSize > eocdOffset) {
    throw new Error('ZIP 中央目录偏移越界，文件已损坏。');
  }

  const resolvedDest = path.resolve(destDir);
  fs.mkdirSync(resolvedDest, { recursive: true });
  const destPrefix = resolvedDest.endsWith(path.sep) ? resolvedDest : `${resolvedDest}${path.sep}`;

  const extractedFiles = [];
  let totalUncompressed = 0;
  let cursor = centralDirOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > centralDirOffset + centralDirSize) {
      throw new Error('ZIP 中央目录条目截断。');
    }
    if (buf.readUInt32LE(cursor) !== CENTRAL_DIR_HEADER_SIG) {
      throw new Error('ZIP 中央目录签名无效。');
    }

    const flags = buf.readUInt16LE(cursor + 8);
    if ((flags & 0x0001) !== 0) {
      throw new Error('不支持加密的 ZIP 压缩包。');
    }

    const method = buf.readUInt16LE(cursor + 10);
    const expectedCrc = buf.readUInt32LE(cursor + 16);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const uncompressedSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localHeaderOffset = buf.readUInt32LE(cursor + 42);

    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLen;
    if (nameEnd + extraLen + commentLen > centralDirOffset + centralDirSize) {
      throw new Error('ZIP 条目元数据越界。');
    }

    const rawName = buf.subarray(nameStart, nameEnd).toString('utf8');
    cursor = nameEnd + extraLen + commentLen;

    const cleanName = sanitizeZipEntryName(rawName, true);
    const isDirectory = cleanName.endsWith('/');

    if (isDirectory) {
      const targetDir = path.resolve(resolvedDest, cleanName);
      if (targetDir !== resolvedDest && !targetDir.startsWith(destPrefix)) {
        throw new Error(`ZIP 目录路径越界：${rawName}`);
      }
      fs.mkdirSync(targetDir, { recursive: true });
      continue;
    }

    totalUncompressed += uncompressedSize;
    if (totalUncompressed > maxTotalBytes) {
      throw new Error(`ZIP 解压总体积超过安全上限（${maxTotalBytes} 字节）。`);
    }

    if (localHeaderOffset + 30 > buf.length) {
      throw new Error(`ZIP 本地文件头越界：${cleanName}`);
    }
    if (buf.readUInt32LE(localHeaderOffset) !== LOCAL_FILE_HEADER_SIG) {
      throw new Error(`ZIP 本地文件头签名无效：${cleanName}`);
    }

    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buf.length) {
      throw new Error(`ZIP 文件数据区截断：${cleanName}`);
    }

    const compressedSlice = buf.subarray(dataStart, dataEnd);
    let content;
    if (method === METHOD_STORE) {
      content = compressedSlice;
    } else if (method === METHOD_DEFLATE) {
      content = zlib.inflateRawSync(compressedSlice, { maxOutputLength: maxTotalBytes });
    } else {
      throw new Error(`不支持的 ZIP 压缩方式（method=${method}）：${cleanName}`);
    }

    if (content.length !== uncompressedSize) {
      throw new Error(`ZIP 文件解压长度不一致：${cleanName}`);
    }

    const actualCrc = computeCrc32(content);
    if (actualCrc !== expectedCrc) {
      throw new Error(`ZIP 文件 CRC-32 校验失败：${cleanName}`);
    }

    const targetPath = path.resolve(resolvedDest, cleanName);
    if (!targetPath.startsWith(destPrefix)) {
      throw new Error(`ZIP 文件路径越界：${rawName}`);
    }

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, content);
    extractedFiles.push(cleanName);
  }

  return {
    files: extractedFiles,
    totalBytes: totalUncompressed,
  };
}
