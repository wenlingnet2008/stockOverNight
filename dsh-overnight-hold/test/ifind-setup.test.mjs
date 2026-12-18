import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ifindStatus, requireIfindKey, saveIfindKey } from "../lib/ifind-setup.js";
import { checkIfindPreflight, verifyIfindKey } from "../lib/ifind.js";
import { screenLive } from "../lib/market.js";

const dir = mkdtempSync(join(tmpdir(),"overnight-ifind-setup-"));
const root = join(dir,"ifind-finance-data");
const md = join(root,"SKILL.md");
const file = join(root,"config","mcp_config.json");
const original = globalThis.fetch;
const enabled = {scoring_version:"v2",ifind_enabled:true};
process.env.IFIND_SKILL_DIR = root;
delete process.env.IFIND_MCP_KEY;
delete process.env.IFIND_MCP_CONFIG;
const first = "fixture-first-token", second = "fixture-second-token";
const read = () => JSON.parse(readFileSync(file,"utf8"));
const write = value => writeFileSync(file,JSON.stringify(value));
const expectNoLeak = value => {
  const serialized = JSON.stringify(value);
  assert.ok(!serialized.includes(dir) && !serialized.includes("fixture-"));
};
try {
  let requests = 0;
  globalThis.fetch = async () => { requests++; throw new Error("unexpected network"); };
  assert.equal(ifindStatus().issue,"skill");
  assert.throws(requireIfindKey,/请先安装/);
  const blocked = async reason => {
    for(const provider of ["tencent","klineapi"])
      await assert.rejects(screenLive(enabled,{provider}),reason);
    assert.equal(requests,0);
  };
  await blocked(/请先安装/);
  checkIfindPreflight({...enabled,ifind_enabled:false});
  checkIfindPreflight({...enabled,scoring_version:"v1"});
  checkIfindPreflight(enabled,{tradeDate:"2000-01-01"});
  checkIfindPreflight(enabled,{ifind:{token:first}});
  mkdirSync(join(root,"scripts"),{recursive:true});
  writeFileSync(md,"---\nname: ifind-finance-data\n---");
  assert.equal(ifindStatus().installed,false);
  writeFileSync(join(root,"scripts","call-node.js"),"// fixture");
  writeFileSync(md,"---\nname: another-skill\n---");
  assert.equal(ifindStatus().installed,false);
  writeFileSync(md,'---\r\nname: ifind-finance-data\r\nversion: "1.6.0"\r\n---');
  assert.deepEqual(ifindStatus(),{installed:true,version:"1.6.0",source:"skill",ready:false,configured:false,canSave:true,issue:"key"});
  await blocked(/API 密钥/);
  await assert.rejects(saveIfindKey("YOUR_IFIND_MCP_KEY",verifyIfindKey),/占位符/);
  assert.equal(requests,0);
  await saveIfindKey(first,async token=>assert.ok(token===first));
  assert.ok(read().auth_token===first);
  for(const bad of ["","   ","YOUR_IFIND_MCP_KEY","YOUR_AUTH_TOKEN","placeholder","<PASTE_KEY_HERE>","短密钥",null,{}]) {
    write({auth_token:bad});
    assert.equal(ifindStatus().issue,"key");
  }
  for (const raw of ["null","[]","{broken"]) {
    writeFileSync(file,raw);
    assert.equal(ifindStatus().issue,"invalid");
    assert.equal(ifindStatus().canSave,false);
    await assert.rejects(saveIfindKey(first,verifyIfindKey),/JSON/);
    assert.equal(readFileSync(file,"utf8"),raw);
  }
  write({auth_token:first,servers:{stock:"untouched"}});
  assert.ok(ifindStatus().ready);
  checkIfindPreflight(enabled);
  expectNoLeak(ifindStatus());
  const ext = join(dir,"external.json");
  writeFileSync(ext,JSON.stringify({auth_token:second}));
  process.env.IFIND_MCP_CONFIG=ext;
  assert.equal(ifindStatus().source,"custom");
  assert.ok(requireIfindKey()===second);
  assert.equal(ifindStatus().canSave,false);
  await assert.rejects(saveIfindKey(first,verifyIfindKey),/宿主环境/);
  process.env.IFIND_MCP_KEY=first;
  assert.ok(requireIfindKey()===first);
  assert.equal(ifindStatus().source,"env");
  assert.equal(ifindStatus().canSave,false);
  expectNoLeak(ifindStatus());
  delete process.env.IFIND_MCP_CONFIG;
  delete process.env.IFIND_MCP_KEY;
  assert.equal(requests,0);

  globalThis.fetch=async()=>new Response("fixture-invalid",{status:401});
  await assert.rejects(saveIfindKey(second,verifyIfindKey),/鉴权失败/);
  assert.ok(read().auth_token===first);
  globalThis.fetch=async()=>{throw new Error("fixture-network-private");};
  await assert.rejects(verifyIfindKey(),error=>error.message==="无法连接 iFinD，请检查宿主网络。");
  const methods=[];
  let permission=false;
  globalThis.fetch=async(url,options)=>{
    const {id,method}=JSON.parse(options.body);
    methods.push(method);
    assert.equal(new URL(url).hostname,"api-mcp.51ifind.com");
    assert.equal(options.redirect,"error");
    assert.ok(options.headers.Authorization===second);
    if (method==="notifications/initialized") return new Response(null,{status:202});
    const result=method==="initialize" ? {} : {tools:permission ? [{name:"get_stock_financials"}] : []};
    return Response.json({jsonrpc:"2.0",id,result},{headers:{"mcp-session-id":"test"}});
  };
  await assert.rejects(saveIfindKey(second,verifyIfindKey),/未提供 A 股财报工具/);
  assert.ok(read().auth_token===first);
  permission=true;
  const saved=await saveIfindKey(" "+second+" ",verifyIfindKey);
  assert.deepEqual(methods,Array(2).fill(["initialize","notifications/initialized","tools/list"]).flat());
  assert.ok(saved.ready && requireIfindKey()===second);
  expectNoLeak(saved);
  assert.deepEqual(read().servers,{stock:"untouched"});
  if(process.platform!=="win32")assert.equal(statSync(file).mode&0o777,0o600);
  await assert.rejects(saveIfindKey(first,async()=>write({...read(),revision:2})),/已改变/);
  assert.equal(read().revision,2);
  assert.ok(read().auth_token===second);
  if (process.platform!=="win32") {
    rmSync(file);
    symlinkSync(ext,file);
    await assert.rejects(saveIfindKey(first,async()=>{}),/无法保存/);
    assert.ok(read().auth_token===second);
  }
  assert.deepEqual(readdirSync(join(root,"config")),["mcp_config.json"]);
  console.log("ifind-setup.test.mjs: 安装与配置检查、两种行情源预检、鉴权失败保护、配置优先级与脱敏保存通过");
} finally {
  globalThis.fetch=original;
  rmSync(dir,{recursive:true,force:true});
}
