#!/usr/bin/env node
/**
 * 腾讯行情接口 x-sa-sign 签名（gu.qq.com 前端 getSignV2）与请求封装，可反复调用。
 *
 * 规则（与页面 bundle 中的 getSignV2 一致）：
 *   1. 参数按对象键的插入顺序拼成 k=v&...，跳过 undefined 和空串，不排序；
 *   2. key = MD5(origin + method.toUpperCase()).toUpperCase()；
 *   3. sign = MD5(参数串 + "&key=" + key).toLowerCase()；
 *   4. x-appid / x-sa-v / x-sa-sign / x-timestamp 在签名后追加，不参与签名。
 *
 * 模块用法：
 *   import { buildSignedRequest, fetchStockData } from "./lib/tencent-signed.js";
 *   const req = buildSignedRequest({ app: "wzq", code: "sh600519", "fs.type": "d1",
 *     needDataType: "fs,qt", t: Date.now() });
 *   // openid 固定为 501891797088403095，无需传入。
 *   const data = await fetchStockData("sh600519", { needDataType: "fs,qt" });
 *
 * 命令行用法：
 *   node dsh-overnight-hold/lib/tencent-signed.js sh600519
 *   node dsh-overnight-hold/lib/tencent-signed.js sh600519 --fs-type d1 --need-data fs,qt
 *   node dsh-overnight-hold/lib/tencent-signed.js sh600519 --sign-only
 *   node dsh-overnight-hold/lib/tencent-signed.js sh600519 --pretty > out.json
 *   node dsh-overnight-hold/lib/tencent-signed.js --params '{"app":"wzq","code":"sh600519","fs.type":"d1","needDataType":"fs,qt","t":"1797232775447"}' --sign-only
 */
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

export const TENCENT_ORIGIN_KEYS = Object.freeze({
  wzq: "EE530E7508AB5831978E6006381898E9",
  zxg_xcx: "B833418A24C7EC2E5A534348665B9B0C",
  wzqxcx: "98FA47ACCCEC0A3C5A4768991E1D9113",
  h5: "98FA47ACCCEC0A3C5A4768991E1D9113",
  df: "34C0A93DF3AD73D4307E468317380146",
});
export const TENCENT_SIGNED_ENDPOINT = "https://proxy.finance.qq.com/cgi/cgi-bin/stockinfoquery/fs/app/get";
export const TENCENT_SIGNED_HEADERS = Object.freeze({
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: "https://gu.qq.com/",
  Origin: "https://gu.qq.com",
});
/** 写死的 openid：所有签名与请求都会携带，不能被调用方覆盖。 */
export const TENCENT_OPENID = "501891797088403095";
const SIGN_FIELDS = ["x-appid", "x-sa-v", "x-sa-sign", "x-timestamp"];
const PLACEMENTS = ["query", "headers", "both"];

/** 与腾讯页面使用的 MD5 实现一致（UTF-8 输入，小写十六进制输出）。 */
export function md5Hex(value) {
  return createHash("md5").update(String(value)).digest("hex");
}

/** 把 600519 / 600519.sh / sh600519 统一成 sh600519；与 lib/strategy.js 的 fullCode 一致。 */
export function normalizeStockCode(value) {
  const text = String(value ?? "").trim().toLowerCase();
  if (/^(sh|sz)\d{6}$/.test(text)) return text;
  const suffix = text.match(/^(\d{6})\.(sh|sz)$/);
  if (suffix) return suffix[2] + suffix[1];
  if (/^\d{6}$/.test(text)) return (/^6/.test(text) ? "sh" : "sz") + text;
  throw new Error(`无效沪深证券代码：${text}`);
}

/** 由 origin 与 HTTP 方法派生 v2 签名 key；v1 直接查 TENCENT_ORIGIN_KEYS。 */
export function deriveSignKey(origin = "wzq", method = "GET") {
  if (!Object.hasOwn(TENCENT_ORIGIN_KEYS, origin)) {
    throw new Error(`未知腾讯行情 origin：${origin}（可选：${Object.keys(TENCENT_ORIGIN_KEYS).join("、")}）`);
  }
  return md5Hex(`${origin}${String(method).toUpperCase()}`).toUpperCase();
}

/**
 * 复现前端 getSignV2/getSign 的签名过程。
 * 传入的 params 保持键顺序；x-* 四个签名字段会被忽略并重新生成。
 * openid 固定为 TENCENT_OPENID（写死），传入其他值会被替换。
 * 不传 t 时自动补当前毫秒时间戳，方便反复调用。
 */
