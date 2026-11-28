import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { selectDailyNews, dailyNewsPrompt } from "../server/daily-news.mjs";
import { createApp } from "../server/app.mjs";
import { articles } from "../server/content.mjs";

const story = (id, extra = {}) => ({ id, title: `A new discovery ${id}`, source: "NASA", sourceUrl: `https://www.nasa.gov/${id}`, publishedAt: "2026-11-15T09:00:00Z", category: "Science", ...extra });
test("daily stories exclude reading sources and history by ID, canonical URL and normalized headline", () => {
  const a = story("a"), b = story("b"), c = story("c"), d = story("d");
  const result = selectDailyNews({ items: [a, b, c, d], reserved: [{...a, id:"reading-a", sourceUrl:a.sourceUrl+'?utm_source=test'}], history:[{newsSource:{...b,id:"old-b",sourceUrl:"https://example.com/other",title:b.title.toUpperCase()+"!"}},{articleId:c.id}] });
  assert.equal(result.id, "d");
  assert.equal(selectDailyNews({items:[a],reserved:[a]}),null);
  assert.match(dailyNewsPrompt(d).context,/headline only/);
  assert.match(dailyNewsPrompt(d).context,/discovery d/);
});

test("Spin Speak draws random topics without news, preserves idempotency, and keeps reading separate", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "daily-news-"));
  let newsCalls = 0;
  const selectedStory = story("selected");
  const service = createApp({ dbPath:join(directory,"test.sqlite"),storageDir:join(directory,"audio"),apiKey:"",disableWorker:true,newsService:{getFeed:async()=>{newsCalls++; return { articles: [selectedStory], status: "ok" };}} });
  const server = await new Promise(resolve=>{const value=service.app.listen(0,"127.0.0.1",()=>resolve(value));});
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await service.close();rmSync(directory,{recursive:true,force:true});});
  const base=`http://127.0.0.1:${server.address().port}/api`;
  const request=async(path,token,body)=>{
    const response=await fetch(base+path,{method:body?"POST":"GET",headers:{...(token?{Authorization:`Bearer ${token}`} : {}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
    return {status:response.status,data:await response.json()};
  };
  const token=(await request("/auth/guest",null,{})).data.token;
  await request("/daily-workout/enroll",token,{});
  const first=await request("/sessions",token,{mode:"spin_speak",idempotencyKey:"news-first"});
  assert.equal(first.status,201);
  assert.equal(first.data.newsSource,undefined);
  assert.ok(first.data.prompt.question);
  assert.equal(first.data.articleSnapshot,undefined);
  const again=await request("/sessions",token,{mode:"spin_speak",idempotencyKey:"news-first"});
  assert.equal(again.data.id,first.data.id);
  const second=await request("/sessions",token,{mode:"spin_speak"});
  assert.equal(second.status,201);
  assert.notEqual(second.data.prompt.id,first.data.prompt.id);
  assert.equal(second.data.newsSource,undefined);
  assert.equal(newsCalls,0);
  const selected = await request("/sessions", token, {mode:"spin_speak", newsId:selectedStory.id});
  assert.equal(selected.status,201);
  assert.equal(selected.data.newsSource.id,selectedStory.id);
  assert.match(selected.data.prompt.context,/A new discovery selected/);
  assert.ok(selected.data.dailySpeakingJourney);
  assert.equal(selected.data.assessmentFramework,"bridge-v1");
  assert.equal((await request("/sessions", token, {mode:"spin_speak", newsId:"missing"})).status,404);
  assert.equal((await request("/sessions", token, {mode:"debate", newsId:selectedStory.id})).status,400);

  const reading=await request("/sessions",token,{mode:"read_reflect",articleId:articles[0].id});
  assert.equal(reading.status,201);
  assert.equal(reading.data.articleId,articles[0].id);
  // A previously assigned daily story must remain reserved even if the curated
  // reading catalogue later gains that source.
  await service.db.prepare("UPDATE sessions SET data=? WHERE id=?").run(JSON.stringify({...first.data,newsSource:articles[0]}),first.data.id);
  assert.equal((await request("/sessions",token,{mode:"read_reflect",articleId:articles[0].id})).status,409);
  const other=(await request("/auth/guest",null,{})).data.token;
  await request("/daily-workout/enroll",other,{});
  assert.equal((await request("/sessions",other,{mode:"spin_speak"})).data.newsSource,undefined);
});
