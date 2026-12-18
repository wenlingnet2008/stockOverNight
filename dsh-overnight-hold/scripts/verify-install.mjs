import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { ifindStatus, setupMessage } from '../lib/ifind-setup.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const [major, minor] = process.versions.node.split('.').map(Number);
assert.ok(major >= 24 || (major === 22 && minor >= 19),
  `当前 Node.js ${process.versions.node} 不兼容，请使用 22.19+（22 系列）或 24+。`);
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const files = [
  pkg.main, 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'INSTALL.md',
  'locale/zh.json', 'locale/en.json', 'scripts/verify-install.mjs', 'scripts/package.mjs',
  ...readdirSync(join(root, 'lib')).filter(name => name.endsWith('.js')).map(name => `lib/${name}`),
];
for (const file of files) {
  const contents = readFileSync(resolve(root, file), 'utf8');
  assert.ok(contents.length, `${file} 为空`);
  if (file.endsWith('.json')) JSON.parse(contents);
  if (/\.m?js$/.test(file)) {
    const result = spawnSync(process.execPath, ['--check', resolve(root, file)], { encoding: 'utf8' });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, `${file} 语法检查失败：${result.stderr}`);
  }
}
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
try {
  db.exec('CREATE TABLE verify_runtime (value INTEGER); INSERT INTO verify_runtime VALUES (1)');
  assert.equal(db.prepare('SELECT value FROM verify_runtime').get().value, 1);
} finally {
  db.close();
}
console.log(`${pkg.name} v${pkg.version}：必要文件、JavaScript 语法与 Node.js ${process.versions.node} 的 SQLite 支持通过。`);
const setup = ifindStatus();
console.log('同花顺 iFinD（可选，本地检查）', setup.ready
  ? `技能已安装 ${setup.version}，API 密钥已配置。可在策略设置中验证连接。`
  : setupMessage(setup));
console.log('请在 DeepSeek Harness → Plugins → Add plugin 中选择本目录，再启用插件验证宿主加载。');