export function signTencentParams(params, options = {}) {
  if (!params || typeof params !== "object" || Array.isArray(params)) throw new TypeError("params 必须是普通对象");
  const { origin = "wzq", method = "GET", version = 2, now = Date.now() } = options;
  const numericVersion = Number(version);
  if (numericVersion !== 1 && numericVersion !== 2) throw new Error("version 只支持 1 或 2");
  if (!Object.hasOwn(TENCENT_ORIGIN_KEYS, origin)) {
    throw new Error(`未知腾讯行情 origin：${origin}（可选：${Object.keys(TENCENT_ORIGIN_KEYS).join("、")}）`);
  }
  const values = {};
  let hasOpenid = false;
  for (const [key, value] of Object.entries(params)) {
    if (SIGN_FIELDS.includes(key)) continue;
    if (key === "openid") {
      values.openid = TENCENT_OPENID;
      hasOpenid = true;
      continue;
    }
    if (key === "t" && !hasOpenid) {
      values.openid = TENCENT_OPENID;
      hasOpenid = true;
    }
    values[key] = value;
  }
  if (!hasOpenid) values.openid = TENCENT_OPENID;
  if (values.t === undefined || values.t === null || values.t === "") values.t = now;
  const parts = Object.entries(values)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([key, value]) => `${key}=${value}`);
  const key = numericVersion === 1 ? TENCENT_ORIGIN_KEYS[origin] : deriveSignKey(origin, method);
  const signedText = [...parts, `key=${key}`].join("&");
  const signature = md5Hex(signedText).toLowerCase();
  const timestamp = Math.trunc(Number(values.t) / 1000);
  if (!Number.isFinite(timestamp)) throw new Error("t 必须是毫秒时间戳");
  const signFields = {
    "x-appid": origin,
    "x-sa-v": String(numericVersion),
    "x-sa-sign": signature,
    "x-timestamp": String(timestamp),
  };
  return {
    version: numericVersion,
    origin,
    method: String(method).toUpperCase(),
    params: values,
    key,
    signedText,
    signature,
    timestamp,
    signFields,
  };
}

/**
 * 生成可直接请求的 URL 与 headers。
 * placement=query 时把 x-* 追加到 URL（与页面 processMins 的拼接方式一致，），
 * placement=headers 时放入请求头，both 时两边都放；服务端两种都接受。
 * 签名始终只基于原始业务参数，x-* 不参与。
 */
export function buildSignedRequest(params, options = {}) {
  const placement = options.placement ?? "query";
  if (!PLACEMENTS.includes(placement)) throw new Error("placement 必须是 query、headers 或 both");
  const info = signTencentParams(params, options);
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(info.params)) query.append(key, String(value));
  const headers = { ...TENCENT_SIGNED_HEADERS, ...(options.headers ?? {}) };
  if (placement === "query" || placement === "both") {
    for (const [key, value] of Object.entries(info.signFields)) query.append(key, value);
  }
  if (placement === "headers" || placement === "both") Object.assign(headers, info.signFields);
  const endpoint = options.endpoint ?? TENCENT_SIGNED_ENDPOINT;
  const url = `${endpoint}${endpoint.includes("?") ? "&" : "?"}${query.toString()}`;
  return { ...info, placement, url, headers };
}

/** 调用签名接口并解析 JSON；HTTP 或业务 code 非 0 时抛出明确错误。 */
export async function fetchTencentSigned(params, options = {}) {
  const request = buildSignedRequest(params, options);
  const fetchImpl = options.fetch ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") throw new Error("当前运行环境没有 fetch，请通过 options.fetch 传入");
  const timeoutMs = options.timeoutMs ?? 10000;
  let response;
  try {
    response = await fetchImpl(request.url, {
      method: request.method,
      headers: request.headers,
      signal: options.signal ?? AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw new Error(`腾讯行情请求超时（${timeoutMs}ms）`);
    }
    throw new Error(`腾讯行情请求失败：${error?.message ?? error}`);
  }
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`腾讯行情接口 HTTP ${response.status}${text ? `：${text.slice(0, 200)}` : ""}`);
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("腾讯行情接口返回非 JSON 数据");
  }
  if (data?.code !== undefined && Number(data.code) !== 0) {
    throw new Error(`腾讯行情业务错误 code=${data.code}${data.message ? ` message=${data.message}` : ""}`);
  }
  return data;
}

/**
 * 按页面相同的参数顺序取一只股票：app, code, fs.type, needDataType, [openid], t。
 * fsType=d1 返回当日分时（data.fs）；needDataType 默认 fs,qt 同时返回行情快照（data.qt）。
 * openid 固定为 TENCENT_OPENID，始终携带。
 */
export async function fetchStockData(code, options = {}) {
  const params = {
    app: options.origin ?? "wzq",
    code: normalizeStockCode(code),
    "fs.type": options.fsType ?? "d1",
    needDataType: options.needDataType ?? "fs,qt",
    openid: TENCENT_OPENID,
  };
  params.t = options.t ?? Date.now();
  return fetchTencentSigned(params, options);
}

