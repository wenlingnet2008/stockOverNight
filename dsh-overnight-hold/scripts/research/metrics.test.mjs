import assert from 'node:assert/strict';
import {stats,ic,rank,compareScores,comparison,interval,classify} from './metrics.mjs';
import {cases,reweight,maxima,total} from './cases.mjs';
assert.equal(total,95);
assert.deepEqual(rank([4,3,1,3,7]),[4,2.5,1,2.5,5]);
assert.equal(ic([1,2,3,4],[2,3,4,5]),1);
assert.equal(ic([1,1,1],[1,2,3]),null);
assert.equal(ic([2,1,3],[2,3,1]),-1);
assert.equal(classify(71.99),'70–<72');
assert.equal(classify(72),'72–<75');
assert.deepEqual(interval(Array(18).fill(4)),[4,4]);
const book=(net,profits)=>({net,profits,count:profits.length,fees:0,slip:0,invest:0,codes:''});
const rows=[[100000,[140000,-40000]],[-200000,[-200000]],[0,[]]].map(([net,profits],i)=>({
  d:String(i),books:{base:book(net,profits),other:i===0?{issues:['gap']}:book(0,[])},
  candidates:[{score:72,ret:.02,parts:{}},{score:70,ret:0,parts:{}}]
}));
const a=stats(rows);
assert.equal(a.net,-1000);assert.equal(a.total,-.01);
assert.equal(a.dayWin,.5);assert.equal(a.win,1/3);assert.equal(a.allWin,1/3);
assert.equal(a.act,2);assert.equal(a.payoff,140/120);
assert.ok(Math.abs(a.dd+2/101)<1e-10);
assert.equal(comparison(rows,'other').days,2);
assert.equal(comparison(rows,'other').delta,.02);
assert.equal(compareScores(rows).gap,.02);
for(const c of cases.filter(x=>x.key||x.equal)){
  const full={score:total,factor_bonus:5,steps:Object.fromEntries(Object.entries(maxima).map(([k,score])=>[k,{score}]))};
  const result=reweight([full],c)[0];
  assert.equal(result.score,total);assert.equal(result.rank_score,total+5);
}
console.log('固定本金、同日配对、空仓、回撤、秩相关、分数归一测试通过');
