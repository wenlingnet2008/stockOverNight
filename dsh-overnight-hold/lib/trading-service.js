import {StudyScheduler} from "./study-scheduler.js";
import {review} from "./review.js";
import {exitSignal} from "./replay.js";
import {estimateSellFees} from "./engine.js";
import {cutMinutes,capture,withAccount,buildSavedPlan,evidenceFor} from "./archive.js";
import {liveBlock,exposure} from "./execution.js";
import {localTime,checkClock,quoteMillis,riskConfig} from "./risk.js";
/** 工作台认证RPC；chat另走宿主人类确认卡片，二者共用模拟账本。 */
import { TypertRemoteService, Remote } from "@deepseek-ai/dsh-typert-protocol";
import { join, isAbsolute } from "node:path";
import { withDatabase } from "./database.js";
import { fromWatchlist, importRecommendationFiles, recommendationSummary } from "./recommendations.js";
import { historyLoader, storeClosingData } from "./close-history.js";
import { fetchBoardSnapshot, fetchStocks, fetchKline, fetchMinutes, screenLive, marketOptions } from "./market.js";
import { fullCode, shanghaiDate } from "./strategy.js";
import { summarizeOutcomes } from "./audit.js";
import { IfindSetupError, ifindStatus, saveIfindKey } from "./ifind-setup.js";
import { verifyIfindKey } from "./ifind.js";
// 与 getPlan 一样只取每批最后一次归档。研究账本中没有对应计划时沿用主库。
function attachPlanCounts(db, records) {
  if (!records.length) return;
  const rows=db.db.prepare(`SELECT run_id, json_array_length(payload,'$.allocation') AS count
    FROM recommendation_plans WHERE id IN (
      SELECT MAX(id) FROM recommendation_plans WHERE run_id IN (SELECT value FROM json_each(?)) GROUP BY run_id
    )`).all(JSON.stringify(records.map(r=>r.id)));
  const counts=new Map(rows.map(r=>[r.run_id,r.count]));
  for(const r of records) r.planCount=counts.get(r.id) ?? r.planCount ?? null;
}
export class OvernightTradingService extends TypertRemoteService {
  constructor(ctx, currentParams) {
    super(ctx,"overnightTrading");this.currentParams=currentParams;
    this.scheduler=new StudyScheduler(currentParams);
    ctx.effect?.(()=>()=>this.scheduler.stop());
  }
  async scope(request) {
    if(this.ctx.invocation?.peer?.principal?.kind!=="owner")throw new Error("模拟账户仅允许本机用户通过工作台访问");
    if(!request||typeof request.sessionId!=="string"||!request.sessionId)throw new Error("需要选择工作会话");
    const live=this.ctx.sessions.get(request.sessionId);
    const stored=live?null:await this.ctx.get("sessionPersistence")?.stat(request.sessionId);
    const header=live?.header??stored?.header;
    if(!header)throw new Error("工作会话不存在");
    const directory=live?this.ctx.workingDirectory.get(live):header.cwd??this.ctx.workingDirectory.defaultDirectory;
    const params=this.currentParams();
    return {stateDir:isAbsolute(params.stateDir)?params.stateDir:join(directory,params.stateDir),params};
  }
  async quote(code, params) {
    const full=fullCode(code),result=await fetchStocks([full],marketOptions(params));
    const s=result.stocks.find((row)=>row.full_code===full);
    if(!s)throw new Error("无法取得有效模拟成交行情");
    const raw=s.quote_time.slice(0,8),tradeDate=`${raw.slice(0,4)}-${raw.slice(4,6)}-${raw.slice(6)}`;
    if(tradeDate!==shanghaiDate()||!/^\d{14}$/.test(s.quote_time))throw new Error(`行情属于 ${tradeDate} 或缺少日期，请取得当前交易日行情后再模拟下单`);
    return {...s,quoteTime:s.quote_time,tradeDate,source:result.source??params.market.provider};
  }
  async dashboard(request) {
    const {stateDir,params}=await this.scope(request);
    const common=withDatabase(stateDir,db=>{
      importRecommendationFiles(stateDir,db);
      const runs=db.listRecommendations(1000),records=runs.map(recommendationSummary);
      attachPlanCounts(db,records);
      const selectedId=request.recommendationId??records[0]?.id;
      const screen=selectedId?db.getRecommendation(selectedId):null;
      const row=records.find(r=>r.id===selectedId)??(screen?recommendationSummary(screen):null);
      const auditSummary={...summarizeOutcomes(db.listOutcomes(-1),{mode:"unique",...request.filters},db.auditBatches(runs.length<1000?runs:undefined)),pendingCount:db.pendingOutcomeTargets(shanghaiDate(),-1).length};
      const plan=screen?db.getPlan(selectedId):null;
      const now=new Date().toISOString();
      let block="";
      if(!params.risk?.research && screen){
        block=liveBlock(db,screen,plan,params,now);
        if(!block) try{
          const stamp=localTime(now).replace(/\D/g,"");
          checkClock("buy",screen.tradeDate,stamp,params,now,db.calendars());
        }catch(e){block=e.message;}
      }
      return {status:"ready",records,latestId:records[0]?.id??null,selected:screen?{record:row,screen,plan,fromWatchlist:fromWatchlist(screen,runs)}:null,
        studyTimer:this.scheduler.status(stateDir),
        auditSummary,block,ifindSetup:ifindStatus(),strategy:{capital:params.capital,topN:params.topN,maxPositionPct:params.maxPositionPct,cashBufferPct:params.cashBufferPct,
        params:params.params,plan:params.plan,market:params.market,risk:params.risk},warnings:[],database:"SQLite",simulation:true};
    });
    return withAccount(stateDir,params,db=>{
      db.expireOrders();
      const selectedId=common.selected?.record.id;
      if(db.research){
        attachPlanCounts(db,common.records);
        if(selectedId) common.selected.plan=db.getPlan(selectedId)??common.selected.plan;
      }
      return {...common,account:db.summary(params.capital),exposure:exposure(db,params,shanghaiDate(),new Date().toISOString()),
        linkedOrders:selectedId?db.db.prepare("SELECT * FROM simulation_orders WHERE run_id=? ORDER BY created_at DESC,rowid DESC").all(selectedId).map(o=>db.orderView(o)):[]};
    });
  }
  async stockDetails(request) {
    const {stateDir,params}=await this.scope(request);
    const screen=withDatabase(stateDir,(db)=>db.getRecommendation(request.recommendationId));
    const pick=screen?.top.find((p)=>p.code===request.code);
    if(!pick)throw new Error("股票不在所选推荐批次中");
    const latestId=withDatabase(stateDir,(db)=>db.listRecommendations(1)[0]?.recommendationId);
    const historical=screen.tradeDate!==shanghaiDate()||screen.recommendationId!==latestId;
    if(historical){
      const raw=evidenceFor(stateDir,screen)?.deepData?.[pick.full_code];
      return {pick,historical:true,kline:raw?.kline??pick.kline??[],minutes:raw?.minutes??pick.minutes??null,source:screen.source,warnings:[]};
    }
    const options={...marketOptions(params),klineFallbacks:[],minuteFallbacks:[]};
    const results=await Promise.allSettled([fetchKline(request.code,options),fetchMinutes(request.code,options)]);
    const warnings=results.filter((r)=>r.status==="rejected").map((r)=>r.reason.message);
    const fallbackCount=Number(options.klineFallbacks.length>0)+Number(options.minuteFallbacks.length>0);
    const source=options.provider==="klineapi"?"KLineAPI":fallbackCount===2?"同花顺":fallbackCount?"腾讯财经 + 同花顺":"腾讯财经";
    const minutes=results[1].status==="fulfilled"?results[1].value:null;
    if(minutes&&minutes.date?.replaceAll("-","")!==screen.tradeDate.replaceAll("-",""))warnings.push("分时日期与推荐日期不一致，已隐藏分时图");
    const kline=results[0].status==="fulfilled"?results[0].value:[];
    const last=kline.at(-1), close=minutes?.points.find(p=>p.time==="1500");
    if(last?.source==="ths" && close && last.date.replaceAll("-","")===minutes.date && last.close!==close.price){
      kline.pop();
      warnings.push("同花顺当日日 K 与 15:00 分时收盘价不一致，已隐藏该日 K 线");
    }
    return {pick,historical:false,kline,
      minutes:minutes?.date?.replaceAll("-","")===screen.tradeDate.replaceAll("-","")?minutes:null,
      source,adjustment:options.provider==="tencent"?"前复权":"接口默认复权口径（未声明前复权）",warnings};
  }
  async orderDetails(request) {
    const {stateDir,params}=await this.scope(request);
    // 订单详情保留原始事件，并按当前模式选择账本。
    return withAccount(stateDir,params,(db)=>{
      const order=db.getOrder(request.orderId);
      if(!order)throw new Error("模拟订单不存在");
      const events=db.db.prepare("SELECT event,created_at,payload FROM simulation_order_events WHERE order_id=? ORDER BY id").all(order.id)
        .map((r)=>({event:r.event,createdAt:r.created_at,payload:JSON.parse(r.payload)}));
      const fill=order.fillId?db.db.prepare("SELECT * FROM simulation_fills WHERE id=?").get(order.fillId):null;
      return {order,events,fill:fill?{id:fill.id,code:fill.code,name:fill.name,side:fill.side,shares:fill.shares,price:fill.price_cents/100,fee:fill.fee_cents/100,filledAt:fill.filled_at}:null};
    });
  }
  async prepareOrder(request) {
    const {stateDir,params}=await this.scope(request),quote=await this.quote(request.code,params);
    return withAccount(stateDir,params,(db)=>{importRecommendationFiles(stateDir,db);return {...db.prepareOrder(request,params,quote),source:quote.source};});
  }
  async reviewOrder(request) {
    const {stateDir,params}=await this.scope(request);
    const order=withAccount(stateDir,params,(db)=>db.getOrder(request.orderId));if(!order)throw new Error("模拟订单不存在");
    const quote=await this.quote(order.code,params);return withAccount(stateDir,params,(db)=>({...db.reviewOrder(request.orderId,params,quote),source:quote.source}));
  }
  async confirmOrder(request) {
    const {stateDir,params}=await this.scope(request);
    if(request.userConfirmed!==true||typeof request.confirmationToken!=="string")throw new Error("请先在工作台明确确认模拟订单");
    return withAccount(stateDir,params,(db)=>({ ...db.confirmOrder(request.orderId,request.confirmationToken,params),account:db.summary(params.capital) }));
  }
  async cancelOrder(request) {const {stateDir,params}=await this.scope(request);return withAccount(stateDir,params,(db)=>db.cancelOrder(request.orderId));}
  async refreshPnl(request) {
    const {stateDir,params}=await this.scope(request),positions=withAccount(stateDir,params,(db)=>db.positions());
    const warnings=[];let quotes=[],positionQuotes=[];
    if(positions.length){try{const result=await fetchStocks(positions.map((p)=>fullCode(p.code)),marketOptions(params));quotes=result.stocks.filter((s)=>/^\d{14}$/.test(s.quote_time)).map((s)=>({code:s.code,price:s.price,quoteTime:s.quote_time}));
      quotes=quotes.filter((q)=>q.quoteTime.slice(0,8)===shanghaiDate().replaceAll("-",""));
      positionQuotes=result.stocks.filter((s)=>quotes.some((q)=>q.code===s.code)).map((s)=>({code:s.code,quoteTime:s.quote_time,
        openPct:s.prev_close>0&&s.open>0?(s.open/s.prev_close-1)*100:null,source:result.source??params.market.provider}));
      await Promise.all(positionQuotes.map(async q=>{
        const stock=result.stocks.find(s=>s.code===q.code),p=positions.find(p=>p.code===q.code);
        q.entryPct=(stock.price/p.averageCost-1)*100;
        q.netPnl=+(stock.price*p.shares-p.cost-estimateSellFees(stock.price*p.shares,params.fees)).toFixed(2);
        const hm=q.quoteTime.slice(8,12);
        const age=Date.now()-quoteMillis(q.quoteTime);
        q.stale=!(age>=0 && age<=riskConfig(params.risk).quoteSeconds*1000);
        if(q.stale){warnings.push(q.code+" 报价已过期，估值仅供参考，暂停纪律提醒");return;}
        if(!(p.availableShares>0) || hm<"0925") return;
        let path=[];
        const force=params.plan.forceExitTime.replace(":","");
        if(hm>="0930" && hm<=force)try{
          const minutes=cutMinutes(await fetchMinutes(q.code,marketOptions(params)),shanghaiDate(),hm);
          path=minutes.points;
          withDatabase(stateDir,db=>db.storeMinutes(params.market.provider,q.code,shanghaiDate(),minutes));
        }catch(e){warnings.push(q.code+" 早盘路径缺失 "+e.message);}
        if(q.openPct!=null) {
          const signal=exitSignal(path,stock.open,stock.prev_close,params.plan,"rules");
          const trail=exitSignal(path,stock.open,stock.prev_close,params.plan,"trail");
          q.high=Math.max(stock.open,...path.map(p=>p.price));
          q.signal=hm>=force?"已到清仓时间":hm<"0930"?"开盘参考":
            trail.reason==="移动止盈"?trail.reason:signal.time<=hm?signal.reason:Number(force.slice(0,2))*60+Number(force.slice(2))-Number(hm.slice(0,2))*60-Number(hm.slice(2))<=5?"临近清仓":null;
        }
      }));
      if(result.diagnostics.partial||quotes.length<positions.length)warnings.push("部分股票行情或日期获取失败，未更新的持仓保留上次估值");
      }
      catch(error){warnings.push(error.message);}}
    return {account:withAccount(stateDir,params,(db)=>quotes.length?db.markToMarket(quotes,params.capital):db.summary(params.capital)),warnings,
      positionQuotes,updatedCodes:quotes.map((q)=>q.code),failedCodes:positions.filter((p)=>!quotes.some((q)=>q.code===p.code)).map((p)=>p.code)};
  }
  async closingData(request) {
    const { stateDir, params } = await this.scope(request);
    const options = marketOptions(params), { provider } = options;
    if (request.action === "import") {
      return withDatabase(stateDir, db => storeClosingData(db, request.input, provider));
    }
    if (request.action !== "collect") throw new Error("请选择采集或导入");
    const result = await fetchBoardSnapshot(params.params.board, options);
    const data = withDatabase(stateDir, db => storeClosingData(db, {
      provider, stocks: result.stocks,
    }, provider, "snapshot"));
    return { ...data, partial: Boolean(result.quote_fetch?.partial) };
  }
  async generateRecommendations(request) {
    const {stateDir,params}=await this.scope(request),result=await screenLive(params, { loadHistory: historyLoader(stateDir, marketOptions(params).provider) });
    const saved=capture(stateDir,result,params,true);
    buildSavedPlan(stateDir,saved,params);
    return {recommendationId:saved.recommendationId,count:saved.top.length,simulation:false};
  }
  async evaluateOutcomes(request) {
    const {stateDir,params}=await this.scope(request);
    if(request.action==="studyTimer"){
      if(request.confirmed!==true)throw Error("请通过工作台明确开启或关闭采集");
      return this.scheduler.set(stateDir,params,request.enabled);
    }
    const report=await review(stateDir,params,request);
    return request.action==="study" && !request.format ? {...report,timer:this.scheduler.status(stateDir)}:report;
  }
  async ifindSetup(request) {
    await this.scope(request);
    try {
      if (request.action === "check") return ifindStatus();
      if (request.action === "verify") {
        await verifyIfindKey();
        return ifindStatus();
      }
      if (request.action === "save" && request.confirmed === true)
        return await saveIfindKey(request.apiKey, verifyIfindKey);
    } catch (error) {
      return {...ifindStatus(),error:error instanceof IfindSetupError ? error.message : "iFinD 配置操作未完成，请重新检查。"};
    }
    throw new Error("请在工作台明确选择检查、验证连接或保存密钥。");
  }
}
// 在实例进入 Cordis 服务注册前完成元数据；Gateway 首次发现就能读取全部端点。
// Remote 标准初始化器只写入类原型，用无副作用的原型对象承载即可。
const remoteDeclaration = Object.create(OvernightTradingService.prototype);
for(const name of ["dashboard","prepareOrder","reviewOrder","confirmOrder","cancelOrder","refreshPnl","generateRecommendations","stockDetails","orderDetails","evaluateOutcomes","closingData","ifindSetup"]){
  const initializers=[];
  Remote(name)(OvernightTradingService.prototype[name],{kind:"method",name,private:false,static:false,addInitializer:(fn)=>initializers.push(fn)});
  for(const initialize of initializers)initialize.call(remoteDeclaration);
}
