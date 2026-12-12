const {chromium,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');
const out=path.resolve('test-results/road-services');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({channel:'msedge'}),results=[];try{
 for(const [width,ar,reduced] of [[390,false,false],[320,true,false],[390,false,true]]){
  const p=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:2,reducedMotion:reduced?'reduce':'no-preference'}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(ar=>{localStorage.setItem('motexa_language',ar?'ar':'en');localStorage.setItem('motexa_owner_appearance',ar?'light':'dark');},ar);
  await p.goto('http://localhost:58134/customer-preview',{timeout:120000});await p.getByTestId('service-road').waitFor();await p.evaluate(()=>document.fonts.ready);
  const sizes=await Promise.all(['mechanic','parts','towing','ai'].map(k=>p.getByTestId('service-slot-'+k).boundingBox()));expect(new Set(sizes.map(v=>v.height)).size).toBe(1);expect(new Set(sizes.map(v=>v.width)).size).toBe(1);
  await p.getByTestId('service-slot-mechanic').scrollIntoViewIfNeeded();await p.waitForTimeout(1100);await p.screenshot({path:out+'/mechanics-'+width+'-'+reduced+'.png'});
  const start=await p.getByTestId('service-road-car').evaluate(e=>getComputedStyle(e).transform);
  await p.getByTestId('service-slot-ai').scrollIntoViewIfNeeded();await p.waitForTimeout(400);const end=await p.getByTestId('service-road-car').evaluate(e=>getComputedStyle(e).transform);expect(end).not.toBe(start);
  await p.screenshot({path:out+'/ai-'+width+'-'+reduced+'.png'});
  await p.getByTestId('service-slot-mechanic').scrollIntoViewIfNeeded();await p.waitForTimeout(400);expect(await p.getByTestId('service-road-car').evaluate(e=>getComputedStyle(e).transform)).toBe(start);
  for(const mode of ['ON_SITE','WORKSHOP','ONLINE']){
   await p.getByTestId('home-mode-'+mode).click();await expect(p.getByTestId('home-mode-'+mode)).toHaveAttribute('aria-selected','true');await p.getByTestId('service-arrow-mechanic').click();
   await expect(p.getByTestId('service-road')).toHaveCount(0);await expect(p.getByRole('tab',{name:ar?({ON_SITE:'متنقل',WORKSHOP:'الورشة',ONLINE:'أونلاين'}[mode]):({ON_SITE:'Mobile',WORKSHOP:'Workshop',ONLINE:'Online'}[mode]),exact:true})).toHaveAttribute('aria-selected','true');
   await expect(p.getByTestId('home-contained-tabs')).toHaveCount(0);
   await p.getByRole('button',{name:ar?'الرئيسية':'Home',exact:true}).click();
  }
  for(const key of ['parts','towing','ai']){await p.getByTestId('console-'+key).click();await expect(p.getByText(ar?'قيد التحضير · غير متاحة حاليًا':'In preparation · Not available yet',{exact:true})).toBeVisible();await p.getByRole('button',{name:ar?'العودة للرئيسية':'Back to home',exact:true}).click();}
  const nav=await p.getByTestId('home-contained-tabs').boundingBox(),home=await p.getByRole('button',{name:ar?'الرئيسية':'Home',exact:true}).boundingBox();expect(home.y).toBeGreaterThanOrEqual(nav.y);expect(home.y+home.height).toBeLessThanOrEqual(nav.y+nav.height);
  expect(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);expect(errors).toEqual([]);results.push({width,ar,reduced,equalCards:true,roadForwardReverse:true,threeModeRoutes:true,comingSoonRoutes:true,homeOnlyNavFix:true,errors});await p.close();
 }
 fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
