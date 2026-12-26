import {defineTool} from '@deepseek-ai/dsh-tools';
import Schema from '@deepseek-ai/schemastery';
import {TypertRemoteService,Remote} from '@deepseek-ai/dsh-typert-protocol';
// Harness 重启插件时可能保留上版的 ESM 依赖，行情服务与特征计算一起更新。
import {run,sessionPaths} from './lib/service.js?v=1.1.1';

export const name='gap-risk';
export const inject=['tools','systemPrompt'];
function analyze(ctx,root,request){
  const tencent=request?.provider!=='klineapi' && ctx.serial
    ? (...args)=>ctx.serial('overnight-hold/tencent-quote',...args) : undefined;
  return run(root,request,new Date(),undefined,tencent);
}
export const Config=Schema.object({
  stateDir:Schema.string().default('.overnight-hold').description('仅用于导入当前工作区的 V2 推荐代码')
});
export class GapRisk extends TypertRemoteService{
  constructor(ctx,config){super(ctx,'gapRisk');this.config=config;}
  async analyze(request){
    if(this.ctx.invocation?.peer?.principal?.kind!=='owner')throw Error('仅本机用户可访问低开识别');
    const id=request?.sessionId;
    if(request?.action==='replay'||(!id&&request?.action==='status'))return run(null,request);
    if(typeof id!=='string'||!id)throw Error('请先选择工作会话');
    const live=this.ctx.sessions.get(id);
    const header=live?.header??(await this.ctx.get('sessionPersistence')?.stat(id))?.header;
    if(!header)throw Error('会话已关闭或不存在');
    const dir=live?this.ctx.workingDirectory.get(live):header.cwd;
    return analyze(this.ctx,sessionPaths(dir,this.config),request);
  }
}
const initializers=[];
Remote('analyze')(GapRisk.prototype.analyze,{kind:'method',name:'analyze',private:false,static:false,
  addInitializer:f=>initializers.push(f)});
const declaration=Object.create(GapRisk.prototype);
for(const f of initializers)f.call(declaration);

export function apply(ctx,config={}){
  ctx.inject(['sessions','workingDirectory','typert'],child=>{new GapRisk(child,config);});
  ctx.systemPrompt.section({name:'gap-risk:method',order:6120,
    text:'用户询问 A 股次日低开风险时使用 gap_risk。默认自动联网，腾讯优先，KLineAPI 备用，可能消耗额度。用户指定行情源时设置 provider，不跨源补取。以收盘到下一交易日开盘为口径，down 含所有低开，deep 为低开至少 1%，数值为 0–1。主模型为 M1 强势，primaryModel 为 strong，每条结果的顶层 down、deep、scoreRisk、level 均来自 strong，scoreRisk 是 deep 乘 100。默认按 strong.deep 降序报告风险。group 按 V2 候选假设估计，仅作对照。strong 适用于 14:49 涨幅 2% 至 8% 的股票，超出范围时说明仅供参考。先说明信号日及来源。同类股近 5 日数据来自内置 V2 候选统计，缺失时按模型中位数填补，见 peerRate。历史回放是研究数据，不能称实时。说明缺失项与填补，不得按分数自动交易。'});
  ctx.tools.register(defineTool({
    name:'gap_risk',description:'低开风险识别。可选自动、腾讯财经或 KLineAPI。以 M1 强势模型为主，返回概率、风险分组和训练截止日，M1 分组模型仅作对照。仅观察，不下单。',
    parameters:{
      action:{type:'string',enum:['status','score','replay','candidates'],description:'status 状态，score 识别，replay 历史验证，candidates 只读当日 V2 推荐代码'},
      provider:{type:'string',enum:['auto','tencent','klineapi'],description:'仅 score 生效。默认 auto 腾讯优先、KLineAPI 备用。tencent 仅腾讯财经当日行情，klineapi 仅 KLineAPI，指定单一来源时不回退。'},
      codes:{type:'string',description:'score 必填，最多十只六位代码，逗号分隔。M1 强势主模型适用于 14:49 涨幅 2% 至 8% 的股票'},
      date:{type:'string',description:'上海信号日 YYYY-MM-DD，默认为当日。replay 默认最近验证日'},
    },
    isConcurrencySafe:()=>true,
    output:{schema:{type:'json'},render:(_,v)=>[{type:'text',text:JSON.stringify(v)}]},
    async execute(args,exec){
      const session=exec?.agent?.session;
      const dir=session&&ctx.get('workingDirectory')?.get(session);
      const result=await analyze(ctx,dir?sessionPaths(dir,config):null,args);
      return {...result,units:'概率、实际缺口和末三项日线特征均为小数，日线截至前一交易日。每条结果的顶层概率、scoreRisk 和 level 来自 M1 强势主模型，scoreRisk 为大幅低开概率乘 100。M1 分组仅作对照。',
        ...(result.rows?{features:['60日大幅低开率','250日相似日大幅低开率','同类5日大幅低开率','尾盘5分钟涨幅(%)','尾盘15分钟涨幅(%)','尾盘量占比','均价乖离(%)','近20日收盘收益波动率','近20日开盘缺口波动率','近5日动量']}:{} )};
    }
  }));
}
