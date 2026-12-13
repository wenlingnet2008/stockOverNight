/** Stitch component structures and live workbench. Bundled into the host's single-file client. */
export function createWorkbench(React, services) {
  const h = React.createElement;
  const { useSnapshot, pickForm, configService, ConfigEditor, StyleTag } = services;
  const date = (value = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(value));
  const time = (value, full = true) => {
    if (!value) return '—';
    const raw = String(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw + ' CST · 仅行情日期';
    if (/^\d{14}$/.test(raw)) return `${raw.slice(0,4)}-${raw.slice(4,6)}-${raw.slice(6,8)} ${raw.slice(8,10)}:${raw.slice(10,12)}:${raw.slice(12,14)} CST`;
    const instant = new Date(value);
    if (!Number.isFinite(instant.getTime())) return raw;
    return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', ...(full ? { year:'numeric',month:'2-digit',day:'2-digit' } : {}), hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23' }).format(instant) + ' CST';
  };
  const number = (v, digits = 2) => v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('zh-CN', { minimumFractionDigits:digits,maximumFractionDigits:digits });
  const money = (v) => v == null ? '—' : '¥' + number(v);
  const pct = (v) => v == null || !Number.isFinite(Number(v)) ? '—' : (Number(v)>0?'+':'') + number(v) + '%';
  const score = (p) => p.score ?? p.quant_score;
  const change = (p) => p.pct ?? p.pctChange;
  const mono = (v, props = {}) => h('span', {className:'wb-mono',...props},v);
  const pnl = (v, percent = false) => h('span', {className:'wb-mono ' + (v > 0 ? 'wb-rise' : v < 0 ? 'wb-fall' : '')}, percent ? pct(v) : number(v));
  const statusNames = {pending:'待确认',filled:'已成交',cancelled:'已取消',expired:'已过期'};
  const actionable = (o) => ['pending','expired'].includes(o.status);
  const sourceName = (id) => id === 'tencent' ? '腾讯财经' : id === 'klineapi' ? 'KLineAPI' : id || '尚无行情';
  function Button({ children, primary, quiet, icon, className = '', ...props }) {
    return h('button', {type:'button',className:'wb-button ' + (primary?'primary ':'') + (quiet?'quiet ':'') + (icon?'icon ':'') + className,...props},children);
  }
  function Badge({ children, tone = '' }) { return h('span', {className:'wb-badge '+tone},children); }
  function Notice({ children, tone = '', ...props }) { return h('div', {className:'wb-notice '+tone,role:tone==='error'?'alert':'status',...props},children); }
  function Card({ title, subtitle, action, children, className = '', body = true }) {
    return h('section',{className:'wb-card '+className},title||action?h('header',{className:'wb-card-head wb-between'},h('div',null,h('h2',null,title),subtitle?h('p',{className:'wb-small wb-muted'},subtitle):null),action):null,
      body?h('div',{className:'wb-card-body'},children):children);
  }
  function Tabs({ items, value, onChange, label = '页面导航' }) {
    return h('div',{className:'wb-tabs',role:'tablist','aria-label':label},items.map((item)=>h('button',{type:'button',key:item.id,className:'wb-tab',role:'tab','aria-selected':value===item.id,onClick:()=>onChange(item.id)},item.label,item.count?h(Badge,{tone:'warning'},mono(item.count)):null)));
  }
  function Table({ columns, rows, rowKey = (r)=>r.id??r.code, onRow, selected, empty = '暂无记录' }) {
    return h('div',{className:'wb-table-wrap'},h('table',{className:'wb-table'},h('thead',null,h('tr',null,columns.map((c)=>h('th',{key:c.key,scope:'col',className:c.numeric?'numeric':''},c.label)))),
      h('tbody',null,rows.length?rows.map((r,i)=>h('tr',{key:rowKey(r),className:(onRow?'clickable ':'')+(selected===rowKey(r)?'selected':''),tabIndex:onRow?0:undefined,'aria-label':onRow?'查看 '+(r.name||r.code||r.tradeDate):undefined,
        onClick:onRow?(event)=>{if(event.target.closest('button,input,a,select'))return;onRow(r);}:undefined,
        onKeyDown:onRow?(event)=>{if(event.target!==event.currentTarget)return;if(event.key==='Enter'||event.key===' '){event.preventDefault();onRow(r);}}:undefined},columns.map((c)=>h('td',{key:c.key,className:c.numeric?'numeric':''},c.render?c.render(r,i):r[c.key])))):
        h('tr',null,h('td',{colSpan:columns.length},h('div',{className:'wb-empty'},empty))))));
  }
  function Modal({ id, title, children, onClose, wide, drawer, locked }) {
    React.useEffect(()=>{
      const previous=document.activeElement, dialog=document.getElementById(id);
      dialog?.focus();
      const keydown=(event)=>{
        if(event.key==='Escape'&&!locked){event.stopPropagation();onClose();}
        if(event.key!=='Tab')return;
        const targets=[...(dialog?.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]')??[])];
        const first=targets[0],last=targets.at(-1);
        if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog)){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
      };
      dialog?.addEventListener('keydown',keydown);
      return()=>{dialog?.removeEventListener('keydown',keydown);previous?.isConnected&&previous.focus();};
    },[id,locked]);
    return h('div',{className:'wb-overlay'},h('section',{id,role:'dialog','aria-modal':true,'aria-labelledby':id+'-title',tabIndex:-1,className:'wb-modal '+(wide?'wide ':'')+(drawer?'drawer':'')},
      h('header',{className:'wb-modal-head wb-between'},h('h2',{id:id+'-title'},title),h(Button,{icon:true,'aria-label':'关闭',disabled:locked,onClick:onClose},'×')),
      h('div',{className:'wb-modal-body'},children)));
  }
  function Empty({ title, description, action }) { return h('div',{className:'wb-empty'},h('span',{className:'wb-empty-symbol','aria-hidden':true},'◇'),h('h2',null,title),h('p',null,description),action); }
  function Metrics({ account }) {
    return h('div',{className:'wb-metrics'},[['总权益',money(account?.equity),'含当前持仓估值'],['可用现金',money(account?.cash),'待确认订单不冻结资金'],['当前浮动盈亏',number(account?.unrealizedPnl),'按最近一次有效估值',account?.unrealizedPnl],['累计已实现盈亏',number(account?.realizedPnl),'已扣除买卖费用',account?.realizedPnl]].map(([label,value,foot,amount])=>
      h(Card,{key:label,className:'wb-metric',body:false},h('span',{className:'wb-small wb-muted'},label),h('strong',{className:'wb-metric-value '+(amount>0?'wb-rise':amount<0?'wb-fall':'')},value),h('span',{className:'wb-small wb-muted'},foot))));
  }
  function Steps({ pick }) {
    const entries=Object.entries(pick.steps??{});
    const render=([key,s])=>h('section',{key,className:'wb-step'},
      h('div',{className:'wb-between'},h('h3',null,s.name),h('div',{className:'wb-row'},h(Badge,{tone:s.pass===true?'primary':s.pass===false?'warning':''},s.pass===true?'通过':s.pass===false?'未通过':'未评估'),mono(`${number(s.score,0)} / ${number(s.max,0)}`))),
      h('div',{className:'wb-score-track'},h('span',{style:{width:Math.min(100,Math.max(0,s.max>0?s.score/s.max*100:0))+'%'}})),h('p',{className:'wb-small wb-muted'},'实际值：',mono(s.value??'—'),' · ',s.desc));
    return h('div',{className:'wb-stack'},entries.length?h('div',{className:'wb-stack'},h('h3',null,'八步校验'),entries.filter(([key])=>key.startsWith('s')).map(render),h('h3',null,'额外加分项'),entries.filter(([key])=>!key.startsWith('s')).map(render)):h(Notice,{tone:'info'},'这份记录没有逐步评分数据'),
      h('p',{className:'wb-small wb-muted'},'总分用于策略排序，不表示上涨概率。'));
  }
  function Chart({ points, candles, label, gap = false }) {
    const valid=(points??[]).filter((p)=>Number.isFinite(p.y));
    if(!valid.length)return h(Empty,{title:'暂无图表数据',description:'等待有效行情或估值快照。'});
    const width=600,height=230,left=64,right=16,top=16,bottom=42;
    const ys=valid.flatMap((p)=>[p.y,p.avg,...(p.ma??[]),...(candles?[p.open,p.high,p.low]:[])].filter(Number.isFinite));
    let min=Math.min(...ys),max=Math.max(...ys);if(min===max){min-=1;max+=1;}const pad=(max-min)*.08;min-=pad;max+=pad;
    const xmin=Math.min(...valid.map((p)=>p.x)),xmax=Math.max(...valid.map((p)=>p.x));
    const x=(p)=>left+(p.x-xmin)/Math.max(1,xmax-xmin)*(width-left-right);
    const y=(v)=>top+(max-v)/(max-min)*(height-top-bottom);
    const segments=[];let segment=[];
    for(const p of valid){if(gap&&segment.length&&(date(p.x)!==date(segment.at(-1).x)||p.x-segment.at(-1).x>4*3600000)){segments.push(segment);segment=[];}segment.push(p);}if(segment.length)segments.push(segment);
    const path=(items,key)=>items.filter((p)=>Number.isFinite(key(p))).map((p,i)=>(i?'L':'M')+x(p).toFixed(2)+','+y(key(p)).toFixed(2)).join(' ');
    return h('svg',{viewBox:`0 0 ${width} ${height}`,className:'wb-chart',role:'img','aria-label':label},
      [0,1,2,3].map((i)=>{const v=min+(max-min)*i/3;return h('g',{key:'grid'+i},h('line',{x1:left,x2:width-right,y1:y(v),y2:y(v),className:'wb-chart-grid'}),h('text',{x:left-8,y:y(v)+4,textAnchor:'end'},number(v)));}),
      candles?valid.map((p,i)=>h('g',{key:'candle'+i,className:p.y>=p.open?'wb-chart-up':'wb-chart-down'},h('line',{x1:x(p),x2:x(p),y1:y(p.high),y2:y(p.low)}),h('rect',{x:x(p)-Math.max(1,Math.min(4,(width-left-right)/valid.length/3)),y:Math.min(y(p.open),y(p.y)),width:Math.max(2,Math.min(8,(width-left-right)/valid.length*.6)),height:Math.max(1,Math.abs(y(p.open)-y(p.y)))}))):
        segments.map((items,i)=>h('path',{key:'line'+i,d:path(items,(p)=>p.y),className:'wb-chart-line'})),
      [0,1,2].map((i)=>h('path',{key:'ma'+i,d:path(valid,(p)=>candles?p.ma?.[i]:i===0?p.avg:undefined),className:i===0?'wb-chart-average':i===1?'wb-chart-ma10':'wb-chart-ma20'})),
      gap?segments.slice(1).map((s,i)=>h('g',{key:'gap'+i},h('line',{x1:x(s[0]),x2:x(s[0]),y1:top,y2:height-bottom,className:'wb-chart-gap'}),h('text',{x:x(s[0])+4,y:top+14},'跨日 / 采样缺口'))):null,
      [valid[0],valid[Math.floor(valid.length/2)],valid.at(-1)].map((p,i)=>h('text',{key:'label'+i,x:x(p),y:height-12,textAnchor:i===0?'start':i===2?'end':'middle'},p.label)),
      valid.length===1?h('circle',{cx:x(valid[0]),cy:y(valid[0].y),r:3,fill:'var(--light-primary)'}):null);
  }
  function StockDrawer({ pick, recommendationId, data, onClose }) {
    const [detail,setDetail]=React.useState(null),[error,setError]=React.useState(null),[chartTab,setChartTab]=React.useState('minutes');
    React.useEffect(()=>{let cancelled=false;setDetail(null);setError(null);data.stockDetails({code:pick.code,recommendationId}).then((value)=>{if(!cancelled)setDetail(value);}).catch((e)=>{if(!cancelled)setError(e.message);});return()=>{cancelled=true;};},[pick.code,recommendationId,data]);
    const bars=(detail?.kline??[]).slice(-80);
    const candles=bars.map((b,i)=>({x:i,label:b.date,y:Number(b.close),open:Number(b.open),high:Number(b.high),low:Number(b.low),ma:[5,10,20].map((n)=>i+1<n?undefined:bars.slice(i+1-n,i+1).reduce((sum,v)=>sum+Number(v.close),0)/n)}));
    const points=(detail?.minutes?.points??[]).map((p,i)=>({x:i,label:p.time,y:Number(p.price),avg:p.avg==null?undefined:Number(p.avg)}));
    return h(Modal,{id:'wb-stock-detail',title:pick.name+' · '+pick.code,drawer:true,onClose},
      h('div',{className:'wb-between'},h('div',{className:'wb-row'},mono(money(pick.price)),pnl(change(pick),true)),h(Badge,{tone:'primary'},mono(number(score(pick),0)+' / 100'))),
      h('p',{className:'wb-small wb-muted'},'评分对应推荐快照；图表来源：'+sourceName(detail?.source)+' · '+(detail?.adjustment??'归档口径')),
      error?h(Notice,{tone:'error'},error):null,
      !detail&&!error?h('div',{className:'wb-loading',role:'status'},'正在读取个股图表…'):null,
      detail?h(React.Fragment??'div',null,
        h(Tabs,{items:[{id:'minutes',label:'分时与均价线'},{id:'kline',label:'日 K · MA5/10/20'}],value:chartTab,onChange:setChartTab,label:'个股图表'}),
        detail.historical&&!points.length&&!candles.length?h(Empty,{title:'未保存当时图表数据',description:'八步评分与建仓计划仍可查看。'}):h(Chart,{points:chartTab==='kline'?candles:points,candles:chartTab==='kline',label:chartTab==='kline'?'日 K 与 MA5/10/20':'分时价格与均价线'}),
        chartTab==='kline'?h('p',{className:'wb-small wb-muted'},'MA5：琥珀色 · MA10：灰绿色 · MA20：棕色；空心 / 实心区分开收盘价格。'):null,
        (detail.warnings??[]).map((w,i)=>h(Notice,{key:i},w))):null,
      h('h2',null,'八步评分与加分项'),h(Steps,{pick}),h(Notice,{tone:'info'},Object.values(pick.steps??{}).some((s)=>s.pass==null)?'存在未评估步骤，请核对数据缺口。':'当前批次各步骤评估状态如上。'));
  }
  function Compare({ picks, onClose }) {
    const fields=[['评分',(p)=>mono(number(score(p),0)+' / 100')],['价格',(p)=>mono(money(p.price))],['涨幅',(p)=>pnl(change(p),true)],['量比',(p)=>mono(number(p.vol_ratio??p.volumeRatio))],['换手率',(p)=>mono(number(p.turnover??p.turnoverRate)+'%')],['流通市值',(p)=>mono(number(p.float_mv/1e8)+' 亿')],['通过步骤',(p)=>mono((p.passed_count??'—')+' / 8')],['数据完整性',(p)=>Object.values(p.steps??{}).some((s)=>s.pass==null)?'存在未评估':'已评估']];
    const keys=[...new Set(picks.flatMap((p)=>Object.keys(p.steps??{})))];
    keys.forEach((key)=>fields.push([picks.find((p)=>p.steps?.[key])?.steps[key].name,(p)=>{const s=p.steps?.[key];return s?`${s.pass===true?'通过':s.pass===false?'未通过':'未评估'} · ${s.score} / ${s.max}`:'未保存';}]));
    return h(Modal,{id:'wb-compare',title:'候选并排对比 · 同一推荐批次',wide:true,onClose},h(Table,{columns:[{key:'label',label:'比较项目'},...picks.map((p)=>({key:p.code,label:h('div',null,p.name,mono(p.code)),render:(row)=>row.render(p)}))],rows:fields.map(([label,render])=>({id:label,label,render}))}));
  }
  function OrderDialog({ draft, data, account, provider, onClose }) {
    const [shares,setShares]=React.useState(String(draft.shares??100)),[review,setReview]=React.useState(null),[error,setError]=React.useState(null),[busy,setBusy]=React.useState(false),[receipt,setReceipt]=React.useState(null),[now,setNow]=React.useState(Date.now());
    React.useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
    const order=review?.order,side=order?.side??draft.side;
    const seconds=order?Math.max(0,Math.ceil((Date.parse(order.expiresAt)-now)/1000)):0;
    const expired=Boolean(order)&&(seconds===0||order.tradeDate!==date());
    const run=async(fn)=>{if(busy)return;setBusy(true);setError(null);try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}};
    const prepare=()=>run(async()=>{
      const count=Number(shares);
      if(!draft.orderId&&(!Number.isSafeInteger(count)||count<=0||count%100!==0))throw Error('股数须为 100 股整手，请输入正整数手数。');
      const value=draft.orderId||order?await data.review(draft.orderId??order.id):await data.prepare({code:draft.code,side,shares:count,...(side==='buy'?{recommendationId:draft.recommendationId}:{})});
      setReview(value);setNow(Date.now());
    });
    const confirm=()=>run(async()=>{if(expired)throw Error('报价已过期，请重新报价并复核。');const value=await data.confirm(order.id,review.confirmationToken);setReceipt(value.order??order);});
    const cancel=()=>run(async()=>{const id=order?.id??draft.orderId;if(id)await data.cancel(id);onClose();});
    const stock=order??draft;
    const rows=order?[['参考价格',money(order.price)],['股数',number(order.shares,0)+' 股'],['订单金额',money(order.amount)],['预计费用',money(order.fee)],['现金变化',money(order.cashChange)],['确认后现金',money(account.cash+order.cashChange)],['报价时间',time(order.quoteTime)],['报价截止',time(order.expiresAt)]]:[];
    return h(Modal,{id:'oh-sim-dialog',title:receipt?'模拟成交回执':order?'确认模拟'+(side==='buy'?'买入':'卖出'):'准备模拟'+(side==='buy'?'买入':'卖出'),onClose,locked:busy},
      h(Badge,{tone:'account'},'模拟账户 · 逐笔确认'),h('div',{className:'wb-order-stage'},['输入股数','获取报价并复核','用户确认','成交回执'].map((label,i)=>h('span',{key:label,className:(receipt?i===3:order?i===2:i===0)?'active':''},mono(String(i+1).padStart(2,'0')),' ',label))),
      h('div',{className:'wb-between'},h('h2',null,stock.name),mono(stock.code),h(Badge,{tone:'primary'},side==='buy'?'模拟买入':'模拟卖出')),
      receipt?h('div',{className:'wb-stack'},h(Notice,{tone:'info'},'已完成模拟成交，账户与持仓已同步。'),h('div',{className:'wb-review-grid'},[['成交编号',receipt.fillId??receipt.id],['成交时间',time(receipt.confirmedAt)],['成交价格',money(receipt.price)],['成交股数',number(receipt.shares,0)+' 股'],['费用',money(receipt.fee)],['现金变化',money(receipt.cashChange)]].map(([label,value])=>h('dl',{key:label},h('dt',null,label),h('dd',{className:'wb-mono'},value)))),h(Button,{primary:true,onClick:onClose},'完成')):
        h('div',{className:'wb-stack'},
          !order?h('div',{className:'oh-field'},h('label',{htmlFor:'oh-order-shares'},'模拟股数 · 100 股整手'),h('input',{id:'oh-order-shares',className:'wb-input wb-mono',type:'number',min:100,step:100,value:shares,disabled:busy||Boolean(draft.orderId),onChange:(e)=>setShares(e.target.value)}),h('p',{className:'wb-small wb-muted'},draft.orderId?'原订单股数固定，重新报价后复核。':'准备订单不会扣款或增加持仓。')):null,
          order?h('div',{className:'wb-review-grid'},rows.map(([label,value])=>h('dl',{key:label},h('dt',null,label),h('dd',{className:'wb-mono'},value)))):null,
          order?h(Notice,{tone:expired?'':'info'},expired?'报价已过期或跨日，请重新报价并复核。':h('span',null,'报价剩余 ',mono(`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`),' · 来源：',sourceName(review.source??provider))):null,
          h('p',{className:'wb-small wb-muted'},'按参考报价即时模拟成交；费用和现金以本次复核为准。止盈、止损与清仓时间仅作纪律提示。'),
          error?h(Notice,{tone:'error'},error):null,
          h('div',{className:'wb-between'},h(Button,{disabled:busy,onClick:cancel},order||draft.orderId?'取消该订单':'取消'),h('div',{className:'wb-row'},order?h(Button,{disabled:busy,onClick:prepare},'重新报价并复核'):null,h(Button,{primary:true,disabled:busy||Boolean(order&&expired),onClick:order?confirm:prepare},busy?'处理中…':order?'确认模拟'+(side==='buy'?'买入':'卖出'):'获取报价并复核')))));
  }
  function ReceiptDrawer({ order, data, onClose }) {
    const [detail,setDetail]=React.useState(null),[error,setError]=React.useState(null);
    React.useEffect(()=>{let cancelled=false;data.orderDetails(order.id).then((v)=>{if(!cancelled)setDetail(v);}).catch((e)=>{if(!cancelled)setError(e.message);});return()=>{cancelled=true;};},[order.id,data]);
    const names={prepared:'准备订单',reviewed:'重新报价',cancelled:'用户取消',user_confirmed:'用户确认成交'};
    return h(Modal,{id:'wb-order-detail',title:'模拟订单详情 · '+order.name,drawer:true,onClose},h(Badge,{tone:actionable(order)?'warning':'primary'},statusNames[order.status]),
      h('div',{className:'wb-review-grid'},[['股票',order.code],['方向',order.side==='buy'?'模拟买入':'模拟卖出'],['股数',number(order.shares,0)],['参考价格',money(order.price)],['费用',money(order.fee)],['现金变化',money(order.cashChange)],['报价时间',time(order.quoteTime)],['订单编号',order.id]].map(([label,value])=>h('dl',{key:label},h('dt',null,label),h('dd',{className:'wb-mono'},value)))),
      error?h(Notice,{tone:'error'},error):null,!detail&&!error?h('div',{className:'wb-loading'},'读取成交回执…'):null,
      detail?.fill?h(Notice,{tone:'info'},'成交编号：'+detail.fill.id+' · '+time(detail.fill.filledAt)):null,
      h('h2',null,'订单状态记录'),(detail?.events??[]).map((e,i)=>h('div',{key:i,className:'wb-step'},h('h3',null,names[e.event]??e.event),h('p',{className:'wb-small wb-mono wb-muted'},time(e.createdAt)))));
  }
  const stockCell=(p)=>h('div',null,h('strong',null,p.name||p.code),h('small',{className:'wb-mono'},p.code));
  function Picks({ picks, plan, canTrade, onOrder, onDetail, busy }) {
    const allocations=new Map((plan?.allocation??[]).map((a)=>[a.code,a]));
    if(!picks.length)return h(Empty,{title:'本轮保持空仓',description:'没有股票通过当前筛选条件，空仓也是策略结果。'});
    return h('div',{className:'wb-picks'},picks.map((p)=>{const allocation=allocations.get(p.code);return h('article',{key:p.code,className:'wb-pick'},
      h('div',{className:'wb-between'},h('div',null,h('h3',null,p.name),h('span',{className:'wb-mono wb-small wb-muted'},p.code)),mono(number(score(p),0),{className:'wb-mono wb-pick-score'})),
      h('div',{className:'wb-row'},mono(money(p.price),{className:'wb-mono wb-price'}),pnl(change(p),true)),
      h('div',{className:'wb-row wb-small wb-muted'},'量比 ',mono(number(p.vol_ratio??p.volumeRatio)),' · 通过 ',mono((p.passed_count??'—')+'/8')),
      h('div',{className:'wb-row wb-small'},'计划股数 ',mono(allocation?number(allocation.shares,0):'未分配')),
      h(Button,{quiet:true,onClick:()=>onDetail(p)},'查看八步评分'),h(Button,{primary:true,disabled:busy||!canTrade,onClick:()=>onOrder({code:p.code,name:p.name,side:'buy',shares:allocation?.shares??100})},'准备模拟买入'));}));
  }
  function RiskRail({ screen, plan, account, config, failedCodes }) {
    const buffer=account?.equity>0?account.cash/account.equity*100:null;
    const warningList=[...(screen?.warnings??[]),...(screen?.dataGaps??[])];
    const rules=config.plan??{};
    return h(Card,{title:'风险与纪律提示'},h('div',{className:'wb-stack'},
      h('div',null,h(Badge,{tone:'warning'},'纪律提示 · 手动确认执行'),h('p',{className:'wb-small wb-muted'},'清仓与止盈止损不会自动下单。')),
      h('div',{className:'wb-risk-item'},h('h3',null,'现金缓冲'),h('p',{className:'wb-small wb-muted'},'实际 ',mono(buffer==null?'—':number(buffer)+'%'),' · 最低要求 ',mono(number(config.cashBufferPct??20,0)+'%')),buffer!=null&&buffer<(config.cashBufferPct??20)?h(Badge,{tone:'warning'},'低于现金缓冲要求'):null),
      h('div',{className:'wb-risk-item'},h('h3',null,'仓位纪律'),h('p',{className:'wb-small wb-muted'},'单票上限 ',mono(number(config.maxPositionPct??35,0)+'%'),' · 最多 ',mono(config.topN??3),' 只 · 不补仓')),
      h('div',{className:'wb-risk-item'},h('h3',null,'次日退出'),h('p',{className:'wb-small wb-muted'},'卖出窗口 ',mono(rules.exitWindow??'09:30-10:00'),'；',mono(rules.forceExitTime??'10:00'),' 前清仓。'),h('p',{className:'wb-small wb-muted'},'开盘涨幅 ≥ ',mono((rules.takeProfitGapPct??3)+'%'),' 止盈；≤ ',mono('-'+(rules.stopLossGapPct??2)+'%'),' 止损。')),
      failedCodes?.length?h(Notice,null,'估值更新失败：'+failedCodes.join('、')+'，保留上次快照。'):null,
      warningList.length?h('div',{className:'wb-risk-item'},h('h3',null,'行情与数据缺口'),warningList.slice(0,4).map((w,i)=>h('p',{className:'wb-small wb-muted',key:i},typeof w==='string'?w:JSON.stringify(w))),warningList.length>4?h('p',{className:'wb-small'},'其余 '+(warningList.length-4)+' 项在尾盘选股查看。'):null):h('div',{className:'wb-risk-item'},h('h3',null,'行情状态'),h('p',{className:'wb-small wb-muted'},screen?'请按实际行情日期核对本轮推荐。':'尚未生成本轮推荐。'))));
  }
  function Today({ state, config, stage, onStage, navigate, generate, onOrder, onDetail, canTrade }) {
    const account=state.account,screen=state.selected?.screen,plan=state.selected?.plan;
    const sells=(account?.positions??[]).filter((p)=>p.availableShares>=100),pending=(account?.orders??[]).filter(actionable);
    const tasks=[{id:'sell',title:sells.length?`${sells.length} 只持仓可卖`:'核对次日持仓',description:sells.length?'检查开盘表现与清仓纪律，逐只确认模拟卖出。':'当前没有可卖持仓，买入当日遵循 T+1。',label:'查看持仓',action:()=>navigate('positions')},
      {id:'order',title:`${pending.length} 笔订单待复核`,description:'核对价格与费用后确认，过期订单需重新报价。',label:'复核订单',action:()=>navigate('positions','orders')},
      {id:'scan',title:'生成本轮尾盘推荐',description:screen?`最近批次：${screen.tradeDate}，共 ${screen.top.length} 只候选。`:'扫描配置板块，核对八步评分与数据完整性。',label:'生成最新推荐',action:generate},
      {id:'review',title:'回看交易与盈亏',description:'查看推荐批次、成交费用和持仓估值快照。',label:'查看复盘',action:()=>navigate('history')}];
    const sequence=stage==='execute'?['sell','order','scan','review']:stage==='review'?['review','order','sell','scan']:['scan','order','sell','review'];
    return h('div',{className:'wb-stack wb-today'},h(Metrics,{account}),h('div',{className:'wb-between'},h('div',null,h('h2',null,'交易阶段焦点'),h('p',{className:'wb-small wb-muted'},'根据当前任务安排操作，所有交易逐笔确认。')),h('div',{className:'wb-stage',role:'tablist','aria-label':'交易阶段'},[['prepare','尾盘准备'],['execute','次日执行'],['review','盘后复盘']].map(([id,label])=>h('button',{key:id,type:'button',role:'tab','aria-selected':stage===id,onClick:()=>onStage(id)},label)))),
      h('div',{className:'wb-two-column'},h('div',{className:'wb-stack'},h(Card,{title:'今日任务',action:h(Badge,{tone:'primary'},'按阶段排序')},sequence.map((id,i)=>{const task=tasks.find((t)=>t.id===id);return h('article',{className:'wb-task',key:id},h('div',{className:'wb-task-copy'},h('span',{className:'wb-task-number'},String(i+1).padStart(2,'0')),h('div',null,h('h3',null,task.title),h('p',{className:'wb-small wb-muted'},task.description))),h(Button,{primary:i===0,disabled:state.busy,onClick:task.action},task.label));})),
        h(Card,{title:'Top 3 推荐摘要',subtitle:'按八步评分排序 · 价格为筛选时的快照',action:h(Button,{quiet:true,onClick:()=>navigate('screen')},'全部候选')},screen?h(Picks,{picks:screen.top.slice(0,3),plan,canTrade,onOrder,onDetail,busy:state.busy}):h(Empty,{title:'尚无推荐记录',description:'生成最新推荐后，查看评分与建仓计划。',action:h(Button,{primary:true,disabled:state.busy,onClick:generate},'生成最新推荐')}))),
        h(RiskRail,{screen,plan,account,config,failedCodes:state.failedCodes})));
  }
  function Screener({ state, generate, canTrade, onOrder, onDetail }) {
    const [query,setQuery]=React.useState(''),[onlyPlan,setOnlyPlan]=React.useState(false),[selected,setSelected]=React.useState([]),[compare,setCompare]=React.useState(false),[sort,setSort]=React.useState('rank');
    const screen=state.selected?.screen,plan=state.selected?.plan,top=screen?.top??[];
    const planCodes=new Set((plan?.allocation??[]).map((a)=>a.code));
    React.useEffect(()=>{setSelected([]);setCompare(false);},[state.selected?.record.id]);
    const picks=top.filter((p)=>(!onlyPlan||planCodes.has(p.code))&&(!query||p.code.includes(query)||p.name?.includes(query))).sort((a,b)=>sort==='score'?score(b)-score(a):sort==='pct'?change(b)-change(a):(a.rank??0)-(b.rank??0));
    const checked=top.filter((p)=>selected.includes(p.code));
    const toggle=(code)=>setSelected((old)=>old.includes(code)?old.filter((c)=>c!==code):old.length<3?[...old,code]:old);
    const columns=[{key:'select',label:'对比',render:(p)=>h('input',{type:'checkbox','aria-label':'对比 '+p.name,checked:selected.includes(p.code),disabled:!selected.includes(p.code)&&selected.length>=3,onChange:()=>toggle(p.code)})},{key:'rank',label:'排名',numeric:true},{key:'name',label:'股票',render:stockCell},{key:'price',label:'快照价格',numeric:true,render:(p)=>money(p.price)},{key:'pct',label:'涨幅',numeric:true,render:(p)=>pnl(change(p),true)},{key:'score',label:'评分',numeric:true,render:(p)=>number(score(p),0)},
      {key:'passed',label:'通过步骤',numeric:true,render:(p)=>(p.passed_count??'—')+'/8'},{key:'vr',label:'量比',numeric:true,render:(p)=>number(p.vol_ratio??p.volumeRatio)},{key:'turn',label:'换手率',numeric:true,render:(p)=>number(p.turnover??p.turnoverRate)+'%'},{key:'mv',label:'流通市值',numeric:true,render:(p)=>number(p.float_mv/1e8)+' 亿'},
      {key:'data',label:'数据状态',render:(p)=>h(Badge,{tone:Object.values(p.steps??{}).some((s)=>s.pass==null)?'warning':'primary'},Object.values(p.steps??{}).some((s)=>s.pass==null)?'存在未评估':'已评估')},
      {key:'action',label:'操作',render:(p)=>h(Button,{quiet:true,disabled:state.busy||!canTrade,onClick:()=>onOrder({code:p.code,name:p.name,side:'buy',shares:plan?.allocation?.find((a)=>a.code===p.code)?.shares??100})},'准备模拟买入')}];
    return h('div',{className:'wb-stack'},h('div',{className:'wb-metrics'},[['扫描股票',screen?.total],['筛选通过',screen?.accepted??screen?.stats?.kept],['候选榜',top.length],['计划标的',plan?.allocation?.length]].map(([label,value])=>h(Card,{key:label,className:'wb-metric',body:false},h('span',{className:'wb-small wb-muted'},label),h('strong',{className:'wb-metric-value'},number(value,0))))),
      state.busy?h('div',{className:'wb-loading',role:'status'},'操作处理中，扫描完成后会刷新推荐与计划…'):null,
      h(Card,{title:'候选榜',subtitle:screen?`${screen.tradeDate} · ${sourceName(screen.source)} · ${time(screen.generatedAt)}`:'默认候选数量 10 只，按策略配置生成。',action:h(Button,{primary:true,disabled:state.busy,onClick:generate},state.busy?'处理中…':'生成最新推荐'),body:false},
        h('div',{className:'wb-controls wb-between'},h('div',{className:'wb-row'},h('input',{id:'wb-candidate-search',type:'search',className:'wb-input',placeholder:'搜索股票名称 / 代码','aria-label':'搜索股票名称或代码',value:query,onChange:(e)=>setQuery(e.target.value)}),h('label',{className:'wb-row wb-small'},h('input',{type:'checkbox',checked:onlyPlan,onChange:(e)=>setOnlyPlan(e.target.checked)}),'仅计划标的'),h('select',{className:'wb-input','aria-label':'候选排序',value:sort,onChange:(e)=>setSort(e.target.value)},h('option',{value:'rank'},'排名排序'),h('option',{value:'score'},'评分降序'),h('option',{value:'pct'},'涨幅降序'))),h(Button,{disabled:checked.length<2,onClick:()=>setCompare(true)},'对比已选 ',mono(checked.length+'/3'))),
        h(Table,{columns,rows:picks,onRow:onDetail,empty:!screen?'尚未生成推荐':top.length?'没有匹配的候选':'本轮保持空仓'})),
      screen?.dataGaps?.length?h(Card,{title:'数据完整性'},screen.dataGaps.map((w,i)=>h('p',{key:i,className:'wb-small wb-muted'},typeof w==='string'?w:JSON.stringify(w)))):null,
      compare?h(Compare,{picks:checked,onClose:()=>setCompare(false)}):null);
  }
  function BuildPlan({ state, config, canTrade, onOrder }) {
    const plan=state.selected?.plan,account=state.account;
    if(!plan)return h(Card,null,h(Empty,{title:'暂无对应建仓计划',description:'生成最新推荐会同时创建本轮建仓计划；历史批次可能未归档计划。'}));
    const allocation=plan.allocation??[],planRules=state.selected?.screen?.paramsForPlan?.plan??config.plan;
    const unavailable=(a)=>{if(account.positions.some((p)=>p.code===a.code))return '已持有，不补仓';if(account.positions.length>=config.topN)return '已达持股数量上限';if(a.cost+a.estimatedBuyFee>account.cash-account.equity*config.cashBufferPct/100)return '现金不足或突破缓冲';if(a.cost>account.equity*config.maxPositionPct/100)return '超过实际单票上限';return '下单时再次复核';};
    return h('div',{className:'wb-stack'},h('div',{className:'wb-two-equal'},h(Card,{title:'策略测算计划',subtitle:'使用本次推荐归档的策略资金'},h('div',{className:'wb-review-grid'},[['策略资金',money(plan.capital)],['计划投入',money(plan.deployed)],['预计费用',money(plan.deployedFees)],['计划剩余现金',money(plan.cashLeft)]].map(([label,value])=>h('dl',{key:label},h('dt',null,label),h('dd',{className:'wb-mono'},value))))),
      h(Card,{title:'模拟账户实际可执行状态',subtitle:'订单按当前账户现金、权益与持仓复核'},h('div',{className:'wb-review-grid'},[['实际现金',money(account.cash)],['当前权益',money(account.equity)],['已有持仓',number(account.positions.length,0)+' 只'],['现金缓冲要求',number(config.cashBufferPct,0)+'%']].map(([label,value])=>h('dl',{key:label},h('dt',null,label),h('dd',{className:'wb-mono'},value)))))),
      h(Card,{title:'资金分配',subtitle:'股数按 100 股整手测算，预算包含买入费用'},h('div',{className:'wb-stack'},h('div',{className:'wb-allocation','aria-label':'计划资金分配'},allocation.map((a,i)=>h('span',{key:a.code,className:'slot-'+(i%3),style:{width:a.weightPct+'%'},title:a.name+' '+number(a.weightPct)+'%'},a.name+' '+number(a.weightPct,0)+'%')),h('span',{style:{flex:1}},'现金与费用')),h('div',{className:'wb-row wb-small'},allocation.map((a)=>h('span',{key:a.code},a.name+' ',mono(number(a.weightPct)+'%'))),'现金 ',mono(money(plan.cashLeft))))),
      h(Card,{title:'建仓明细',body:false},h(Table,{columns:[{key:'name',label:'股票',render:stockCell},{key:'price',label:'参考价格',numeric:true,render:(a)=>money(a.price)},{key:'shares',label:'计划股数',numeric:true,render:(a)=>number(a.shares,0)},{key:'cost',label:'买入金额',numeric:true,render:(a)=>money(a.cost)},{key:'fees',label:'预计费用',numeric:true,render:(a)=>money(a.estimatedBuyFee)},{key:'weight',label:'资金占比',numeric:true,render:(a)=>number(a.weightPct)+'%'},{key:'state',label:'实际账户核对',render:unavailable},{key:'action',label:'操作',render:(a)=>h(Button,{primary:true,disabled:state.busy||!canTrade,onClick:()=>onOrder({code:a.code,name:a.name,side:'buy',shares:a.shares})},'准备模拟买入')}],rows:allocation,empty:'本轮没有满足整手约束的标的'}),
        plan.skipped?.length?h('div',{className:'wb-card-body'},h('h3',null,'跳过原因'),plan.skipped.map((p)=>h('p',{className:'wb-small wb-muted',key:p.code},p.name+' '+p.code+'：'+p.reason))):null),
      h(Card,{title:'交易纪律时间轴'},h('ol',{className:'wb-timeline'},[['T 日尾盘',planRules.entryWindow,'分批买入，保留现金缓冲；买入后不补仓。'],['T+1 次日',planRules.exitWindow,'开盘止盈 +'+planRules.takeProfitGapPct+'%，止损 -'+planRules.stopLossGapPct+'%。'],['清仓纪律',planRules.forceExitTime,'最多持有 '+planRules.maxHoldDays+' 个交易日，逐笔确认模拟卖出。']].map(([label,when,description])=>h('li',{key:label},h('h3',null,label),mono(when),h('p',{className:'wb-small wb-muted'},description))))));
  }
  function Positions({ state, config, data, tab, setTab, onOrder, onReceipt }) {
    const [filter,setFilter]=React.useState('all');
    const account=state.account,positions=account.positions??[],orders=account.orders??[];
    const market=new Map((state.positionQuotes??[]).map((p)=>[p.code,p]));
    const failed=new Set(state.failedCodes??[]);
    const act=async(fn)=>{try{await fn();}catch{/* data adapter publishes actionable errors */}};
    const opening=(p)=>market.get(p.code)?.quoteTime===p.quoteTime?market.get(p.code)?.openPct:null;
    const discipline=(p)=>{
      const open=opening(p);
      if(p.availableShares<100)return 'T+1 不可卖';
      if(open!=null&&open>=config.plan.takeProfitGapPct)return '开盘止盈条件达标';
      if(open!=null&&open<=-config.plan.stopLossGapPct)return '开盘止损条件达标';
      return config.plan.forceExitTime+' 清仓纪律';
    };
    return h('div',{className:'wb-stack'},h(Metrics,{account}),h('div',{className:'wb-between'},h(Tabs,{items:[{id:'holdings',label:'当前持仓'},{id:'orders',label:'模拟订单',count:orders.filter(actionable).length}],value:tab,onChange:setTab,label:'持仓与订单'}),h(Button,{disabled:state.busy,onClick:()=>act(()=>data.refreshPnl())},state.busy?'更新中…':'更新估值')),
      h(Notice,{tone:'info'},'开盘涨跌幅按昨收计算，持仓浮盈亏按含费用成本计算。10:00 清仓和止盈止损仅作纪律提示，卖出需要用户逐笔确认。'),
      failed.size?h(Notice,null,'部分估值更新失败：'+[...failed].join('、')+'，对应股票保留上次快照。'):null,
      tab==='holdings'?h(Card,{title:'当前模拟持仓',body:false},h(Table,{rows:positions,columns:[{key:'name',label:'股票',render:stockCell},{key:'shares',label:'持仓股数',numeric:true,render:(p)=>number(p.shares,0)},{key:'available',label:'可卖股数',numeric:true,render:(p)=>h('div',null,number(p.availableShares,0),p.availableShares<p.shares?h('small',null,'买入当日 T+1 不可卖'):null)},
        {key:'cost',label:'含费用成本价',numeric:true,render:(p)=>money(p.averageCost)},{key:'price',label:'估值价格',numeric:true,render:(p)=>h('div',null,money(p.price),h('small',null,p.priceSource==='fill'?'成交价参考':time(p.quoteTime)),failed.has(p.code)?h(Badge,{tone:'warning'},'旧快照'):null)},
        {key:'opening',label:'开盘涨跌幅',numeric:true,render:(p)=>opening(p)==null?h('span',{className:'wb-small wb-muted'},'未取得 · 更新估值'):pnl(opening(p),true)},{key:'pnl',label:'持仓浮盈亏',numeric:true,render:(p)=>pnl(p.unrealizedPnl)},
        {key:'weight',label:'仓位',numeric:true,render:(p)=>number(account.equity>0?p.marketValue/account.equity*100:null)+'%'},{key:'discipline',label:'纪律提示',render:(p)=>h(Badge,{tone:'warning'},discipline(p))},
        {key:'action',label:'操作',render:(p)=>h(Button,{primary:true,disabled:state.busy||p.availableShares<100,onClick:()=>onOrder({code:p.code,name:p.name,side:'sell',shares:Math.floor(p.availableShares/100)*100})},'准备模拟卖出')}],empty:'当前没有模拟持仓'})):
      h(Card,{title:'模拟订单记录',subtitle:'待确认订单不冻结资金；过期后须重新报价',action:h('select',{className:'wb-input','aria-label':'订单状态筛选',value:filter,onChange:(e)=>setFilter(e.target.value)},h('option',{value:'all'},'全部状态'),Object.entries(statusNames).map(([id,label])=>h('option',{key:id,value:id},label))),body:false},
        h(Table,{rows:orders.filter((o)=>filter==='all'||o.status===filter),rowKey:(o)=>o.id,onRow:onReceipt,columns:[{key:'time',label:'时间',render:(o)=>mono(time(o.createdAt))},{key:'name',label:'股票',render:stockCell},{key:'side',label:'方向',render:(o)=>o.side==='buy'?'模拟买入':'模拟卖出'},{key:'shares',label:'股数',numeric:true,render:(o)=>number(o.shares,0)},{key:'price',label:'参考价格',numeric:true,render:(o)=>money(o.price)},{key:'fee',label:'费用',numeric:true,render:(o)=>money(o.fee)},
          {key:'status',label:'状态',render:(o)=>h(Badge,{tone:actionable(o)?'warning':o.status==='filled'?'primary':''},statusNames[o.status])},{key:'action',label:'操作',render:(o)=>actionable(o)?h('div',{className:'wb-row'},h(Button,{quiet:true,disabled:state.busy,onClick:()=>onOrder({orderId:o.id,code:o.code,name:o.name,side:o.side,shares:o.shares})},'重新报价 / 复核'),h(Button,{quiet:true,disabled:state.busy,onClick:()=>act(()=>data.cancel(o.id))},'取消订单')):h(Button,{quiet:true,onClick:()=>onReceipt(o)},'查看回执')}]})));
  }
  function History({ state, data, tab, setTab, onDetail, onReceipt }) {
    const [from,setFrom]=React.useState(''),[to,setTo]=React.useState(''),[page,setPage]=React.useState(0);
    const inRange=(day)=>(!from||day>=from)&&(!to||day<=to);
    const records=(state.records??[]).filter((r)=>inRange(r.tradeDate)),account=state.account,selected=state.selected;
    React.useEffect(()=>setPage(0),[from,to,tab]);
    const limit=10,pages=Math.max(1,Math.ceil(records.length/limit)),current=Math.min(page,pages-1);
    const valuations=[...(account.valuations??[])].filter((v)=>inRange(date(v.valuedAt))).sort((a,b)=>Date.parse(a.valuedAt)-Date.parse(b.valuedAt));
    const values=valuations.map((v)=>({x:Date.parse(v.valuedAt),y:v.equity,label:date(v.valuedAt).slice(5)+' '+new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(v.valuedAt)),fullLabel:time(v.valuedAt)}));
    const pnlRows=(account.pnlRecords??[]).filter((p)=>inRange(p.tradeDate));
    const seen=new Set(),valuationRows=[];
    for(const v of [...valuations].reverse())for(const p of v.positions??[]){const key=JSON.stringify([p.code,p.shares,p.cost,p.price,p.quoteTime,p.unrealizedPnl]);if(seen.has(key))continue;seen.add(key);valuationRows.push({...p,id:key,snapshotTime:v.valuedAt});}
    const historical=selected&&selected.record.id!==state.latestId;
    return h('div',{className:'wb-stack'},h('div',{className:'wb-between'},h(Tabs,{items:[{id:'recommendations',label:'推荐历史'},{id:'pnl',label:'成交盈亏'},{id:'valuations',label:'估值历史'}],value:tab,onChange:setTab,label:'复盘与历史'}),
      h('div',{className:'wb-row'},h('label',{className:'wb-small'},'开始日期 ',h('input',{type:'date',id:'wb-history-from',className:'wb-input wb-mono',value:from,onChange:(e)=>setFrom(e.target.value)})),h('label',{className:'wb-small'},'结束日期 ',h('input',{type:'date',id:'wb-history-to',className:'wb-input wb-mono',value:to,onChange:(e)=>setTo(e.target.value)})))),
      from&&to&&from>to?h(Notice,{tone:'error'},'开始日期不能晚于结束日期。'):null,
      tab==='recommendations'?h('div',{className:'wb-stack'},h(Card,{title:'推荐批次',subtitle:'同一天多次扫描分别保存，空仓结果也保留',body:false},h(Table,{columns:[{key:'tradeDate',label:'行情日期',render:(r)=>mono(r.tradeDate)},{key:'batch',label:'生成时间 / 批次',render:(r)=>h('div',null,mono(time(r.generatedAt)),h('small',{className:'wb-mono'},r.id.slice(0,8)))},{key:'picks',label:'推荐股票',render:(r)=>r.picks?.length?r.picks.map((p)=>p.name).join('、'):'本轮保持空仓'},{key:'count',label:'候选数',numeric:true},{key:'source',label:'行情来源',render:(r)=>sourceName(r.source)},{key:'action',label:'操作',render:(r)=>h(Button,{quiet:true,onClick:()=>data.select(r.id)},r.id===selected?.record.id?'正在查看':'查看详情')}],rows:records.slice(current*limit,(current+1)*limit),onRow:(r)=>data.select(r.id),selected:selected?.record.id}),
        h('div',{className:'wb-pagination'},h(Button,{disabled:current===0,onClick:()=>setPage(current-1)},'上一页'),mono(`${current+1} / ${pages}`),h(Button,{disabled:current+1>=pages,onClick:()=>setPage(current+1)},'下一页'))),
        selected?h(Card,{title:(historical?'历史':'当前')+'批次详情',subtitle:selected.screen.tradeDate+' · '+time(selected.screen.generatedAt)},h('div',{className:'wb-stack'},h(Table,{columns:[{key:'name',label:'股票',render:stockCell},{key:'price',label:'当时价格',numeric:true,render:(p)=>money(p.price)},{key:'score',label:'评分',numeric:true,render:(p)=>number(score(p),0)},{key:'action',label:'操作',render:(p)=>h(Button,{quiet:true,onClick:()=>onDetail(p)},'查看八步评分')}],rows:selected.screen.top,empty:'本轮保持空仓'}),
          h('h3',null,'当次建仓计划'),selected.plan?h('p',{className:'wb-small'},'计划投入 ',mono(money(selected.plan.deployed)),' · ',selected.plan.allocation.map((a)=>a.name+' '+a.shares+'股').join('、')):h('p',{className:'wb-small wb-muted'},'该批次未归档建仓计划'),
          h('h3',null,'关联模拟订单与成交回执'),h(Table,{columns:[{key:'name',label:'股票',render:stockCell},{key:'side',label:'方向',render:(o)=>o.side==='buy'?'模拟买入':'模拟卖出'},{key:'status',label:'状态',render:(o)=>statusNames[o.status]},{key:'shares',label:'股数',numeric:true},{key:'action',label:'操作',render:(o)=>h(Button,{quiet:true,onClick:()=>onReceipt(o)},'查看订单详情')}],rows:state.linkedOrders??[],rowKey:(o)=>o.id,empty:'该批次没有关联模拟订单'}),h(Notice,{tone:'info'},'历史图形仅使用当时归档数据，缺失时显示“未保存当时图表数据”。'))):null):null,
      tab==='pnl'?h('div',{className:'wb-stack'},h('div',{className:'wb-metrics'},[['累计收益率',pct(account.returnPct),account.returnPct],['累计已实现收益',money(account.realizedPnl),account.realizedPnl],['累计总盈亏',money(account.totalPnl),account.totalPnl],['初始资金',money(account.initialCapital)]].map(([label,value,amount])=>h(Card,{key:label,className:'wb-metric',body:false},h('span',{className:'wb-small wb-muted'},label),h('strong',{className:'wb-metric-value '+(amount>0?'wb-rise':amount<0?'wb-fall':'')},value)))),
        h(Card,{title:'已实现成交盈亏',subtitle:'FIFO 配对，包含买入成本与卖出费用；列表为最近 100 条，累计统计来自完整账本',body:false},h(Table,{rows:pnlRows,columns:[{key:'date',label:'交易日期',render:(p)=>mono(p.tradeDate)},{key:'name',label:'股票',render:stockCell},{key:'shares',label:'配对股数',numeric:true,render:(p)=>number(p.shares,0)},{key:'cost',label:'含费用成本',numeric:true,render:(p)=>money(p.cost)},{key:'proceeds',label:'卖出金额',numeric:true,render:(p)=>money(p.proceeds)},{key:'fee',label:'卖出费用',numeric:true,render:(p)=>money(p.sellFee)},{key:'pnl',label:'已实现收益',numeric:true,render:(p)=>pnl(p.pnl)}],empty:'尚无已平仓模拟交易'}))):null,
      tab==='valuations'?h('div',{className:'wb-stack'},h(Card,{title:'账户估值快照曲线',subtitle:'按真实采样时间绘制；跨日缺口保留，不插值为每日收益'},h(Chart,{points:values,gap:true,label:'模拟账户估值快照曲线'}),h('p',{className:'wb-small wb-muted'},'最近 '+valuations.length+' 个有效快照；行情静止时不会重复保存。休市与未采样时间均为缺口。')),
        h(Card,{title:'逐只持仓估值历史',subtitle:'相同报价、股数与成本合并展示',body:false},h(Table,{rows:valuationRows,columns:[{key:'sample',label:'采样时间',render:(p)=>mono(time(p.snapshotTime))},{key:'name',label:'股票',render:stockCell},{key:'shares',label:'股数',numeric:true},{key:'price',label:'估值价格',numeric:true,render:(p)=>money(p.price)},{key:'quote',label:'行情时间',render:(p)=>mono(time(p.quoteTime))},{key:'pnl',label:'浮动盈亏',numeric:true,render:(p)=>pnl(p.unrealizedPnl)}],empty:'尚无持仓估值快照'}))):null);
  }
  function StrategyPage({ ctx, t, data }) {
    const fallback=React.useMemo(()=>({getSnapshot:()=>({ids:[],byId:{}}),subscribe:()=>()=>{}}),[]);
    const catalog=useSnapshot(ctx.sessions?.list??ctx.get('sessions')?.list??fallback),active=useSnapshot(ctx.uiSession?.adapter?.current??ctx.get('uiSession')?.adapter?.current??fallback);
    const form=pickForm(configService(ctx)).form;
    const configSnapshot=useSnapshot(form??fallback);
    const state=useSnapshot(data),config=configSnapshot.value??state.strategy??{};
    const [workspaceChoice,setWorkspaceChoice]=React.useState(null),[page,setPage]=React.useState('today'),[positionTab,setPositionTab]=React.useState('holdings'),[historyTab,setHistoryTab]=React.useState('recommendations'),[stageChoice,setStageChoice]=React.useState(null),[orderDraft,setOrderDraft]=React.useState(null),[detailPick,setDetailPick]=React.useState(null),[receipt,setReceipt]=React.useState(null),[visitedSettings,setVisitedSettings]=React.useState(false);
    const byDirectory=new Map();
    for(const id of catalog.ids??[]){const row=catalog.byId[id];if(!row?.cwd||row.origin==='subagent')continue;const key=row.cwd.replace(/\/+$/,'')||'/';const prior=byDirectory.get(key);if(!prior||id===active.key||row.retainedBy?.mainView)byDirectory.set(key,{...row,id,key});}
    const workspaces=[...byDirectory.values()];
    const current=workspaceChoice===null?(workspaces.find((r)=>r.id===active.key)??workspaces[0]):workspaces.find((r)=>r.key===workspaceChoice);
    React.useEffect(()=>{void data.load({sessionId:current?.id,cwd:current?.cwd,stateDir:config.stateDir});const timer=setInterval(()=>{void data.refresh();},30000);return()=>clearInterval(timer);},[current?.id,config.stateDir,data]);
    const screen=state.selected?.screen,selectedId=state.selected?.record.id;
    const historical=Boolean(screen)&&(selectedId!==state.latestId||screen.tradeDate!==date());
    const canTrade=Boolean(screen)&&!historical&&state.status==='ready';
    const stage=stageChoice??((state.account?.positions??[]).some((p)=>p.availableShares>=100)?'execute':'prepare');
    const navigate=(id,subtab)=>{setPage(id);if(id==='positions'&&subtab)setPositionTab(subtab);if(id==='history'&&subtab)setHistoryTab(subtab);if(id==='settings')setVisitedSettings(true);};
    const generate=async()=>{try{await data.generate();}catch{/* adapter publishes error */}};
    const openOrder=(draft)=>setOrderDraft({...draft,sessionId:current?.id,recommendationId:draft.side==='buy'?selectedId:undefined});
    const switchWorkspace=async(e)=>{if(state.busy||orderDraft)return;const chosen=workspaces.find((r)=>r.key===e.target.value);setWorkspaceChoice(chosen?.key??'');setStageChoice(null);setDetailPick(null);setReceipt(null);await data.load({sessionId:chosen?.id,cwd:chosen?.cwd,stateDir:config.stateDir});};
    const items=[['today','今日工作台'],['screen','尾盘选股'],['plan','建仓计划'],['positions','持仓与订单'],['history','复盘与历史'],['settings','策略设置']].map(([id,label])=>({id,label,count:id==='positions'?(state.account?.orders??[]).filter(actionable).length:undefined}));
    const headings={today:['今日工作台','尾盘筛选，次日执行。让每次决策与持仓纪律清晰可见。'],screen:['尾盘选股','按八步法筛选与排序，核对推荐理由和数据完整性。'],plan:['建仓计划','区分策略测算与实际账户，按整手数量准备模拟订单。'],positions:['持仓与订单','跟踪持仓与订单，核对开盘表现、可卖股数和交易纪律。'],history:['复盘与历史','回看每个推荐批次、模拟成交与估值快照。'],settings:['策略设置','调整选股与仓位规则，保存后供下一次策略调用使用。']};
    const marketTime=screen?.top?.reduce((latest,p)=>p.quote_time>latest?p.quote_time:latest,'')||screen?.tradeDate;
    const warnings=[...new Set([...(state.warnings??[]),...(screen?.warnings??[])])];
    return h('div',{className:'oh-page'},h(StyleTag),h('header',{className:'wb-global'},h('div',{className:'wb-global-inner'},h('div',{className:'wb-row'},h('label',{htmlFor:'oh-workspace',className:'wb-small wb-muted'},'工作区'),h('select',{id:'oh-workspace',className:'wb-workspace','aria-label':'工作区',value:current?.key??'',title:current?.cwd,disabled:state.busy||Boolean(orderDraft),onChange:switchWorkspace},h('option',{value:''},'请选择工作区'),workspaces.map((r)=>h('option',{key:r.key,value:r.key},r.cwd))),
      h('div',{className:'wb-global-status wb-row'},h('span',{className:'wb-dot '+(historical||warnings.length?'warn':''),'aria-hidden':true}),mono(marketTime?time(marketTime):'尚无行情'),h('span',{className:'wb-small'},sourceName(screen?screen.source??'来源未归档':config.market?.provider)),screen?.marketProvider==='tencent'?h('span',{className:'wb-small'},'· 前复权'):null)),h(Badge,{tone:'account'},'模拟账户 · 逐笔确认'))),
      h('nav',{className:'wb-main-nav','aria-label':'工作台主页面'},h(Tabs,{items,value:page,onChange:navigate,label:'六大主页面'})),
      h('main',{className:'wb-main'},h('header',{className:'wb-page-head wb-between'},h('div',null,h('h1',null,headings[page][0]),h('p',{className:'wb-muted'},headings[page][1])),page==='today'?h(Button,{primary:true,disabled:state.busy||!current,onClick:generate},'生成最新推荐'):null),
        historical?h(Notice,null,h('div',{className:'wb-between'},h('div',null,h(Badge,{tone:'warning'},'历史记录'),' ',mono(screen.tradeDate),' · ',selectedId===state.latestId?'最近批次行情属于往日':'正在查看历史推荐批次'),h(Button,{quiet:true,disabled:state.busy,onClick:()=>data.latest()},'返回最新'))):null,
        state.error?h(Notice,{tone:'error'},h('div',{className:'wb-between'},h('span',null,state.error),h(Button,{quiet:true,disabled:state.busy,onClick:()=>data.refresh()},'重试读取'))):null,
        warnings.length?h('details',{className:'wb-notice'},h('summary',null,'行情与业务提示（'+warnings.length+'）'),warnings.map((w,i)=>h('p',{key:i,className:'wb-small'},w))):null,
        !current&&page!=='settings'?h(Card,null,h(Empty,{title:'未选择工作区',description:'请在顶部选择工作区，读取对应的推荐记录与独立模拟账户。'})):null,
        current&&state.status==='loading'&&!state.account?h('div',{className:'wb-loading',role:'status'},'正在读取工作区数据…'):null,
        current&&state.account&&page==='today'?h(Today,{state,config,stage,onStage:setStageChoice,navigate,generate,onOrder:openOrder,onDetail:setDetailPick,canTrade}):null,
        current&&state.account&&page==='screen'?h(Screener,{key:current.id+'-'+selectedId,state,generate,canTrade,onOrder:openOrder,onDetail:setDetailPick}):null,
        current&&state.account&&page==='plan'?h(BuildPlan,{state,config,canTrade,onOrder:openOrder}):null,
        current&&state.account&&page==='positions'?h(Positions,{key:current.id,state,config,data,tab:positionTab,setTab:setPositionTab,onOrder:openOrder,onReceipt:setReceipt}):null,
        current&&state.account&&page==='history'?h(History,{key:current.id,state,data,tab:historyTab,setTab:setHistoryTab,onDetail:setDetailPick,onReceipt:setReceipt}):null,
        visitedSettings||page==='settings'?h('div',{hidden:page!=='settings'},form?h(ConfigEditor,{form,t,compact:true,served:pickForm(configService(ctx)).served,embedded:true}):h(Notice,{tone:'error'},'配置服务不可用，暂时无法读取或保存策略参数。')):null,
        h('footer',{className:'wb-footer'},'行情按实际日期标注 · 上海时区 CST · 模拟成交按参考报价计算 · 所有买卖逐笔确认')),
      orderDraft&&orderDraft.sessionId===current?.id?h(OrderDialog,{draft:orderDraft,data,account:state.account,provider:config.market?.provider,onClose:()=>setOrderDraft(null)}):null,
      detailPick?h(StockDrawer,{pick:detailPick,recommendationId:selectedId,data,onClose:()=>setDetailPick(null)}):null,
      receipt?h(ReceiptDrawer,{order:receipt,data,onClose:()=>setReceipt(null)}):null);
  }
  return { StrategyPage, Button, Card, Table, Tabs, Modal };
}
