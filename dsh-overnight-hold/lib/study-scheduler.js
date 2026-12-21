/** 仅由本机工作台显式开启。研究扫描不触发推荐、订单、计划或账户初始化。 */
import {localTime} from "./risk.js";
import {capture} from "./archive.js";
import {preloadStudyHistory} from "./market-tencent.js";
import {screenLive} from "./market.js";
import {historyLoader} from "./close-history.js";
import {collectStudy} from "./study-collect.js";
import {tradingDayAt} from "./study-store.js";
import {settingsKey} from "./execution.js";

// 宿主存活期间在上海交易时段工作。休眠恢复后仅补当天可取得的行情，不补造决策。
export class StudyScheduler {
  constructor(currentParams,{scan=screenLive,preload=preloadStudyHistory,collect=collectStudy,clock=()=>new Date(),interval=3000}={}){
    Object.assign(this,{currentParams,scan,preload,collect,clock,interval});
    this.jobs=new Map();
  }
  status(dir){
    const job=this.jobs.get(dir);
    return job?{enabled:true,running:job.running,message:job.message,last:job.last,board:job.config.params.board,
      provider:job.config.market.provider,paused:job.paused}:{enabled:false};
  }
  set(dir,config,enabled){
    if(typeof enabled!=="boolean")throw Error("请选择开启或关闭研究采集");
    if(!enabled){
      this.jobs.delete(dir);
      if(!this.jobs.size){clearInterval(this.timer);this.timer=null;}
    }else if(!this.jobs.has(dir)){
      const p=config.params;
      if(p.scoring_version!=="v2"||!p.limit_up_enabled||p.limit_up_required||p.limit_up_days!==20||p.limit_up_bonus!==5)
        throw Error("定时研究需使用 V2、20 日涨停加 5 分且非必选");
      if(!(config.plan.entryWindow.split("-")[0]<="14:49"&&config.plan.entryWindow.split("-")[1]>"14:51"))
        throw Error("定时研究需要买入窗口覆盖 14:49 至 14:51");
      const job={config:structuredClone(config),running:false,message:"等待下一采集时点",paused:false};
      this.jobs.set(dir,job);
      if(!this.timer){
        this.timer=setInterval(()=>{for(const [path,j] of this.jobs)void this.tick(path,j);},this.interval);
        this.timer.unref?.();
      }
      void this.tick(dir,job);
    }
    return this.status(dir);
  }
  stop(){
    clearInterval(this.timer);
    this.timer=null;
    this.jobs.clear();
  }
  async tick(dir,job=this.jobs.get(dir)){
    if(!job||job.running||this.jobs.get(dir)!==job)return;
    const at=this.clock(),local=localTime(at),date=local.slice(0,10),time=local.slice(11);
    const slot=time>="14:49:33"&&time<"14:50:00"?"scan":
      time>="14:47:00"&&time<"14:48:00"&&job.config.market.provider==="tencent"?"preload":
      time>="15:05:00"?"close":time>="10:05:00"&&time<"14:46:00"?"morning":null;
    if(!slot || job.done===date+slot || (job.checkAfter && at.getTime()<job.checkAfter))return;
    job.running=true;
    try{
      const c=job.config,current=this.currentParams();
      job.paused=current.stateDir!==c.stateDir || settingsKey(current)!==settingsKey(c);
      if(job.paused){job.message="设置已更改，关闭后重新开启采集";return;}
      const trading=tradingDayAt(dir,date);
      if(trading!==true){
        job.message=trading===false?"休市，等待下一交易日":"缺少交易日历，暂停采集";
        if(trading===false)job.done=date+slot;
        else job.checkAfter=at.getTime()+30000;
        return;
      }
      job.done=date+slot;
      job.last=local;
      if(slot==="preload"){
        job.message="正在预取历史日 K";
        job.history=await this.preload(c,date,{stopped:()=>this.jobs.get(dir)!==job || localTime(this.clock()).slice(11)>="14:49:15"});
        job.message="已预取历史日 K，等待 14:49:33 研究扫描";
      }else if(slot==="scan"){
        job.message="正在采集研究批次";
        const studyHistory=job.history?.day===date?job.history:undefined;
        delete job.history;
        const result=await this.scan(c,{loadHistory:historyLoader(dir,c.market.provider),studyHistory});
        if(this.jobs.get(dir)!==job)return;
        if(result.tradeDate!==date||result.marketProvider!==c.market.provider||result.board!==c.params.board)
          throw Error("行情日期、来源或板块不符");
        const run=capture(dir,result,c,true,{studyOnly:true});
        job.message=Date.parse(run.generatedAt)<=Date.parse(date+"T14:50:00+08:00")?
          "已保存研究扫描，截止后可检查有效性":"扫描超过 14:50，已留档并排除";
      }else{
        job.message="正在补采分时";
        const result=await this.collect(dir,c,{},at.toISOString());
        job.message="补采 "+result.requested+" 只，待补 "+result.summary.pending+" 只"+
          (result.warnings.length?"，请查看缺口":"");
      }
    }catch(e){job.message="采集未完成，请检查行情源或手动重试。"+e.message;}
    finally{job.running=false;}
  }
}
