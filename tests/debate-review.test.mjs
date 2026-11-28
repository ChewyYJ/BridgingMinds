import test from 'node:test';
import assert from 'node:assert/strict';
import { createDebateProvider, validateDebateJudge } from '../server/debate-judge.mjs';
import { DEBATE_CRITERIA, decideDebateOutcome } from '../shared/debate.mjs';
const config = { apiKey:'test-key', textModel:'gpt-4.1-mini', issues:[] };
const session = { format:'conversation', position:'for', topic:{title:'Schools should offer gardens.'}, proficiency:'developing', opponent:{difficulty:'intermediate'}, turns:[
 {id:'u1',speaker:'user',stage:'opening',text:'A garden would provide practical learning.'},
 {id:'a1',speaker:'ai',stage:'rebuttal',text:'Maintenance would take time away from other classes.'},
 {id:'u2',speaker:'user',stage:'rebuttal',text:'An optional garden club could maintain a small trial.'},
 {id:'a2',speaker:'ai',stage:'rebuttal',text:'An optional club might leave maintenance gaps during holidays.'},
] };
function judgement(uncertain=false) {
 return {criteria:DEBATE_CRITERIA.map(({key})=>({key,...Object.fromEntries(['user','ai'].map(side=>{
  const t=session.turns.find(t=>t.speaker===side&&(key!=='rebuttal'||t.stage==='rebuttal'));
  return [side,{score:3,confidence:'medium',evidence:[{turnId:t.id,quote:t.text}],strength:'A relevant point.',improvement:'Explain a concrete example.'}];
 }))})), uncertain, uncertaintyReasons:uncertain?['The available response does not establish whether the learner addressed the maintenance objection.']:[], strengths:['You offered a small trial.'],improvements:['Explain holiday care.']};
}
const challenge={criterion:'reasoning',side:'user',reason:'The club proposal does not explain holiday maintenance.',evidence:[{turnId:'u2',quote:session.turns[2].text}]};
function provider(outputs){const calls=[];return {calls,provider:createDebateProvider(config,{request:async(_url,request)=>{calls.push(JSON.parse(request.body));const raw=outputs.shift();if(raw instanceof Error)throw raw;return {choices:[{finish_reason:'stop',message:{content:JSON.stringify(raw)}}]};}})};}

