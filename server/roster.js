/**
 * 净界 CleanBoard · 零依赖表格解析
 * 支持 .xlsx（ZIP + XML，自研解析）与 .csv / .txt（UTF-8）
 * 说明：不引入 SheetJS 等第三方库，避免赛事现场断网、供应链与授权问题。
 */
import zlib from 'node:zlib';

class RosterError extends Error {}

const NAME_ALIASES = ['姓名', '名字', '学生姓名', '成员姓名', 'name', 'studentname'];
const SNO_ALIASES = ['学号', '学籍号', '学生学号', 'studentno', 'studentid', 'sno', 'id'];

function norm(value) {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/[\s\u3000]+/g, '')
    .trim()
    .toLowerCase();
}

function unescapeXml(value) {
  return String(value)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&');
}

/* ------------------------------ ZIP ------------------------------ */

function openZip(buf) {
  let eocd = -1;
  const min = Math.max(0, buf.length - 66_000);
  for (let i = buf.length - 22; i >= min; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new RosterError('文件不是有效的 xlsx（未找到 ZIP 结构）');

  const count = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  const files = new Map();

  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > buf.length || buf.readUInt32LE(offset) !== 0x02014b50) break;
    const method = buf.readUInt16LE(offset + 10);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = buf.toString('utf8', offset + 46, offset + 46 + nameLen);
    files.set(name, { method, compressedSize, localOffset });
    offset += 46 + nameLen + extraLen + commentLen;
  }

  return {
    names: [...files.keys()],
    read(name) {
      const info = files.get(name);
      if (!info) return null;
      const lh = info.localOffset;
      if (buf.readUInt32LE(lh) !== 0x04034b50) return null;
      const nameLen = buf.readUInt16LE(lh + 26);
      const extraLen = buf.readUInt16LE(lh + 28);
      const start = lh + 30 + nameLen + extraLen;
      const data = buf.subarray(start, start + info.compressedSize);
      if (info.method === 0) return data;
      if (info.method === 8) return zlib.inflateRawSync(data);
      throw new RosterError('xlsx 使用了不支持的压缩算法');
    },
  };
}

/* ------------------------------ XLSX ------------------------------ */

function colIndex(ref) {
  const letters = String(ref).replace(/[^A-Z]/gi, '').toUpperCase();
  let index = 0;
  for (const ch of letters) index = index * 26 + (ch.charCodeAt(0) - 64);
  return index - 1;
}

function parseSharedStrings(xml) {
  const out = [];
  for (const match of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    const texts = [...match[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => unescapeXml(m[1]));
    out.push(texts.join(''));
  }
  return out;
}

function parseSheet(xml, shared) {
  const rows = [];
  for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cellMatch[1] || '';
      const inner = cellMatch[2] || '';
      const refMatch = /r="([A-Z]+\d+)"/.exec(attrs);
      const typeMatch = /t="([^"]+)"/.exec(attrs);
      const idx = refMatch ? Math.max(0, colIndex(refMatch[1])) : cells.length;
      const type = typeMatch ? typeMatch[1] : 'n';

      let value = '';
      if (type === 'inlineStr') {
        value = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => unescapeXml(m[1])).join('');
      } else {
        const v = /<v[^>]*>([\s\S]*?)<\/v>/.exec(inner);
        if (v) {
          value = type === 's' ? (shared[Number(v[1])] ?? '') : unescapeXml(v[1]);
        }
      }
      cells[idx] = value;
    }
    rows.push(cells.map((v) => (v == null ? '' : v)));
  }
  return rows;
}

/* ------------------------------ CSV ------------------------------ */

function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const counts = [
    [',', (firstLine.match(/,/g) || []).length],
    [';', (firstLine.match(/;/g) || []).length],
    ['\t', (firstLine.match(/\t/g) || []).length],
  ].sort((a, b) => b[1] - a[1]);
  const delimiter = counts[0][1] > 0 ? counts[0][0] : ',';

  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { field += '"'; i += 1; }
        else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') { quoted = true; continue; }
    if (ch === delimiter) { row.push(field); field = ''; continue; }
    if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; continue; }
    if (ch === '\r') continue;
    field += ch;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/* ------------------------------ 表头识别 ------------------------------ */

function locateHeader(rows) {
  for (let r = 0; r < Math.min(rows.length, 12); r += 1) {
    const row = rows[r] || [];
    let nameCol = -1;
    let snoCol = -1;
    row.forEach((cell, index) => {
      const key = norm(cell);
      if (nameCol < 0 && NAME_ALIASES.includes(key)) nameCol = index;
      if (snoCol < 0 && SNO_ALIASES.includes(key)) snoCol = index;
    });
    if (nameCol >= 0 && snoCol >= 0) return { headerRow: r, nameCol, snoCol };
  }
  return null;
}

/* ------------------------------ 对外接口 ------------------------------ */

export function parseRoster(buffer, filename = 'roster.xlsx') {
  let rows;
  const isZip = buffer.length > 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;

  if (isZip) {
    const zip = openZip(buffer);
    const sheetName = zip.names
      .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))[0];
    if (!sheetName) throw new RosterError('xlsx 中未找到工作表');
    const sharedXml = zip.read('xl/sharedStrings.xml');
    const shared = sharedXml ? parseSharedStrings(sharedXml.toString('utf8')) : [];
    const sheetXml = zip.read(sheetName)?.toString('utf8');
    if (!sheetXml) throw new RosterError('无法读取工作表内容');
    rows = parseSheet(sheetXml, shared);
  } else {
    const text = buffer.toString('utf8');
    if (text.includes('\u0000')) {
      throw new RosterError('暂不支持该格式，请在 WPS / Excel 中另存为 .xlsx 或 .csv 后重试');
    }
    rows = parseCsv(text);
  }

  const header = locateHeader(rows);
  if (!header) {
    throw new RosterError('未找到「姓名」「学号」表头，请确保表格首行包含这两列');
  }

  const entries = [];
  const seen = new Set();
  const duplicates = [];
  let skipped = 0;

  for (let r = header.headerRow + 1; r < rows.length; r += 1) {
    const row = rows[r] || [];
    const name = String(row[header.nameCol] ?? '').replace(/\s+/g, '').trim();
    const sno = String(row[header.snoCol] ?? '').replace(/\s+/g, '').trim();
    if (!name && !sno) continue;
    if (!name || !sno) { skipped += 1; continue; }
    if (name.length > 30 || sno.length > 40) { skipped += 1; continue; }
    const key = `${sno}::${name}`;
    if (seen.has(key)) { duplicates.push({ name, studentNo: sno }); continue; }
    seen.add(key);
    entries.push({ name, studentNo: sno });
    if (entries.length >= 3000) break;
  }

  if (!entries.length) throw new RosterError('名单中没有解析到有效数据，请检查姓名与学号列');

  return {
    filename,
    entries,
    duplicates,
    skipped,
    totalRows: rows.length,
    header: { nameCol: header.nameCol, studentNoCol: header.snoCol, row: header.headerRow + 1 },
  };
}

export function parseCsvText(text) {
  return parseCsv(text);
}

export { RosterError };
