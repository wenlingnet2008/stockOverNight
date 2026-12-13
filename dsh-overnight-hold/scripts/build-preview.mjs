import { readFileSync, writeFileSync } from 'node:fs';
import { DEFAULT_PARAMS } from '../lib/engine.js';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
const config = { ...DEFAULT_PARAMS, capital: 100000, topN: 3, maxPositionPct: 35, cashBufferPct: 20 };
const runtime = `
const state = new Map(), effects = new Map();
let currentPath = '', cursor = 0, schedule = false, mounted = false, factory;
let value = ${JSON.stringify(config)}, revision = 0;
const listeners = new Set();
const snapshot = () => ({status:'ready',value,revision,writable:true});
const form = { getSnapshot:snapshot, subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)}, async mutate(ops,expected){
 if(expected!==revision)return false;
 value=structuredClone(value);
 for(const op of ops){let node=value;for(const key of op.path.slice(0,-1))node=node[key];node[op.path.at(-1)]=op.value}
 revision++;for(const fn of listeners)fn();return true;
}};
const invalidate=()=>{if(schedule)return;schedule=true;queueMicrotask(()=>{schedule=false;draw()})};
const React={createElement(type,props,...children){return{type,props:{...props,children:children.flat()}}},useState(initial){const key=currentPath+':'+cursor++;if(!state.has(key))state.set(key,typeof initial==='function'?initial():initial);return[state.get(key),next=>{state.set(key,typeof next==='function'?next(state.get(key)):next);invalidate()}]},useEffect(fn,deps){const key=currentPath+':'+cursor++;const prev=effects.get(key);if(prev)prev.seen=true;if(!prev||deps.some((v,i)=>!Object.is(v,prev.deps[i]))){prev?.off?.();const record={deps,off:null,seen:true};effects.set(key,record);queueMicrotask(()=>{record.off=fn()})}},useMemo(fn){return fn()}};
const catalog={ids:['preview-session'],byId:{'preview-session':{id:'preview-session',displayTitle:'示例策略工作区',cwd:'/preview',retainedBy:{mainView:1}}}},active={key:'preview-session'};
const registrations=[];let dictionaries;
const ctx={effect(fn){return fn()},locale:{register(ns,dict){dictionaries=dict},bind(){return key=>dictionaries.zh[key]??key}},configForms:{get(){return form},describe(){return{getSnapshot(){return{view:{namespaces:[{ns:'overnight-hold'}]}}}}}},get(name){return this[name]??this.services?.get(name)},services:new Map(),reflect:{provide(name,service){ctx.services.set(name,service);return()=>ctx.services.delete(name)}},sessions:{list:{getSnapshot:()=>catalog,subscribe:()=>()=>{}}},uiSession:{adapter:{current:{getSnapshot:()=>active,subscribe:()=>()=>{}}}},connection:{rpc:{async call(channel,endpoint,payload,signal){try{const response=await fetch('/preview-api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({method:endpoint.split('/')[1],request:payload.args.request}),signal});return await response.json()}catch(error){return{ok:false,error:{message:error.message}}}}}},slots:{inject(name,fn){fn()},register(options,component){registrations.push({options,component});return()=>{}}}};
window.__ModuleLoader__={load(def){factory=def.factory(id=>{if(id==='react')return React;throw new Error(id)})}};
function render(node,path){
 if(node==null||typeof node==='boolean')return document.createTextNode('');
 if(typeof node==='string'||typeof node==='number')return document.createTextNode(String(node));
 if(Array.isArray(node)){const fragment=document.createDocumentFragment();node.forEach((child,i)=>fragment.append(render(child,path+'/'+i)));return fragment}
 const {type,props}=node;
 if(typeof type==='function'){const oldPath=currentPath,oldCursor=cursor;currentPath=path+'/'+type.name;cursor=0;const output=type(props);currentPath=oldPath;cursor=oldCursor;return render(output,path+'/component/'+type.name)}
 const svg=type==='svg'||['path','circle','rect','line'].includes(type);
 const el=svg?document.createElementNS('http://www.w3.org/2000/svg',type):document.createElement(type);
 for(const [key,v]of Object.entries(props??{})){
  if(v==null||key==='children'||key==='key')continue;
  if(key==='className'){el.setAttribute('class',v);continue}
  if(key==='htmlFor'){el.setAttribute('for',v);continue}
  if(key==='style'){Object.assign(el.style,v);continue}
  if(key==='dangerouslySetInnerHTML'){el.innerHTML=v.__html;continue}
  if(key==='onChange'){el.addEventListener(type==='input'&&props.type!=='checkbox'?'input':'change',v);continue}
  if(key==='onClick'){el.addEventListener('click',v);continue}
  if(key==='onSubmit'){el.addEventListener('submit',v);continue}
  if(key==='value'||key==='checked'||key==='disabled'||key==='open'){if(key==='value'&&type==='input')el.setAttribute('value',String(v));el[key]=v;continue}
  if(key.startsWith('aria-')){el.setAttribute(key,String(v));continue}
  if(typeof v!=='function')el.setAttribute(key,String(v));
 }
 if(!props.dangerouslySetInnerHTML)el.append(render(props.children??[],path+'/children'));
 if(type==='select'&&props.value!=null)el.value=props.value;
 return el;
}
function draw(){
 if(!mounted)return;
 for(const key of effects.keys())effects.get(key).seen=false;
 const component=registrations.find(r=>r.options.name==='main').component;
 const root=document.getElementById('preview-root');const scroller=root.querySelector('.oh-page');const scroll=scroller?.scrollTop??0;
 const focused=document.activeElement,focusId=focused?.id,selection=focused?.selectionStart;
 root.replaceChildren(render(component({}),'root'));root.querySelector('.oh-page').scrollTop=scroll;
 if(focusId){const next=document.getElementById(focusId);next?.focus({preventScroll:true});if(next?.type==='text'&&selection!=null)next.setSelectionRange(selection,selection)}
 for(const [key,effect]of effects){if(!effect.seen){effect.off?.();effects.delete(key)}}
}
function mount(){factory.apply(ctx);mounted=true;draw()}
`;
const source = readFileSync(new URL('client.js',root),'utf8');
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>隔夜持股 · 新界面预览</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#edf1ed;color:#53635a;font-family:"PingFang SC",sans-serif}body{--dsw-alias-label-primary:#25352d;--dsw-alias-label-secondary:#526259;--dsw-alias-label-tertiary:#7b887f;--dsw-alias-bg-layer-1:#f7f9f6;--dsw-alias-bg-layer-2:#fff;--dsw-alias-border-l3:#e1e7df;--dsw-alias-brand-primary:#b9843f;--dsw-alias-state-success-primary:#32715c}.preview-bar{box-sizing:border-box;height:32px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;font-size:10px;letter-spacing:.2px;border-bottom:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2)}.preview-bar a{color:inherit;text-decoration:none;margin-left:12px}#preview-root{box-sizing:border-box;height:calc(100vh - 32px);width:100%;margin:0 auto;border-left:1px solid var(--dsw-alias-border-l3);border-right:1px solid var(--dsw-alias-border-l3)}body.dark{background:#0d1511;--dsw-alias-label-primary:#e3eae4;--dsw-alias-label-secondary:#aab9af;--dsw-alias-label-tertiary:#86998c;--dsw-alias-bg-layer-1:#141d17;--dsw-alias-bg-layer-2:#1b251e;--dsw-alias-border-l3:#303e33;--dsw-alias-brand-primary:#d1a064;--dsw-alias-state-success-primary:#69ac87;color:#aab9af}</style>
<div class="preview-bar"><span>演示数据 · 独立模拟账户 · SQLite</span><span><a href="?">宽屏</a><a href="?width=390">窄屏</a><a href="?theme=dark">深色</a></span></div><div id="preview-root"></div>
<script>const query=new URLSearchParams(location.search);if(query.get('theme')==='dark')document.body.classList.add('dark');if(query.has('width'))document.getElementById('preview-root').style.maxWidth=Math.max(320,Number(query.get('width')))+'px';</script>
<script>${runtime.replace(/<\/script/gi,'<\\/script')}</script><script>${source.replace(/<\/script/gi,'<\\/script')}</script><script>mount()</script></html>`;
writeFileSync(new URL('preview/index.html',root), html);