test('supported judgement gets a distinct devil’s advocate pass and deterministic draw',async()=>{
 const f=provider([judgement(),{summary:'Both sides were judged consistently.',challenges:[]}]);
 const result=await f.provider.judge(session);
 assert.equal(f.calls.length,2);assert.match(f.calls[1].messages[0].content,/DEVIL'S ADVOCATE/);
 assert.equal(result.review.passes,2);assert.equal(result.uncertain,false);assert.equal(result.outcome,'draw');
});
test('final judge resolves a grounded challenge and validated scores alone determine outcome',async()=>{
 const revised=judgement();revised.criteria.find(c=>c.key==='reasoning').user.score=2;
 const f=provider([judgement(),{summary:'One reasoning score needs review.',challenges:[challenge]}, {...revised,resolutions:[{challenge:0,decision:'accepted',reason:'The trial does not yet explain holiday maintenance.'}]}]);
 const result=await f.provider.judge(session);
 assert.equal(f.calls.length,3);assert.equal(result.review.passes,3);assert.equal(result.review.resolutions[0].decision,'accepted');
 assert.equal(result.criteria.find(c=>c.key==='reasoning').user.score,2);assert.equal(result.outcome,'draw');
 assert.deepEqual(result.review.challenges[0].evidence[0],{turnId:'u2',quote:session.turns[2].text,start:0,end:session.turns[2].text.length});
});
test('an unsupported overall uncertainty flag receives final review even with no critic challenges',async()=>{
 const f=provider([judgement(true),{summary:'The exchange supports a comparison.',challenges:[]},{...judgement(),resolutions:[]}]);
 const result=await f.provider.judge(session);assert.equal(result.uncertain,false);assert.equal(result.review.passes,3);
});
test('review cannot fabricate evidence or return a final assessment without resolving every challenge',async()=>{
 for(const outputs of [
  [judgement(),{summary:'Review.',challenges:[{...challenge,evidence:[{turnId:'u2',quote:'Invented words'}]}]}],
  [judgement(),{summary:'Review.',challenges:[challenge]},{...judgement(),resolutions:[]}],
 ]) await assert.rejects(provider(outputs).provider.judge(session),{code:'debate_invalid_provider_response'});
});
test('reviewer outages do not silently publish an unchecked verdict',async()=>{
 await assert.rejects(provider([judgement(),new Error('Reviewer unavailable')]).provider.judge(session),/Reviewer unavailable/);
});
test('genuine unresolved uncertainty is explained rather than forced into a win or loss',async()=>{
 const f=provider([judgement(true),{summary:'The ambiguity remains.',challenges:[]},{...judgement(true),resolutions:[]}]);
 const result=await f.provider.judge(session);assert.equal(result.uncertain,true);assert.equal(result.totals.user,null);
 assert.match(result.explanation,/maintenance objection/);assert.equal(result.review.status,'uncertain');
});
test('missing skill is scoreable but missing confidence and unexplained uncertainty are not hidden',()=>{
 const raw=judgement();raw.criteria.forEach(c=>c.user.score=0);
 assert.equal(validateDebateJudge(raw,session).outcome,'loss');
 raw.uncertain=true;assert.throws(()=>validateDebateJudge(raw,session),/explain its uncertainty/);
 raw.uncertain=false;raw.criteria[0].user.confidence='low';
 assert.match(validateDebateJudge(raw,session).explanation,/Your Relevance score/);
 assert.match(decideDebateOutcome(raw.criteria,true,['The connection was interrupted.']).explanation,/connection was interrupted/);
});


test('BRIDGE Expression preserves grounded comments without changing competitive totals', () => {
 const raw = judgement();
 const original = validateDebateJudge(raw, session);
 raw.expression = { ...raw.criteria[0].user, score: 4, strength: 'The main point uses clear wording.', improvement: 'Explain the meaning of practical learning.' };
 const result = validateDebateJudge(raw, session);
 assert.equal(result.expression.score, 4);
 assert.equal(result.expression.strength, raw.expression.strength);
 assert.equal(result.expression.evidence[0].start, 0);
 assert.deepEqual(result.totals, original.totals);
 raw.expression.evidence = [{turnId:'a1', quote: session.turns[1].text}];
 assert.throws(() => validateDebateJudge(raw, session), /unsupported evidence/);
 raw.expression.evidence = [];
 assert.throws(() => validateDebateJudge(raw, session), /could not be verified/);
});


test('live evidence repairs a miscopied ID only when its exact same-speaker quote is unique', () => {
 const raw = judgement();
 raw.criteria[0].user.evidence[0].turnId = 'incorrect-live-id';
 const fixed = validateDebateJudge(raw, {...session, format:'conversation'});
 assert.equal(fixed.criteria[0].user.evidence[0].turnId, 'u1');
 assert.equal(fixed.criteria[0].user.evidence[0].quote, session.turns[0].text);
 raw.criteria[0].user.evidence[0].quote = 'An invented paraphrase';
 assert.throws(() => validateDebateJudge(raw, session), /unsupported evidence/);
 raw.criteria[0].user.evidence[0] = {turnId:'wrong',quote:session.turns[1].text};
 assert.throws(() => validateDebateJudge(raw, session), /unsupported evidence/);
 raw.criteria[0].user.evidence[0] = {turnId:'wrong',quote:session.turns[0].text};
 const duplicate = {...session, turns:[...session.turns, {...session.turns[0],id:'u3'}]};
 assert.throws(() => validateDebateJudge(raw, duplicate), /unsupported evidence/);
});
