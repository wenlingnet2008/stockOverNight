/** 纯序列化函数，由工作台与对话工具共用。只接受研究报告，不重新读取归档。 */
const fields = [
  "type","date","nextDay","group","arm","code","name","status","included","reason",
  "plannedShares","shares","buyTime","signalTime","sellTime","signalReason","delayed","estimatedAvg",
  "entryCents","closeCents","openCents","exitCents","amountCents","tailCents","overnightCents","morningCents",
  "grossCents","feesCents","slippageCents","netCents","tailPct","overnightPct","morningPct","returnPct","contributionBps",
  "deltaBps","rankA","rankB","score","rankScoreA","rankScoreB","award","gene","checkedDays",
  "markTime","markCents","marketValueCents","floatingCents","stressLossCents","capitalCents","regime",
  "mature","coverage","sample","runId","generatedAt","engine","setupKey","topN","studyOnly",
  "view","experiment","provider","board","decision","from","to","split","asOf","schemaVersion","pluginVersion","unit","demo"
];

function csvCell(value){
  if(value==null)return "";
  if(typeof value==="number")return Number.isFinite(value)?String(value):"";
  // 防止来源中的证券名或原因被表格软件解释为公式。数值型负盈亏保持数值。
  let text=String(value);
  if(/^[\s\u0000-\u001f]*[=+@\-＝＋－＠]/u.test(text))text="'"+text;
  return /[",\n\r]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;
}

function csv({meta,daily,coverage}){
  const lines=[fields.join(",")],byDate=new Map(daily.map(d=>[d.date,d]));
  const append=row=>lines.push(fields.map(k=>csvCell(row[k])).join(","));
  for(const c of coverage){
    const d=byDate.get(c.date);
    const common={...meta,...c,included:!!d?.complete,engine:d?.engine,regime:d?.regime,capitalCents:d?.capitalCents,
      sample:meta.split?(c.date<meta.split?"in":"out"):null};
    if(!d?.complete)append({...common,type:"issue",status:c.state,reason:c.reason});
    if(!d)continue;
    const ranks=new Map(d.ranking.map(t=>[t.code,t]));
    for(const arm of meta.keys){
      const book=d.books[arm];
      // 每日差额只在 A 汇总行出现一次。排除日的组合收益留空，单笔保留可核实信息。
      append({...common,arm,type:"daily",status:c.state,reason:c.reason||
        (!book.outcomes.length?[...new Set(book.skipped.map(t=>t.reason))].join("，")||"无合格候选":""),
        ...(d.complete?book.amounts:{}),deltaBps:arm==="a"?d.delta?.bps:null});
      for(const t of book.outcomes){
        append({...common,...ranks.get(t.code),...t,arm,type:"trade"});
      }
    }
  }
  return lines.join("\r\n")+"\r\n";
}

export function formatStudy(report,format){
  if(!["json","csv"].includes(format))throw Error("导出格式可选 json 或 csv");
  const {meta,summary,groups,coverage,daily,trades,issues}=report;
  if(!["segments","limit_up_ab","exits"].includes(meta?.view)||!meta.schemaVersion)
    throw Error("请升级插件并重新运行三段收益、涨停加分或卖点对照");
  // 仅允许研究字段进入文件，丢弃宿主附加的定时任务、工作区等状态。
  const payload={meta,summary,groups,coverage,daily,trades,issues};
  const filename=(meta.demo?"demo-":"")+"overnight-study-"+meta.from+"-"+meta.to+"-"+meta.view+"."+format;
  const mime=(format==="csv"?"text/csv":"application/json")+";charset=utf-8";
  return {filename,mime,format,meta,content:format==="csv"?csv(payload):JSON.stringify(payload,null,2)+"\n"};
}
