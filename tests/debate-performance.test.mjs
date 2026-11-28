import test from 'node:test';
import assert from 'node:assert/strict';
import { debatePerformance, debateScore } from '../shared/debate-performance.mjs';
const match = (id, score, outcome='win', extra={}) => ({ id, status:'completed', createdAt:`2026-11-${String(id).padStart(2,'0')}`, evaluation:{ provider:'openai', uncertain:false, outcome, criteria:Array.from({length:6}, () => ({ user:{score} })) }, ...extra });
test('performance excludes unfinished, local and uncertain results; draws count in win-rate denominator', () => {
 const local=match(4,4); local.evaluation.provider='local';
 const uncertain=match(5,4); uncertain.evaluation.uncertain=true;
 const result=debatePerformance([match(1,4),match(2,2,'loss'),match(3,3,'draw'),local,uncertain,match(6,4,'win',{status:'ready'})]);
 assert.equal(result.total,5); assert.equal(result.scored,3); assert.equal(result.winRate,33); assert.equal(result.average,75);
 assert.deepEqual(result.trend.map(x=>x.score),[100,50,75]);
 assert.equal(debateScore(local),null);
 assert.equal(debateScore(uncertain),100);
});
test('empty statistics are not false zero scores and the trend contains only the latest ten', () => {
 assert.deepEqual(debatePerformance([]),{total:0,scored:0,winRate:null,average:null,trend:[]});
 const result=debatePerformance(Array.from({length:12},(_,i)=>match(i+1,2)).reverse());
 assert.equal(result.total,12); assert.deepEqual(result.trend.map(x=>x.id),[3,4,5,6,7,8,9,10,11,12]);
});
