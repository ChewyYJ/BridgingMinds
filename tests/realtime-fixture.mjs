import { EventEmitter } from 'node:events';
export const liveAnswers = [
 ['user','I support shared facilities when residents can reach and maintain them. A hypothetical common room could serve both older residents and students at different times.'],
 ['ai','Shared space has an opportunity cost. What would show that this option meets residents’ needs?'],
 ['user','The opportunity cost of land matters. I would start by sharing an existing room and publish a maintenance plan before proposing a new building. Residents could also respond by phone or writing if they cannot attend a meeting.'],
 ['ai','A trial may miss less vocal residents. How would you include people who cannot attend?'],
 ['user','The priority should depend on resident needs, accessible routes and an affordable upkeep plan. A small trial would let residents compare this use with the strongest alternative before a permanent decision.'],
 ['ai','Clear costs and an accessible consultation would make that trial easier to assess.'],
];
export function realtimeFixture(durationSeconds=3) {
 let socket,emitted=false;
 class Socket extends EventEmitter {
   constructor(){super();socket=this;setTimeout(()=>this.emit('open'),1);}
   close(){this.emit('close');}
 }
 return {key:'synthetic-inworld-key',durationSeconds,Socket,fetchImpl:async(url)=>{
   if(url.endsWith('ice-servers'))return Response.json({ice_servers:[]});
   if(url.endsWith('/calls'))return Response.json({id:'11111111-2222-3333-4444-555555555555',sdp:'v=0\r\n'});
   if(url.endsWith('/hangup')){
     if(!emitted){emitted=true;liveAnswers.forEach(([speaker,transcript],i)=>{socket?.emit('message',Buffer.from(JSON.stringify({type:speaker==='user'?'conversation.item.input_audio_transcription.completed':'response.output_audio_transcript.done',item_id:`item-${i}`,transcript})));});}
     return new Response(null,{status:200});
   }
   throw new Error('Unexpected synthetic voice endpoint');
 }};
}
