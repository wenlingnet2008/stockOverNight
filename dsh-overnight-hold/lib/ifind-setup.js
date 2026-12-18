/** iFinD 安装和密钥检查仅在宿主执行。界面、聊天和推荐记录只接收脱敏状态。 */
import { randomUUID } from "node:crypto";
import { accessSync, constants, lstatSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const skill = "ifind-finance-data";
// 仅此类固定的提示可以经 RPC 返回，文件内容与网络异常不传至界面。
export class IfindSetupError extends Error {}

function clean(value) {
  if (typeof value !== "string") return "";
  const token = value.trim();
  if (!/^[!-~]{10,8192}$/.test(token) || /^(?:your[-_]?(?:ifind|auth|api|mcp|token|key)|replace[-_]|example[-_]|placeholder|<|\$\{|x+$)/i.test(token)) return "";
  return token;
}

function inspectSkill(root) {
  try {
    const md = readFileSync(join(root,"SKILL.md"),"utf8").replace(/^\uFEFF/,"");
    const header = /^---\s*\r?\n([\s\S]*?)\r?\n---/m.exec(md)?.[1] ?? "";
    if (!/^name:\s*["']?ifind-finance-data["']?\s*$/m.test(header)) return null;
    const script = ["call-node.js","call.py"].some(file => {
      try {
        const path = join(root,"scripts",file);
        accessSync(path,constants.R_OK);
        const stat = statSync(path);
        return stat.isFile() && stat.size > 0;
      } catch { return false; }
    });
    if (!script) return null;
    return { root, version: /^\s*version:\s*["']?(\d+(?:\.\d+){1,3})["']?\s*$/m.exec(header)?.[1] ?? "" };
  } catch { return null; }
}

function readConfig(file) {
  try {
    const raw = readFileSync(file,"utf8");
    const value = JSON.parse(raw.replace(/^\uFEFF/,""));
    if (!value || typeof value !== "object" || Array.isArray(value)) return { issue:"invalid" };
    return { value, raw, token:clean(value.auth_token) };
  } catch (error) {
    if (error.code === "ENOENT") return {value:{}};
    return { issue:error instanceof SyntaxError ? "invalid" : "unreadable" };
  }
}

function inspect() {
  const env = process.env;
  const custom = env.IFIND_MCP_CONFIG && resolve(env.IFIND_MCP_CONFIG);
  const roots = [".agents",".codex",".dsh"].map(dir=>join(homedir(),dir,"skills",skill));
  if (custom && basename(dirname(custom)) === "config" && basename(custom) === "mcp_config.json") roots.unshift(dirname(dirname(custom)));
  if (env.IFIND_SKILL_DIR) roots.splice(0,roots.length,resolve(env.IFIND_SKILL_DIR));
  const installed = [...new Set(roots)].map(inspectSkill).filter(Boolean);
  const source = env.IFIND_MCP_KEY ? "env" : custom ? "custom" : "skill";
  let selected = installed[0], config = {};
  if (source === "env") config = {token:clean(env.IFIND_MCP_KEY)};
  else if (custom) config = readConfig(custom);
  else for (const item of installed) {
    const candidate = readConfig(join(item.root,"config","mcp_config.json"));
    if (item === selected || candidate.token) { selected = item; config = candidate; }
    if (candidate.token) break;
  }
  const file = selected && join(selected.root,"config","mcp_config.json");
  const status = {
    installed: !!selected, version: selected?.version ?? "", configured: !!config.token, source,
    ready: !!selected && !!config.token, canSave: !!selected && source === "skill" && !config.issue,
    issue: !selected ? "skill" : config.issue || (!config.token ? "key" : ""),
  };
  return { status, file, config };
}

export const ifindStatus = () => inspect().status;

export function setupMessage(status) {
  if (!status.installed) return "未检测到完整的同花顺 iFinD 技能 ifind-finance-data，请先安装并配置 API 密钥。";
  if (status.issue === "invalid") return "iFinD 密钥配置文件不是有效的 JSON 对象，请检查 mcp_config.json。";
  if (status.issue === "unreadable") return "无法读取 iFinD 密钥配置文件，请检查文件权限。";
  if (!status.configured) return "请先在「策略设置 → iFinD 基本面」配置同花顺 iFinD MCP API 密钥。";
  return "";
}

export function requireIfindKey() {
  const { status, config } = inspect();
  if (!status.ready) throw new IfindSetupError(setupMessage(status) + " 也可关闭 iFinD 基本面后重新选股。");
  return config.token;
}

// 仅修改技能自己的配置，保留其他字段。外部环境变量、用户指定的配置文件由用户独立管理。
function writeConfig(file, config, token) {
  const dir = dirname(file);
  const temp = join(dir,".mcp-" + randomUUID() + ".tmp");
  let created = false;
  try {
    mkdirSync(dir,{recursive:true,mode:0o700});
    if (lstatSync(dir).isSymbolicLink()) throw new Error();
    try {
      if (!lstatSync(file).isFile()) throw new Error();
    } catch (e) { if (e.code !== "ENOENT") throw e; }
    writeFileSync(temp,JSON.stringify({...config.value,auth_token:token},null,2)+"\n",{flag:"wx",mode:0o600});
    created = true;
    renameSync(temp,file);
  } catch {
    if (created) try { unlinkSync(temp); } catch {}
    throw new IfindSetupError("无法保存 iFinD API 密钥，请检查技能配置目录和写入权限。");
  }
}

// 只有本人在工作台主动提交时才调用。验证失败、文件变动或来源改变均不覆盖原配置。
export async function saveIfindKey(input, verify) {
  const { status, file, config } = inspect();
  if (!status.canSave) throw new IfindSetupError(status.installed && status.source !== "skill"
    ? "当前密钥由宿主环境管理，请在原配置中更新。" : setupMessage(status));
  const token = clean(input);
  if (!token) throw new IfindSetupError("请填写完整的 iFinD MCP API 密钥，不能使用占位符。");
  await verify(token);
  const current = inspect();
  if (!current.status.canSave || current.file !== file || current.config.raw !== config.raw)
    throw new IfindSetupError("验证期间 iFinD 配置已改变，请重新检查后再保存。");
  writeConfig(file,config,token);
  return ifindStatus();
}
