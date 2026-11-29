import test from 'node:test';
import assert from 'node:assert/strict';
import { realtimeConfig, realtimeTranscript } from '../server/inworld-realtime.mjs';
test('Inworld owns automatic turn detection and interruption, with no scripted debate phases',()=>{
 const c=realtimeConfig({opponent:{name:'Ari'},position:'for',topic:{title:'A trial motion',context:'A brief'}});
 assert.deepEqual(c.audio.input.turn_detection,{type:'semantic_vad',eagerness:'medium',create_response:true,interrupt_response:true});
 assert.equal(c.providerData.stt.max_turn_silence,1200);
 assert.equal(c.providerData.stt.vad_threshold,0.5);
 assert.equal(c.max_output_tokens,120);
 assert.match(c.instructions,/Argue against/);assert.match(c.instructions,/No opening\/rebuttal\/closing/);assert.match(c.instructions,/separate judge/);
});
test('only completed provider transcripts are retained; duplicates and interrupted AI items are handled',()=>{
 const collect=realtimeTranscript('call');
 assert.equal(collect({type:'conversation.item.added',item:{id:'one'}}),null);
 assert.equal(collect({type:'conversation.item.input_audio_transcription.delta',item_id:'one',delta:'partial'}),null);
 let turns=collect({type:'conversation.item.input_audio_transcription.completed',item_id:'one',transcript:'A useful first point.'});assert.equal(turns.length,1);
 turns=collect({type:'conversation.item.input_audio_transcription.completed',item_id:'one',transcript:'A useful first point.'});assert.equal(turns.length,1);
 turns=collect({type:'response.output_audio_transcript.done',item_id:'two',transcript:'What about the cost?'});assert.equal(turns.length,2);
 turns=collect({type:'conversation.item.truncated',item_id:'two'});assert.equal(turns.length,1);
 assert.equal(collect({type:'response.output_audio.delta',item_id:'three',delta:'not a transcript'}),null);
});

test('live budget monitor rejects client model/output escalation while accepting the configured session', async()=>{
 const {realtimeBudgetViolation}=await import('../server/inworld-realtime.mjs');
 const c=realtimeConfig({opponent:{name:'Ari'},position:'for',topic:{title:'Trial',context:''}});
 assert.equal(realtimeBudgetViolation({type:'session.updated',session:c},c),false);
 for(const session of [{model:'expensive-model'},{max_output_tokens:'inf'},{max_output_tokens:121},{audio:{output:{model:'another-tts'}}}])
  assert.equal(realtimeBudgetViolation({type:'session.updated',session},c),true);
 assert.equal(realtimeBudgetViolation({type:'response.done',response:{usage:{output_tokens:121}}},c),true);
 assert.equal(realtimeBudgetViolation({type:'response.done',response:{usage:{output_tokens:100,llm:{model:c.model}}}},c),false);
});
