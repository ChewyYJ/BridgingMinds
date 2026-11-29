import { expect,test } from '@playwright/test';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

test('registered mobile learner sees persisted allowance exhaustion and can join/leave the private Pro waitlist',async({page},info)=>{
  const errors:string[]=[]; page.on('pageerror',e=>errors.push(e.message));
  const base='http://localhost:3002'; const headers={Origin:base};
  const guest=await page.request.post('/api/auth/guest',{headers,data:{}});expect(guest.ok()).toBeTruthy();
  const registration=await page.request.post('/api/auth/register',{headers,data:{
    email:`pilot-${randomUUID()}@example.test`,password:'offline-fixture-password',displayName:'Pilot learner'}});
  expect(registration.ok()).toBeTruthy();const owner=await registration.json();
  const profile=await page.request.patch('/api/me',{headers,data:{onboardingComplete:true,consent:{recording:true}}});
  expect(profile.ok()).toBeTruthy();
  await page.goto('/');
  await expect(page.getByTestId('plan-allowance')).toContainText('2 of 2 AI practices');
  const snapshot=await (await page.request.get('/api/state')).json();
  const uid=snapshot.profile.id;expect(owner.token).toBeTruthy();
  const db=new DatabaseSync(resolve('data/pilot-readiness.sqlite'));
  try{
    db.exec('PRAGMA busy_timeout=5000');
    const day=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
    const insert=db.prepare('INSERT INTO plan_usage(user_id,service_day,feature,resource_key,units,created_at) VALUES(?,?,?,?,?,?)');
    for(const [feature,units] of [['feedback',2],['debates',1],['voiceSeconds',120]] as const)
      insert.run(uid,day,feature,randomUUID(),units,new Date().toISOString());
  }finally{db.close();}
  await page.reload();
  await expect(page.getByTestId('plan-allowance')).toContainText('0 of 2 AI practices');
  await expect(page.getByTestId('plan-allowance')).toContainText('0 of 1 debates');
  await expect(page.getByTestId('plan-allowance')).toContainText('midnight Singapore');
  await page.getByRole('button',{name:'Explore Pro',exact:true}).click();
  await expect(page.getByTestId('pro-waitlist')).toContainText('No payment is needed');
  await page.getByRole('button',{name:'Join Pro waitlist',exact:true}).click();
  await expect(page.getByRole('button',{name:'You’re on the waitlist',exact:true})).toBeDisabled();
  expect((await (await page.request.get('/api/pro/waitlist')).json()).joined).toBe(true);
  await page.screenshot({path:info.outputPath('exhausted-free-and-pro-waitlist-mobile.png'),fullPage:true});
  await page.reload();await page.getByRole('button',{name:'Explore Pro',exact:true}).click();
  await expect(page.getByRole('button',{name:'You’re on the waitlist',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Leave waitlist',exact:true}).click();
  await expect(page.getByRole('button',{name:'Join Pro waitlist',exact:true})).toBeEnabled();
  expect((await (await page.request.get('/api/pro/waitlist')).json()).joined).toBe(false);
  await page.goto('/settings');await expect(page.getByTestId('plan-allowance')).toContainText('0 of 2');
  expect(errors).toEqual([]);
});
