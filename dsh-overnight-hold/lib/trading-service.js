/** 工作台认证RPC；chat另走宿主人类确认卡片，二者共用模拟账本。 */
import { TypertRemoteService, Remote } from "@deepseek-ai/dsh-typert-protocol";
import { join, isAbsolute } from "node:path";
import { withDatabase } from "./database.js";
import { importRecommendationFiles, archiveRecommendation, archiveRecommendationPlan, recommendationSummary } from "./recommendations.js";
import { historyLoader, storeClosingData, archiveClosingQuotes } from "./close-history.js";
import { fetchBoardSnapshot, fetchStocks, fetchKline, fetchMinutes, screenLive, marketOptions, MARKET_PROVIDERS } from "./market.js";
import { fullCode, shanghaiDate } from "./strategy.js";
import { buildPlan } from "./engine.js";
import { evaluatePendingOutcomes, summarizeOutcomes } from "./audit.js";
import { ensureDir, writeJsonAtomic } from "./store.js";
export class OvernightTradingService extends TypertRemoteService {
  constructor(ctx, currentParams) {
    super(ctx,"overnightTrading");this.currentParams=currentParams;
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
    return {code:s.code,name:s.name,price:s.price,quoteTime:s.quote_time,tradeDate,source:result.source??params.market.provider};
  }
  async dashboard(request) {
    const {stateDir,params}=await this.scope(request);
    return withDatabase(stateDir,(db)=>{
      importRecommendationFiles(stateDir,db);
      db.expireOrders();
      const runs=db.listRecommendations(1000),records=runs.map(recommendationSummary);
      const selectedId=request.recommendationId??records[0]?.id;
      const screen=selectedId?db.getRecommendation(selectedId):null;
      const row=records.find((r)=>r.id===selectedId)??(screen?recommendationSummary(screen):null);
      const hasOutcomes = typeof db.listOutcomes === "function";
      const auditSummary = hasOutcomes ? { ...summarizeOutcomes(db.listOutcomes(500)), pendingCount: db.pendingOutcomeTargets(shanghaiDate(), 1000).length } : { total: 0, overall: { count: 0 }, byScoreBand: [], byStep: [], byRegime: [], recent: [], pendingCount: 0 };
      return {status:"ready",records,latestId:records[0]?.id??null,selected:screen?{record:row,screen,plan:db.getPlan(selectedId)}:null,
        account:db.summary(params.capital),linkedOrders:screen?db.db.prepare("SELECT * FROM simulation_orders WHERE run_id=? ORDER BY created_at DESC,rowid DESC").all(selectedId).map((o)=>db.orderView(o)):[],
        strategy:{capital:params.capital,topN:params.topN,maxPositionPct:params.maxPositionPct,cashBufferPct:params.cashBufferPct,params:params.params,plan:params.plan,market:params.market},
        auditSummary,warnings:[],database:"SQLite",simulation:true};
    });
  }
  async stockDetails(request) {
    const {stateDir,params}=await this.scope(request);
    const screen=withDatabase(stateDir,(db)=>db.getRecommendation(request.recommendationId));
    const pick=screen?.top.find((p)=>p.code===request.code);
    if(!pick)throw new Error("股票不在所选推荐批次中");
    const latestId=withDatabase(stateDir,(db)=>db.listRecommendations(1)[0]?.recommendationId);
    const historical=screen.tradeDate!==shanghaiDate()||screen.recommendationId!==latestId;
    if(historical)return {pick,historical:true,kline:pick.kline??[],minutes:pick.minutes??null,source:screen.source,warnings:[]};
    const options=marketOptions(params),source=options.provider==="tencent"?"腾讯财经":"KLineAPI";
    const results=await Promise.allSettled([fetchKline(request.code,options),fetchMinutes(request.code,options)]);
    const warnings=results.filter((r)=>r.status==="rejected").map((r)=>r.reason.message);
    const minutes=results[1].status==="fulfilled"?results[1].value:null;
    if(minutes&&minutes.date?.replaceAll("-","")!==screen.tradeDate.replaceAll("-",""))warnings.push("分时日期与推荐日期不一致，已隐藏分时图");
    return {pick,historical:false,kline:results[0].status==="fulfilled"?results[0].value:[],
      minutes:minutes?.date?.replaceAll("-","")===screen.tradeDate.replaceAll("-","")?minutes:null,
      source,adjustment:options.provider==="tencent"?"前复权":"接口默认复权口径（未声明前复权）",warnings};
  }
  async orderDetails(request) {
    const {stateDir}=await this.scope(request);
    // 重载 Service 时账本模块可能仍为旧缓存；使用 v0.4.1 已有的表与读接口。
    return withDatabase(stateDir,(db)=>{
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
    return withDatabase(stateDir,(db)=>{importRecommendationFiles(stateDir,db);return {...db.prepareOrder(request,params,quote),source:quote.source};});
  }
  async reviewOrder(request) {
    const {stateDir,params}=await this.scope(request);
    const order=withDatabase(stateDir,(db)=>db.getOrder(request.orderId));if(!order)throw new Error("模拟订单不存在");
    const quote=await this.quote(order.code,params);return withDatabase(stateDir,(db)=>({...db.reviewOrder(request.orderId,params,quote),source:quote.source}));
  }
  async confirmOrder(request) {
    const {stateDir,params}=await this.scope(request);
    if(request.userConfirmed!==true||typeof request.confirmationToken!=="string")throw new Error("请先在工作台明确确认模拟订单");
    return withDatabase(stateDir,(db)=>({ ...db.confirmOrder(request.orderId,request.confirmationToken,params),account:db.summary(params.capital) }));
  }
  async cancelOrder(request) {const {stateDir}=await this.scope(request);return withDatabase(stateDir,(db)=>db.cancelOrder(request.orderId));}
  async refreshPnl(request) {
    const {stateDir,params}=await this.scope(request),positions=withDatabase(stateDir,(db)=>db.positions());
    const warnings=[];let quotes=[],positionQuotes=[];
    if(positions.length){try{const result=await fetchStocks(positions.map((p)=>fullCode(p.code)),marketOptions(params));quotes=result.stocks.filter((s)=>/^\d{14}$/.test(s.quote_time)).map((s)=>({code:s.code,price:s.price,quoteTime:s.quote_time}));
      quotes=quotes.filter((q)=>q.quoteTime.slice(0,8)===shanghaiDate().replaceAll("-",""));
      positionQuotes=result.stocks.filter((s)=>quotes.some((q)=>q.code===s.code)).map((s)=>({code:s.code,quoteTime:s.quote_time,
        openPct:s.prev_close>0&&s.open>0?(s.open/s.prev_close-1)*100:null,source:result.source??params.market.provider}));
      if(result.diagnostics.partial||quotes.length<positions.length)warnings.push("部分股票行情或日期获取失败，未更新的持仓保留上次估值");
      }
      catch(error){warnings.push(error.message);}}
    return {account:withDatabase(stateDir,(db)=>quotes.length?db.markToMarket(quotes,params.capital):db.summary(params.capital)),warnings,
      positionQuotes,updatedCodes:quotes.map((q)=>q.code),failedCodes:positions.filter((p)=>!quotes.some((q)=>q.code===p.code)).map((p)=>p.code)};
  }
  async closingData(request) {
    const { stateDir, params } = await this.scope(request);
    const { provider } = marketOptions(params);
    if (request.action === "import") {
      return withDatabase(stateDir, db => storeClosingData(db, request.input, provider));
    }
    if (request.action !== "collect") throw new Error("请选择采集或导入");
    const result = await fetchBoardSnapshot(params.params.board, { provider });
    const data = withDatabase(stateDir, db => storeClosingData(db, {
      provider, stocks: result.stocks,
    }, provider, "snapshot"));
    return { ...data, partial: Boolean(result.quote_fetch?.partial) };
  }
  async generateRecommendations(request) {
    const {stateDir,params}=await this.scope(request),result=await screenLive(params, { loadHistory: historyLoader(stateDir, marketOptions(params).provider) });
    archiveClosingQuotes(stateDir, result);
    const {quoteSnapshot,...screen}=result;
    const saved=archiveRecommendation(stateDir,{...screen,paramsForPlan:{capital:params.capital,topN:params.topN,maxPositionPct:params.maxPositionPct,cashBufferPct:params.cashBufferPct,params:params.params,plan:params.plan,fees:params.fees}});
    writeJsonAtomic(join(ensureDir(join(stateDir,"screens")),saved.tradeDate+".json"),saved);
    if(quoteSnapshot)writeJsonAtomic(join(ensureDir(join(stateDir,"quotes")),saved.board+"-"+saved.tradeDate+".json"),{provider: saved.marketProvider, tradeDate: saved.tradeDate, stocks:quoteSnapshot});
    const plan={...buildPlan({picks:saved.top,params,capital:params.capital,tradeDate:saved.tradeDate,marketRegime:saved.market?.regime}),recommendationId:saved.recommendationId,screenGeneratedAt:saved.generatedAt};
    archiveRecommendationPlan(stateDir,plan,saved);
    writeJsonAtomic(join(ensureDir(join(stateDir,"plans")),plan.tradeDate+".json"),plan);
    return {recommendationId:saved.recommendationId,count:saved.top.length,simulation:false};
  }
  async evaluateOutcomes(request) {
    const {stateDir,params}=await this.scope(request);
    const opts=marketOptions(params), source=MARKET_PROVIDERS[opts.provider]??opts.provider, today=shanghaiDate();
    return evaluatePendingOutcomes({
      readTargets:(day,lim)=>withDatabase(stateDir,(db)=>{importRecommendationFiles(stateDir,db);return db.pendingOutcomeTargets(day,lim);}),
      writeOutcomes:(_rows,finalize)=>withDatabase(stateDir,(db)=>finalize(db)),
      fetchKline:(code,o)=>fetchKline(code,{...opts,...o}),
      source,today,limit:Number(request?.limit)||80,
    });
  }
}
// 在实例进入 Cordis 服务注册前完成元数据；Gateway 首次发现就能读取全部端点。
// Remote 标准初始化器只写入类原型，用无副作用的原型对象承载即可。
const remoteDeclaration = Object.create(OvernightTradingService.prototype);
for(const name of ["dashboard","prepareOrder","reviewOrder","confirmOrder","cancelOrder","refreshPnl","generateRecommendations","stockDetails","orderDetails","evaluateOutcomes","closingData"]){
  const initializers=[];
  Remote(name)(OvernightTradingService.prototype[name],{kind:"method",name,private:false,static:false,addInitializer:(fn)=>initializers.push(fn)});
  for(const initialize of initializers)initialize.call(remoteDeclaration);
}
