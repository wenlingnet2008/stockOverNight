// DeepSeek Harness loads this module in its React renderer. Only the host can read market data.
window.__ModuleLoader__.load({
  id: 'dsh-gap-risk',
  factory(require) {
    const React = require('react');
    const {createElement:h, useState, useEffect, useRef} = React;
    const NS = 'gapRisk', PANEL = 'gap-risk';
    const labels = ['近 60 日大幅低开率','近 250 日相似日大幅低开率','同类股近 5 日大幅低开率','尾盘 5 分钟涨幅','尾盘 15 分钟涨幅','尾盘 15 分钟成交量占比','成交均价乖离','近 20 日收盘收益波动率','近 20 日开盘缺口波动率','近 5 日动量'];
    const providers = {auto:'自动（腾讯优先）',tencent:'仅腾讯财经',klineapi:'仅 KLineAPI'};
    const pct = (v, places=1) => (v*100).toFixed(places)+'%';
    const signed = v => (v>0?'+':'')+v.toFixed(2)+'%';
    const cls = v => v<0?'gr-fall':v>0?'gr-rise':'';
    const num = n => n.toLocaleString('en-US');
    function Icon({size=18}) {
      return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
        strokeWidth:1.9,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
        h('path',{d:'M2 6h5l4 4m3 4 3 3 5-6M3 21h18M14 4v6h6'}));
    }
    function useSnapshot(store) {
      const [snapshot,set] = useState(()=>store?.getSnapshot());
      useEffect(()=>{
        if(!store)return;
        const update=()=>set(store.getSnapshot());
        const off=store.subscribe(update);
        update();
        return off;
      },[store]);
      return snapshot??{};
    }
    const badge = level=>h('span',{className:'gr-grade','data-level':level},level+'风险');
    function Comparison({model,title,main}) {
      return h('section',{className:'gr-model'},
        h('div',{className:'gr-flex'},h('b',null,title),badge(model.level)),
        h('div',{className:'gr-prob'},h('span',null,'大幅低开'),h('strong',null,pct(model.deep))),
        h('div',{className:'gr-track',title:'深色为大幅低开概率，整条着色区域为全部低开概率'},
          h('i',{style:{width:pct(model.down),background:main?'var(--softBar)':'var(--blueSoft)'}}),
          h('i',{style:{width:pct(model.deep),background:main?'var(--accent)':'var(--blue)'}})),
        h('div',{className:'gr-flex'},'全部低开',h('b',null,pct(model.down))),
        h('div',{className:'gr-bound'},'低 ≤ '+pct(model.low,2)+' · 高 ≥ '+pct(model.high,2)),
        h('small',null,'训练 '+num(model.n)+' 条'));
    }
    function Details({row:r,history}) {
      const peer=r.peerRate;
      return h('aside',{className:'gr-card gr-detail','aria-label':'个股详情'},
        h('div',{className:'gr-flex gr-title'},
          h('h2',null,(r.name?r.name+'  ':'')+r.code.toUpperCase()),h('small',null,r.source)),
        history?h('div',{className:'gr-outcome gr-flex'},r.next+' 实际开盘缺口',
          h('b',{className:cls(r.gap)},r.gap==null?'未确认':signed(r.gap*100))):
          h('div',{className:'gr-outcome gr-flex'},'14:49 价格 · 相对昨收',h('b',null,'¥'+r.price.toFixed(2)+'   ',h('span',{className:cls(r.pct)},signed(r.pct)))),
        h('div',{className:'gr-pair'},h(Comparison,{model:r.strong,title:'M1 强势模型 · 主模型',main:true}),h(Comparison,{model:r.group,title:'M1 分组模型 · 对照'})),
        h('small',{className:'gr-cutoff'},'主模型训练标签截至 '+r.strong.lastOpen+' · 分界值按训练期分位数确定'),
        (r.imputed.length>0||r.notes.length>0)&&h('div',{className:'gr-notice'},
          r.imputed.length>0&&h('div',null,r.imputed.join('、')+'缺失，按各模型训练中位数填补。'),
          r.notes.map((note,i)=>h('div',{key:i},note))),
        h('div',{className:'gr-flex gr-subhead'},h('b',null,'输入特征'),h('small',null,'分时至 14:49 · 日线至前一交易日')),
        h('dl',null,r.features.map((v,i)=>{
          const rate=[0,1,2,5,7,8].includes(i);
          return h('div',{className:'gr-flex',key:i},
            h('dt',null,labels[i],i<2&&r.counts?h('small',null,' · '+r.counts[i]+' 日'):null),
            h('dd',{className:rate?'':cls(v)},v==null?'中位数填补':rate?pct(v,2):signed(i===9?v*100:v)),
            i===2&&peer&&h('small',{className:'gr-peer'},
              v==null?'内置统计截至 '+peer.through+'。本日使用训练中位数，分组 '+pct(peer.group,2)+'，强势 '+pct(peer.strong,2)+'。':
                '按此前 5 个交易日的 V2 候选及次日开盘结果平滑计算。同一天的股票共用这项内置统计。'));
        })),
        h('small',{className:'gr-origin'},history?'内置历史样本 · 按月冻结模型回放':'分钟来自 '+r.source+' · 日线来自 '+r.dailySource));
    }

    function Results({data}) {
      const [selected,select]=useState(null);
      const history=data.action==='replay';
      const valid=data.rows.filter(r=>!r.error).sort((a,b)=>b.strong.deep-a.strong.deep);
      const failed=data.rows.filter(r=>r.error);
      const current=valid.find(r=>r.code===selected)??valid[0];
      const target=useRef(null);
      function choose(code){
        select(code);
        if(target.current?.parentElement.clientWidth<898)
          target.current.scrollIntoView({behavior:'smooth',block:'start'});
      }
      return h('div',{className:'gr-results'},
        h('section',{className:'gr-card gr-list'},
          h('div',{className:'gr-title gr-flex'},h('h2',null,history?'历史候选':'识别结果',h('small',null,'  ·  '+valid.length+' 只')),
            h('small',null,'信号日 '+data.date)),
          valid.length>0&&h('div',{className:'gr-row gr-heading'},
            h('span',null,'股票'),h('span',null,'大幅低开 ↓'),h('span',null,'全部低开'),h('span',null,history?'实际缺口':'分组对照¹')),
          valid.map(r=>h('button',{key:r.code,className:'gr-row gr-item','aria-pressed':current.code===r.code,
            onClick:()=>choose(r.code)},
            h('span',null,h('b',null,r.name||r.code.toUpperCase()),h('small',null,r.name?r.code.toUpperCase():r.source)),
            h('span',null,h('b',null,pct(r.strong.deep)),badge(r.strong.level)),
            h('span',null,pct(r.strong.down)),
            history?h('span',{className:cls(r.gap)},r.gap==null?'未确认':signed(r.gap*100)):h('span',null,pct(r.group.deep)))),
          failed.map(r=>h('div',{key:r.code,className:'gr-error'},h('b',null,r.code.toUpperCase()+'  '),r.error)),
          valid.length>0&&h('div',{className:'gr-legend'},'按 M1 强势主模型的大幅低开概率降序。点击股票查看两套模型和输入特征。',!history&&' ¹ 对照列为分组模型的大幅低开概率。')),
        current&&h('div',{ref:target,className:'gr-side'},h(Details,{row:current,history})));
    }

    function Overview({validation:v,date,setDate,dates,busy}) {
      return h('section',{className:'gr-card gr-review'},
        h('label',null,'验证信号日',h('select',{value:date,disabled:busy,onChange:e=>setDate(e.target.value)},
          dates.map(d=>h('option',{key:d,value:d},d+'  ·  '+v.counts[d]+' 只')))),
        h('div',{className:'gr-review-body'},
          h('div',{className:'gr-flex'},h('b',null,'M1 滚动验证 · 实际大幅低开率'),h('small',null,dates.length+' 日 · '+v.n+' 条有效 / '+v.total+' 条候选')),
          [['强势主模型',v.strongGroups],['分组对照',v.groups]].map(([arm,buckets])=>
            h('div',{className:'gr-stats',key:arm},buckets.map(g=>h('div',{key:g.level},
              h('small',null,arm+' · '+g.level+'风险'),h('strong',null,g.n?pct(g.deep/g.n):'—'),h('small',null,g.deep+'/'+g.n)))))));
    }

    function Workbench({ctx,sessionId}) {
      const [status,setStatus]=useState(null), [mode,setMode]=useState(sessionId?'score':'replay');
      const [day,setDay]=useState(''), [date,setDate]=useState(''), [input,setInput]=useState('');
      const [provider,setProvider]=useState('auto');
      const [busy,setBusy]=useState(false);
      const [error,setError]=useState(''), [data,setData]=useState(null);
      const ref=useRef(null);
      async function send(request,accept) {
        ref.current?.abort();
        const controller=ref.current=new AbortController();
        const signal=controller.signal;
        setBusy(true);setError('');setData(null);
        try {
          const rpc=(ctx.connection??ctx.get('connection'))?.rpc;
          if(!rpc?.call)throw Error('宿主连接不可用，请重新加载插件');
          const response=await rpc.call('/api','gapRisk/analyze',{args:{request:{sessionId,...request}}},signal);
          if(signal.aborted)return;
          if(!response.ok)throw Error(response.error?.message||'无法访问低开识别服务');
          if(request.action==='scoreSelected'){
            const result=response.value;
            if(result?.provider!==request.provider||!Array.isArray(result.rows)||
              result.rows.some(r=>!r.error&&(r.minuteProvider!==request.provider||r.dailyProvider!==request.provider)))
              throw Error('收到的分时或日线与所选行情源不符，已丢弃本次结果。请重启低开风险识别插件。');
          }
          if(['score','scoreSelected','replay'].includes(request.action)&&
            (response.value?.modelName!=='M1'||response.value.primaryModel!=='strong'||response.value.rows.some(r=>!r.error&&(r.modelName!=='M1'||r.primaryModel!=='strong'||r.features?.length!==labels.length))))
            throw Error('后台返回的主模型与 M1 强势不符，请重启「低开风险识别」插件。');
          accept(response.value);
        } catch(e) {
          if(!signal.aborted)setError(e.message||'请求失败，请重试');
        } finally {if(!signal.aborted)setBusy(false);}
      }
      const load=()=>send({action:'status'},s=>{
        if(s.modelName!=='M1'||s.primaryModel!=='strong')throw Error('当前后台仍是旧版，请重启「低开风险识别」以启用 M1 强势主模型。');
        setDay(current=>current||s.today);
        setDate(s.dates.find(d=>s.validation.counts[d]>1)??s.dates[0]);
        setStatus(s);
      });
      useEffect(()=>{load();return ()=>ref.current?.abort();},[]);
      useEffect(()=>{
        if(mode==='replay'&&date)send({action:'replay',date},setData);
      },[mode,date]);
      function clear(){setError('');setData(null);}
      const open=t=>{if(t===mode)return;clear();setMode(t);};
      const review=mode==='replay';
      const showError=error&&h('div',{className:'gr-error',role:'alert'},error,
        (!status||review)&&h('button',{className:'gr-link',onClick:status?()=>send({action:'replay',date},setData):load},'重新加载'));
      if(!status)return showError||h('p',{role:'status'},'正在加载风险识别…');
      const past=day && day<status.today;
      const outdated=provider!=='auto'&&!status.manualProvider;
      const blocked=outdated||(provider==='tencent'&&past);
      const hint=provider==='tencent'
        ?blocked?'腾讯财经仅支持当日分时，往日请选择自动或 KLineAPI。':'通过「隔夜持股」获取当日分时和日线，不调用 KLineAPI。'
        :provider==='klineapi'?'分时和日线均使用 KLineAPI，获取失败时不切换来源。'
        :past?'往日分时使用 KLineAPI，日线优先使用腾讯财经。':'腾讯财经优先，分时或日线不可用时切换至 KLineAPI。';
      return h(React.Fragment,null,
        h('nav',{'aria-label':'分析模式'},[['score','风险识别'],['replay','历史验证']].map(([key,label])=>
          h('button',{key,disabled:busy,'aria-pressed':mode===key,onClick:()=>open(key)},label)),
          h('small',null,review?'M1 强势主模型 · 离线回放 · 2026 年 10–12 月':'M1 强势主模型 · 上海时间 14:50 起可识别')),
        review?h(Overview,{validation:status.validation,date,setDate,dates:status.dates,busy}):
        !sessionId?h('div',{className:'gr-card gr-pad'},'请先在 Harness 创建有工作目录的会话。历史验证可直接使用。'):
        h('form',{className:'gr-card gr-pad',onSubmit:e=>{
          e.preventDefault();
          if(!blocked&&!busy)send({action:provider==='auto'?'score':'scoreSelected',date:day,codes:input,provider},setData);
        }},
          h('div',{className:'gr-inputs'},
            h('label',null,'信号日',h('input',{type:'date',required:true,min:'2026-10-08',max:status.today,value:day,
              disabled:busy,onChange:e=>{clear();setDay(e.target.value);}})),
            h('label',null,'行情源',h('select',{value:provider,disabled:busy,onChange:e=>{clear();setProvider(e.target.value);}},
              Object.entries(providers).map(([value,label])=>h('option',{key:value,value},label)))),
            h('label',{className:'gr-grow'},'股票代码 · 最多 10 只',
              h('input',{required:true,maxLength:160,placeholder:'600259, 300750',value:input,disabled:busy,
                onChange:e=>{clear();setInput(e.target.value);}})),
            h('button',{type:'button',disabled:busy||!day,className:'gr-btn',
              onClick:()=>send({action:'candidates',date:day},r=>setInput(r.codes.join(', ')))},'导入 V2 推荐'),
            h('button',{className:'gr-btn gr-primary',type:'submit',disabled:busy||blocked||!input.trim()||!day},busy?'读取中…':'识别风险')),
          h('div',{className:'gr-flex gr-source','aria-live':'polite'},
            outdated?h('span',{className:'gr-warning',role:'alert'},
              '当前后台仍是旧版，已阻止取数。请在插件管理中重启「低开风险识别」，必要时完全退出并重新打开 Harness。',
              h('button',{className:'gr-link',type:'button',disabled:busy,onClick:load},'重新检测')):
              h('span',{className:blocked?'gr-warning':''},hint),
            provider!=='tencent'&&h('span',{className:!status.klineConfigured&&(past||provider==='klineapi')?'gr-warning':''},
              status.klineConfigured?'KLineAPI · 可能消耗额度':'未配置 KLineAPI · 请在宿主设置密钥'))),
        showError,
        busy&&h('div',{role:'status',className:'gr-pad'},review?'正在读取验证样本…':'正在联网获取行情…'),
        !busy&&data&&h(Results,{data}),
        !busy&&!review&&!data&&sessionId&&h('section',{className:'gr-card gr-empty'},
          h('div',{className:'gr-glyph'},h(Icon,{size:27})),h('h2',null,'输入代码，查看次日低开风险'),
          h('p',null,'使用 09:31 至 14:49 的 229 个时点和信号日前的日线。支持沪深主板和创业板。'),
          h('button',{className:'gr-btn',onClick:()=>open('replay')},'查看历史验证样本 →')),
        h('footer',null,'大幅低开指次日开盘价较信号日正式收盘价下跌至少 1%，属于全部低开。M1 强势主模型适用于 14:49 涨幅 2% 至 8% 的股票，分组模型按 V2 候选估计，仅作对照。研究结果仅供观察。',
          ' · M1 强势主模型 · 识别服务 '+(status.serviceVersion??'旧版')));
    }

    function Page({ctx}) {
      const catalog=useSnapshot((ctx.sessions??ctx.get('sessions'))?.list);
      const active=useSnapshot((ctx.uiSession??ctx.get('uiSession'))?.adapter?.current);
      const [choice,choose]=useState('');
      const workspaces=new Map();
      for(const id of catalog.ids??[]){
        const item=catalog.byId[id];
        if(!item?.cwd||item.origin==='subagent')continue;
        if(!workspaces.has(item.cwd)||id===active.key)workspaces.set(item.cwd,id);
      }
      const current=workspaces.has(choice)?choice:[...workspaces.keys()].find(k=>workspaces.get(k)===active.key)??workspaces.keys().next().value;
      const sessionId=workspaces.get(current);
      return h('div',{className:'gr-page'},h('style',null,CSS),
        h('div',{className:'gr-work'},
          h('header',{className:'gr-flex'},
            h('div',{className:'gr-brand'},h('div',{className:'gr-logo'},h(Icon,{size:26})),
              h('h1',null,'低开风险识别'),h('span',null,'仅观察')),
            current&&h('select',{'aria-label':'工作区',value:current,title:current,onChange:e=>choose(e.target.value)},
              [...workspaces.keys()].map(dir=>h('option',{key:dir,value:dir},dir)))),
          h(Workbench,{key:sessionId??'offline',ctx,sessionId})));
    }
    const dark=`
      --paper:#19252c;--base:#111b21;--ink:#e3eef1;--muted:#a1b6bf;--line:#34464e;
      --accent:#6ed8c1;--soft:#193b38;--softBar:#337569;--blue:#94bdf5;--blueSoft:#41658a;
      --warn:#ffd28b;--warnBg:#443622;--fall:#82d5a5;--rise:#ffaca5;color-scheme:dark`;
    const CSS=`
    .gr-page{
      --base:#f5f8f8;--paper:#fff;--ink:#17313c;--muted:#587079;--line:#dce5e7;
      --accent:#00695f;--soft:#e9f6f2;--softBar:#9dd8cb;--blue:#386395;--blueSoft:#b3cee9;
      --warn:#92520b;--warnBg:#fff3dd;--rise:#bf3636;--fall:#157a3d;
      color-scheme:light;container-type:inline-size;overflow:auto;height:calc(100% - var(--dsh-frame-top-clearance,0px));
      margin-top:var(--dsh-frame-top-clearance,0px);background:var(--base);color:var(--ink);
      font:14px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;
      font-variant-numeric:tabular-nums;min-width:0;min-height:0;
    }
    @media(prefers-color-scheme:dark){.gr-page{${dark}}}
    .dark .gr-page,[data-theme=dark] .gr-page{${dark}}
    .gr-page *{box-sizing:border-box}
    .gr-page :is(p,h1,h2,dl,dd){margin:0}
    .gr-page :is(button,input,select){font:inherit;color:inherit;letter-spacing:normal;line-height:1.4}
    .gr-page button{cursor:pointer;background:none;border:none;padding:0}
    .gr-page :disabled{cursor:not-allowed;opacity:.52}
    .gr-page :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    .gr-page h1{font-size:23px;line-height:1.4;font-weight:700}
    .gr-page h2{font-size:16px;font-weight:650}
    .gr-page small,.gr-page footer,.gr-legend,.gr-bound,.gr-page nav small{font-size:12px;font-weight:400;color:var(--muted)}
    .gr-work{width:100%;max-width:1224px;margin:auto;padding:26px 28px;display:grid;grid-template-columns:minmax(0,1fr);gap:18px}
    .gr-flex,.gr-brand,.gr-stats,.gr-prob,.gr-page nav,.gr-review{display:flex;align-items:center;gap:10px}
    .gr-flex,.gr-prob{justify-content:space-between;flex-wrap:wrap}
    .gr-logo,.gr-glyph{display:grid;place-items:center;width:40px;height:40px;border-radius:11px;background:#0a3444;color:#82edd4}
    .gr-brand span,.gr-grade{border-radius:5px;font-size:12px;padding:2px 7px;font-weight:500;background:var(--soft);color:var(--accent);white-space:nowrap}
    .gr-page nav{border-bottom:1px solid var(--line);gap:26px}
    .gr-page nav button{padding:6px 1px 12px;font-weight:550;color:var(--muted);border-bottom:2px solid transparent}
    .gr-page nav small{margin-left:auto;padding-bottom:5px}
    .gr-page nav button[aria-pressed=true]{border-color:var(--accent);color:var(--accent)}
    .gr-card{min-width:0;background:var(--paper);border:1px solid var(--line);border-radius:12px;overflow:hidden;box-shadow:0 2px 5px #122d4204}
    .gr-pad,.gr-review{padding:20px}
    .gr-page label{font-size:13px;color:var(--muted);font-weight:500}
    .gr-page input,.gr-page select,.gr-page .gr-btn{
      max-width:100%;min-width:0;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:7px;
      height:38px;padding:0 11px;font-size:14px;display:block
    }
    .gr-page header select{max-width:min(100%,340px);text-overflow:ellipsis;font-size:13px;height:34px;color:var(--muted)}
    .gr-page label :is(input,select){margin-top:6px;width:100%}
    .gr-inputs{display:grid;align-items:end;grid-template-columns:158px 160px minmax(0,1fr) auto auto;gap:10px}
    .gr-inputs label{min-width:0}
    .gr-page .gr-btn{font-weight:550;color:var(--accent);padding-inline:16px}
    .gr-page .gr-btn:hover:not(:disabled),.gr-item:hover{background:var(--base)}
    .gr-page .gr-primary,.gr-page .gr-primary:hover:not(:disabled){background:#00695f;border-color:#00695f;color:white;padding-inline:21px}
    .gr-page .gr-primary:hover:not(:disabled){background:#00584e}
    .gr-source{flex-wrap:wrap;margin-top:15px;font-size:12px;color:var(--muted)}
    .gr-warning{color:var(--warn)}
    .gr-peer{flex-basis:100%;line-height:1.5}
    .gr-page .gr-link{font-size:12px;font-weight:600;color:var(--accent);margin-left:9px}
    .gr-page .gr-link:hover{text-decoration:underline}
    .gr-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px;padding:52px 18px}
    .gr-empty p{color:var(--muted);font-size:13px}
    .gr-empty .gr-btn{margin-top:10px}
    .gr-glyph{background:var(--soft);color:var(--accent);margin-bottom:6px;width:52px;height:52px;border-radius:50%}
    .gr-review{gap:26px}
    .gr-review label{min-width:185px}
    .gr-review-body{flex:1;border-left:1px solid var(--line);padding-left:26px}
    .gr-stats{margin-top:10px;justify-content:space-between;flex-wrap:wrap}
    .gr-stats>div{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap}
    .gr-stats strong{font-size:21px;font-weight:620}
    .gr-results{display:grid;grid-template-columns:minmax(0,1.27fr) minmax(408px,1fr);align-items:start;gap:16px}
    .gr-title{padding:16px 18px}
    .gr-row{display:grid;grid-template-columns:1.15fr 1.2fr 1fr 1fr;align-items:center;gap:5px;width:100%;text-align:right}
    .gr-page .gr-row{padding:11px 17px;border-top:1px solid var(--line);border-radius:0}
    .gr-row span:first-child{text-align:left}
    .gr-row small{display:block;font:11px/1.5 ui-monospace,monospace;margin-top:2px}
    .gr-row b{font-weight:600}
    .gr-page .gr-heading{background:var(--base);font-size:12px;color:var(--muted);padding-block:9px}
    .gr-page .gr-item[aria-pressed=true]{background:var(--soft);box-shadow:inset 3px 0 var(--accent)}
    .gr-item span:nth-child(2){display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap}
    .gr-grade[data-level=高],.gr-notice,.gr-error{background:var(--warnBg);color:var(--warn)}
    .gr-grade[data-level=中]{background:var(--base);color:var(--muted);box-shadow:inset 0 0 0 1px var(--line)}
    .gr-legend{padding:13px 18px;border-top:1px solid var(--line)}
    .gr-error,.gr-notice{border-radius:7px;font-size:13px;padding:12px 16px;overflow-wrap:anywhere}
    .gr-list .gr-error{margin:8px 12px}
    .gr-rise{color:var(--rise)}.gr-fall{color:var(--fall)}
    .gr-side{min-width:0;scroll-margin-top:14px}
    .gr-detail{padding:0 18px 14px}
    .gr-detail .gr-title{padding-inline:0}
    .gr-outcome{font-size:13px;padding:9px 12px;border-radius:6px;background:var(--base)}
    .gr-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:18px 0 10px}
    .gr-model{font-size:13px;padding-right:16px}
    .gr-model+.gr-model{border-left:1px solid var(--line);padding:0 0 0 16px}
    .gr-prob{margin-top:8px;gap:2px;align-items:baseline}
    .gr-prob strong{font-size:22px;color:var(--accent)}
    .gr-model+.gr-model strong{color:var(--blue)}
    .gr-track{height:7px;background:var(--line);border-radius:3px;overflow:hidden;position:relative;margin:3px 0 9px}
    .gr-track i{position:absolute;inset:0 auto 0 0}
    .gr-bound{margin-top:6px}
    .gr-subhead{border-top:1px solid var(--line);margin-top:14px;padding:14px 0 6px}
    .gr-detail .gr-notice{font-size:12px;margin-top:12px;padding:8px 10px}
    .gr-detail dl div{font-size:13px;padding:6px 0;gap:3px}
    .gr-detail dt{color:var(--muted)}
    .gr-detail dd{font-weight:550}
    .gr-origin{display:block;border-top:1px solid var(--line);margin-top:10px;padding-top:12px}
    @container(max-width:950px){
      .gr-work{padding:20px;gap:14px}
      .gr-results{grid-template-columns:minmax(0,1fr)}
      .gr-stats>div{gap:5px}
      .gr-stats strong{font-size:18px}
      .gr-review,.gr-review-body{gap:16px;padding-left:16px}
    }
    @container(max-width:860px){
      .gr-inputs{grid-template-columns:repeat(2,minmax(0,1fr))}
      .gr-grow{grid-column:1/-1}
    }
    @container(max-width:760px){
      .gr-review{align-items:stretch;flex-direction:column}
      .gr-review-body{border:0;padding-left:0}
      .gr-review label{display:flex;align-items:center;gap:10px}
      .gr-page .gr-review select{width:auto;margin:0}
      .gr-page header select{max-width:min(100%,250px)}
      .gr-page nav{gap:16px}
    }
    @container(max-width:525px){
      .gr-work{padding:14px 10px}
      .gr-page .gr-pad,.gr-page .gr-review{padding:14px}
      .gr-page h1{font-size:20px}
      .gr-page nav small{display:none}
      .gr-page .gr-row{padding:10px;font-size:13px;grid-template-columns:1.25fr 1fr 1fr 1fr;gap:3px}
      .gr-page .gr-heading{font-size:11px}
      .gr-item span:nth-child(2){flex-direction:column;align-items:end;gap:2px}
      .gr-inputs .gr-btn{padding-inline:8px}
      .gr-stats{display:grid;grid-template-columns:repeat(3,1fr)}
      .gr-stats>div{flex-direction:column;gap:0}
      .gr-page .gr-detail{padding-inline:12px}
      .gr-model{padding-right:9px}
      .gr-model+.gr-model{padding-left:9px}
      .gr-model .gr-flex{gap:3px}
      .gr-bound{font-size:11px}
      .gr-grade{font-size:11px;padding:2px 5px}
      .gr-title{padding:14px}
    }
    @container(max-width:380px){
      .gr-inputs label{grid-column:1/-1}
    }`;
    return {
      inject:['slots','locale','layout','sessions','uiSession','connection'],
      apply(ctx) {
        ctx.effect(()=>ctx.locale.register(NS,{zh:{panel:'低开风险识别'},en:{panel:'Opening Gap Risk'}}),'gap-risk: locale');
        const t=ctx.locale.bind(NS);
        ctx.slots.inject('main',()=>ctx.slots.register({name:'main',key:PANEL,locale:NS},()=>h(Page,{ctx})));
        ctx.slots.inject('sidebar.panellist',()=>ctx.slots.register(
          {name:'sidebar.panellist',id:PANEL,order:31,label:()=>t('panel'),locale:NS},()=>h(Icon)));
      }
    };
  }
});
