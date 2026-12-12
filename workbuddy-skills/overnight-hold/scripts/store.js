/**
 * 极小的本地状态层：目录、JSON 快照与 JSONL 日志。
 * 写入使用「临时文件 + rename」，进程中断不会留下半个 JSON 文件。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";

/** 确保目录存在。 */
export function ensureDir(dir) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

/** 读取 JSON；文件缺失或损坏时返回 fallback，不中断工具调用。 */
export function readJson(file, fallback = null) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

/** 原子写入 JSON。 */
export function writeJsonAtomic(file, value) {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  renameSync(tmp, file);
  return file;
}

/** 追加 JSONL 行。 */
export function appendJsonl(file, rows) {
  const text = rows.map((row) => JSON.stringify(row)).join("\n");
  appendFileSync(file, `${text}\n`, "utf8");
  return rows.length;
}

/** 读取 JSONL；坏行跳过并在返回值的 skipped 中计数。 */
export function readJsonl(file) {
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return { rows: [], skipped: 0 };
  }
  const rows = [];
  let skipped = 0;
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      rows.push(JSON.parse(trimmed));
    } catch {
      skipped += 1;
    }
  }
  return { rows, skipped };
}

/** 目录下按名称倒序排列的文件（快照命名以日期开头，天然按时间排序）。 */
export function listFilesNewestFirst(dir) {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort()
      .reverse()
      .map((name) => join(dir, name));
  } catch {
    return [];
  }
}