const FLAG_OPTIONS = new Set(["sign-only", "pretty", "help"]);
const VALUE_OPTIONS = new Set(["code", "fs-type", "need-data", "t", "origin", "version", "method", "endpoint", "timeout", "placement", "params"]);

function parseCliArgs(argv) {
  const options = { _: [] };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (!arg.startsWith("--")) { options._.push(arg); continue; }
    const equals = arg.indexOf("=");
    const name = equals >= 0 ? arg.slice(2, equals) : arg.slice(2);
    if (FLAG_OPTIONS.has(name)) { options[name] = true; continue; }
    if (!VALUE_OPTIONS.has(name)) throw new Error(`未知选项 --${name}`);
    let value = equals >= 0 ? arg.slice(equals + 1) : argv[++index];
    if (value === undefined) throw new Error(`选项 --${name} 缺少值`);
    options[name] = value;
  }
  return options;
}

function cliUsage() {
  return [
    "用法: node tencent-signed.js <证券代码> [选项]",
    "openid 固定为 501891797088403095，所有签名与请求自动携带。",
    "",
    "  --code <代码>           证券代码（600519 / sh600519 等；也可直接作为位置参数）",
    "  --fs-type <d1|d5>       分时类型，默认 d1",
    "  --need-data <fs,qt>     需要的数据类型，默认 fs,qt",
    "  --t <毫秒时间戳>        自定义时间戳，默认当前时间",
    "  --origin <wzq|...>      x-appid，默认 wzq",
    "  --version <1|2>         签名版本，默认 2",
    "  --method <GET>          参与派生 key 的请求方法，默认 GET",
    "  --placement <query|headers|both>  x-* 的携带位置，默认 query",
    "  --endpoint <url>        覆盖接口地址",
    "  --timeout <毫秒>        请求超时，默认 10000",
    "  --params <JSON>         直接用完整参数对象签名/请求（openid 仍固定）",
    "  --sign-only             只输出签名、URL 与 headers，不发请求",
    "  --pretty                JSON 缩进输出",
    "  --help                  显示本帮助",
    "",
    "示例:",
    "  node tencent-signed.js sh600519",
    "  node tencent-signed.js sh600519 --need-data fs,qt --pretty",
    `  node tencent-signed.js --params '{"app":"wzq","code":"sh600519","fs.type":"d1","needDataType":"fs,qt","openid":"501891797088403095","t":"1797232775447"}' --sign-only`,
  ].join("\n");
}

async function runCli(argv) {
  const options = parseCliArgs(argv);
  if (options.help) { process.stdout.write(cliUsage() + "\n"); return; }
  const pretty = options.pretty ? 2 : undefined;
  const common = {};
  if (options.origin) common.origin = options.origin;
  if (options.version) common.version = options.version;
  if (options.method) common.method = options.method;
  if (options.endpoint) common.endpoint = options.endpoint;
  if (options.placement) common.placement = options.placement;
  if (options.timeout) {
    const timeoutMs = Number(options.timeout);
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error("--timeout 必须是正数毫秒");
    common.timeoutMs = timeoutMs;
  }
  let params;
  if (options.params) {
    try { params = JSON.parse(options.params); } catch { throw new Error("--params 不是合法 JSON"); }
    if (!params || typeof params !== "object" || Array.isArray(params)) throw new Error("--params 必须是 JSON 对象");
  } else {
    const code = options.code ?? options._[0];
    if (!code) { process.stderr.write(cliUsage() + "\n"); process.exitCode = 2; return; }
    params = {
      app: options.origin ?? "wzq",
      code: normalizeStockCode(code),
      "fs.type": options["fs-type"] ?? "d1",
      needDataType: options["need-data"] ?? "fs,qt",
      openid: TENCENT_OPENID,
    };
    params.t = options.t ?? Date.now();
  }
  if (options.t && options.params) {
    params = { ...params, t: options.t };
  }
  if (options["sign-only"]) {
    const request = buildSignedRequest(params, common);
    const output = {
      url: request.url,
      headers: request.headers,
      key: request.key,
      signature: request.signature,
      timestamp: request.timestamp,
      signedText: request.signedText,
      signFields: request.signFields,
    };
    process.stdout.write(JSON.stringify(output, null, pretty) + "\n");
    return;
  }
  const data = await fetchTencentSigned(params, common);
  process.stdout.write(JSON.stringify(data, null, pretty) + "\n");
}

const isMain = Boolean(process.argv[1]) && pathToFileURL(process.argv[1]).href === import.meta.url;
if (isMain) {
  try {
    await runCli(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`错误：${error?.message ?? error}\n`);
    process.exitCode = 1;
  }
}
