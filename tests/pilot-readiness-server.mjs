import { resolve } from 'node:path';
import { createApp } from '../server/app.mjs';
import { serveWeb } from '../server/static.mjs';
if(process.env.NODE_ENV!=='test') throw new Error('Test fixture only.');
// No outbound transport can spend provider credit, even on an unexpected path.
globalThis.fetch=async()=>{throw new Error('Outbound transport disabled in pilot browser fixture.');};
const service=createApp({apiKey:'',databaseUrl:'',enforcePlanLimits:true,
  dbPath:resolve('data/pilot-readiness.sqlite'),storageDir:resolve('data/pilot-readiness-audio'),
  newsService:{getFeed:async()=>({status:'unavailable',articles:[],message:'Offline test fixture.'})}});
await service.ready;
if(!serveWeb(service.app)) throw new Error('Build web first.');
const server=service.app.listen(3002,'127.0.0.1');
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(async()=>{await service.close();process.exit(0);}));
