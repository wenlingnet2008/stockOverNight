import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import './verify-install.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const output = resolve(root, process.argv[2] ?? 'dist');
mkdirSync(output, { recursive: true });

// npm 的文件白名单是两种分发包的唯一来源；缓存使用临时目录，无需联网。
const cache = mkdtempSync(join(tmpdir(), 'overnight-pack-'));
let packed;
try {
  const npmCli = process.env.npm_execpath;
  assert.ok(npmCli && existsSync(npmCli), '请通过 npm run package 执行打包。');
  const result = spawnSync(process.execPath, [npmCli, 'pack', '--json', '--ignore-scripts',
    '--offline', '--cache', cache, '--pack-destination', output],
  { cwd: root, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `npm pack 失败：${result.stderr}`);
  [packed] = JSON.parse(result.stdout);
} finally {
  rmSync(cache, { recursive: true, force: true });
}

const allowed = /^(?:package\.json|README\.md|INSTALL\.md|index\.js|client\.js|icon\.svg|cordis\.patch\.yml|lib\/[^/]+\.js|locale\/[^/]+\.json|docs\/[^/]+\.md|scripts\/(?:verify-install|package)\.mjs)$/;
for (const file of packed.files) {
  assert.ok(allowed.test(file.path), `意外的分发文件：${file.path}`);
}
for (const required of ['package.json', 'index.js', 'client.js', 'cordis.patch.yml', 'INSTALL.md',
  'docs/V2.2.md', 'lib/study-report.js', 'lib/study-export.js', 'lib/study-attribution.js',
  'lib/study-statistics.js', 'lib/study-selection.js', 'lib/study-store.js', 'lib/study-collect.js', 'lib/study-scheduler.js',
  'lib/database.js', 'lib/chat-trading.js', 'lib/trading-service.js', 'scripts/verify-install.mjs']) {
  assert.ok(packed.files.some(file => file.path === required), `安装包缺少 ${required}`);
}

// 使用标准 ZIP/DEFLATE，Windows、macOS 和 Linux 均可解压；不依赖 zip 命令或第三方库。
const crcTable = Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value & 1) ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
const localParts = [], centralParts = [];
let offset = 0;
const entries = [...packed.files].sort((a, b) => a.path.localeCompare(b.path, 'en'));
for (const file of entries) {
  const name = Buffer.from(`${pkg.name}/${file.path}`, 'utf8');
  const data = readFileSync(join(root, file.path));
  const compressed = deflateRawSync(data, { level: 9 });
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4); // ZIP 2.0
  local.writeUInt16LE(0x800, 6); // UTF-8
  local.writeUInt16LE(8, 8); // DEFLATE
  local.writeUInt16LE(33, 12); // 固定日期 1980-01-01
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26);
  localParts.push(local, name, compressed);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x800, 8);
  central.writeUInt16LE(8, 10);
  central.writeUInt16LE(33, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(offset, 42);
  centralParts.push(central, name);
  offset += local.length + name.length + compressed.length;
}
const centralDirectory = Buffer.concat(centralParts);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(entries.length, 8);
end.writeUInt16LE(entries.length, 10);
end.writeUInt32LE(centralDirectory.length, 12);
end.writeUInt32LE(offset, 16);
const zipName = `${pkg.name}-${pkg.version}.zip`;
writeFileSync(join(output, zipName), Buffer.concat([...localParts, centralDirectory, end]));
const archives = [zipName, packed.filename];
const checksums = archives.map(name => `${createHash('sha256').update(readFileSync(join(output, name))).digest('hex')}  ${name}`);
writeFileSync(join(output, 'SHA256SUMS.txt'), checksums.join('\n') + '\n');
writeFileSync(join(output, 'INSTALL.md'), readFileSync(join(root, 'INSTALL.md')));
for (const name of [...archives, 'SHA256SUMS.txt', 'INSTALL.md']) console.log(join(output, name));
console.log(`已打包 ${entries.length} 个文件；将 ZIP 发给其他电脑，解压后通过 Harness 添加 ${pkg.name} 目录。`);
