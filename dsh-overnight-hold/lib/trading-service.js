/** 工作台认证RPC；chat另走宿主人类确认卡片，二者共用模拟账本。 */
import { TypertRemoteService, Remote } from "@deepseek-ai/dsh-typert-protocol";
import { join, isAbsolute } from "node:path";
import { withDatabase } from "./database.js";
import { importRecommendationFiles, archiveRecommendation, archiveRecommendationPlan, recommendationSummary } from "./recommendations.js";
import { fetchStocks, screenLive, marketOptions } from "./market.js";
import { fullCode, shanghaiDate } from "./strategy.js";
import { buildPlan } from "./engine.js";
import { ensureDir, writeJsonAtomic } from "./store.js";
import { executeBacktest, getBacktest, listBacktests } from "./backtest-service.js";
export class OvernightTradingService extends TypertRemoteService {
  constructor(ctx, currentParams) {
    super(ctx,"overnightTrading");this.currentParams=currentParams;
    // JavaScript 包使用标准 Remote 装饰器的初始化协议，无需编译生成新的客户端命名空间。
    for(const name of ["dashboard","prepareOrder","reviewOrder","confirmOrder","cancelOrder","refreshPnl","generateRecommendations","backtestRun","backtestList","backtestGet"]){
      const initializers=[];
      Remote(name)(this[name],{kind:"method",name,private:false,static:false,addInitializer:(fn)=>initializers.push(fn)});
      for(const initialize of initializers)initialize.call(this);
    }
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
    return {workspace:directory,stateDir:isAbsolute(params.stateDir)?params.stateDir:join(directory,params.stateDir),params};
  }
  async quote(code, params) {
    const full=fullCode(code),result=await fetchStocks([full],marketOptions(params));
    const s=result.stocks.find((row)=>row.full_code===full);
    if(!s)throw new Error("无法取得有效模拟成交行情");
    const raw=s.quote_time.slice(0,8),tradeDate=`${raw.slice(0,4)}-${raw.slice(4,6)}-${raw.slice(6)}`;
    if(tradeDate!==shanghaiDate()||!/^\d{14}$/.test(s.quote_time))throw new Error(`行情属于 ${tradeDate} 或缺少日期，请取得当前交易日行情后再模拟下单`);
    return {code:s.code,name:s.name,price:s.price,quoteTime:s.quote_time,tradeDate};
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
      return {status:"ready",records,latestId:records[0]?.id??null,selected:screen?{record:row,screen,plan:db.getPlan(selectedId)}:null,
        account:db.summary(params.capital),warnings:[],database:"SQLite",simulation:true};
    });
  }
  async prepareOrder(request) {
    const {stateDir,params}=await this.scope(request),quote=await this.quote(request.code,params);
    return withDatabase(stateDir,(db)=>{importRecommendationFiles(stateDir,db);return db.prepareOrder(request,params,quote);});
  }
  async reviewOrder(request) {
    const {stateDir,params}=await this.scope(request);
    const order=withDatabase(stateDir,(db)=>db.getOrder(request.orderId));if(!order)throw new Error("模拟订单不存在");
    const quote=await this.quote(order.code,params);return withDatabase(stateDir,(db)=>db.reviewOrder(request.orderId,params,quote));
  }
  async confirmOrder(request) {
    const {stateDir,params}=await this.scope(request);
    if(request.userConfirmed!==true||typeof request.confirmationToken!=="string")throw new Error("请先在工作台明确确认模拟订单");
    return withDatabase(stateDir,(db)=>({ ...db.confirmOrder(request.orderId,request.confirmationToken,params),account:db.summary(params.capital) }));
  }
  async cancelOrder(request) {const {stateDir}=await this.scope(request);return withDatabase(stateDir,(db)=>db.cancelOrder(request.orderId));}
  async refreshPnl(request) {
    const {stateDir,params}=await this.scope(request),positions=withDatabase(stateDir,(db)=>db.positions());
    const warnings=[];let quotes=[];
    if(positions.length){try{const result=await fetchStocks(positions.map((p)=>fullCode(p.code)),marketOptions(params));quotes=result.stocks.filter((s)=>/^\d{14}$/.test(s.quote_time)).map((s)=>({code:s.code,price:s.price,quoteTime:s.quote_time}));
      if(result.diagnostics.partial||quotes.length<positions.length)warnings.push("部分股票行情或日期获取失败，未更新的持仓保留上次估值");}
      catch(error){warnings.push(error.message);}}
    return {account:withDatabase(stateDir,(db)=>quotes.length?db.markToMarket(quotes,params.capital):db.summary(params.capital)),warnings};
  }
  async generateRecommendations(request) {
    const {stateDir,params}=await this.scope(request),result=await screenLive(params);
    const {quoteSnapshot,...screen}=result;
    const saved=archiveRecommendation(stateDir,{...screen,paramsForPlan:{capital:params.capital,topN:params.topN,maxPositionPct:params.maxPositionPct,cashBufferPct:params.cashBufferPct,plan:params.plan,fees:params.fees}});
    writeJsonAtomic(join(ensureDir(join(stateDir,"screens")),saved.tradeDate+".json"),saved);
    if(quoteSnapshot)writeJsonAtomic(join(ensureDir(join(stateDir,"quotes")),saved.board+"-"+saved.tradeDate+".json"),{stocks:quoteSnapshot});
    const plan={...buildPlan({picks:saved.top,params,capital:params.capital,tradeDate:saved.tradeDate}),recommendationId:saved.recommendationId,screenGeneratedAt:saved.generatedAt};
    archiveRecommendationPlan(stateDir,plan,saved);
    writeJsonAtomic(join(ensureDir(join(stateDir,"plans")),plan.tradeDate+".json"),plan);
    return {recommendationId:saved.recommendationId,count:saved.top.length,simulation:false};
  }
  async backtestRun(request) { const scope=await this.scope(request);return executeBacktest({...scope,request}); }
  async backtestList(request) { const {stateDir}=await this.scope(request);return listBacktests(stateDir,request.limit); }
  async backtestGet(request) { const {stateDir}=await this.scope(request);return getBacktest(stateDir,request); }
}
