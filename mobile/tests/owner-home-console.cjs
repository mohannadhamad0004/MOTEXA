const {chromium,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');
const out=path.resolve('test-results/home-service-console');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({channel:'msedge'});const results=[];try{
 for(const [width,ar] of [[390,false],[320,true]]){
  const p=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:2,reducedMotion:'no-preference'}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(ar=>{localStorage.setItem('motexa_language',ar?'ar':'en');localStorage.setItem('motexa_owner_appearance',ar?'light':'dark');},ar);
  await p.goto('http://localhost:58134/customer-preview',{timeout:120000});await p.getByTestId('owner-automotive-story').waitFor();await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(350);
  await p.screenshot({path:out+'/intro-'+width+'.png'});
  await expect(p.getByTestId('owner-service-vehicle')).toHaveCount(0);
  await p.getByTestId('owner-explore-services').click();await p.waitForTimeout(800);await expect(p.getByTestId('hotspot-mechanic')).toBeVisible();
  async function seek(f){const delta=await p.evaluate(f=>{const root=document.querySelector('[data-testid="owner-automotive-story"]');return root.getBoundingClientRect().top+root.firstElementChild.getBoundingClientRect().height*5.2*(.30+.70*f)},f);await p.mouse.move(width/2,400);for(let i=0;i<12;i++){await p.mouse.wheel(0,delta/12);await p.waitForTimeout(25);}await p.waitForTimeout(300);}
  await seek(.23);const forward=await p.getByTestId('owner-story-camera').evaluate(e=>getComputedStyle(e).transform);await seek(.82);await seek(.23);expect(await p.getByTestId('owner-story-camera').evaluate(e=>getComputedStyle(e).transform)).toBe(forward);
  await seek(.025);await p.screenshot({path:out+'/exterior-'+width+'.png'});
  for(const [fraction,key] of [[.23,'mechanic'],[.41,'parts'],[.61,'towing'],[.96,'ai']]){
   await seek(fraction);await p.getByTestId('hotspot-'+key).click();
   if(key==='mechanic'){await expect(p.getByRole('button',{name:ar?'أروح للورشة':'Visit a workshop',exact:true})).toBeVisible();await p.getByRole('button',{name:ar?'الرئيسية':'Home',exact:true}).click();}
   else{await expect(p.getByText(ar?'قيد التحضير · غير متاحة حاليًا':'In preparation · Not available yet',{exact:true})).toBeVisible();await p.getByRole('button',{name:ar?'العودة للرئيسية':'Back to home',exact:true}).click();}
   await p.getByTestId('owner-automotive-story').waitFor();await p.waitForTimeout(150);
  }
  for(const key of ['mechanic','parts','towing','ai']){
   await p.getByTestId('console-'+key).click();await expect(p.getByTestId('console-'+key)).toHaveAttribute('aria-selected','true');await expect(p.getByTestId('owner-quick-help')).toHaveCount(1);
   const brief=p.getByTestId('owner-service-summary');await expect(brief.getByTestId('owner-service-continue')).toBeVisible();
   if(key==='mechanic')for(const text of ar?['في الورشة','لموقعك','عن بُعد']:['Workshop','At your car','Online advice'])await expect(brief.getByText(text,{exact:true})).toBeVisible();
   else await expect(brief.getByText(ar?'قريبًا · الطلب غير متاح حاليًا':'COMING SOON · Requests unavailable',{exact:true})).toBeVisible();
   if(key==='mechanic'||key==='parts'){await p.getByTestId('owner-quick-help').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/console-'+key+'-'+width+'.png'});}
   await p.getByTestId('owner-service-continue').click();
   if(key==='mechanic'){await expect(p.getByRole('button',{name:ar?'أروح للورشة':'Visit a workshop',exact:true})).toBeVisible();await p.getByRole('button',{name:ar?'الرئيسية':'Home',exact:true}).click();}
   else{await expect(p.getByText(ar?'قيد التحضير · غير متاحة حاليًا':'In preparation · Not available yet',{exact:true})).toBeVisible();await p.getByRole('button',{name:ar?'العودة للرئيسية':'Back to home',exact:true}).click();}
  }
  expect(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);expect(errors).toEqual([]);results.push({width,ar,scrollReverses:true,discoverButton:true,allFourSceneActions:true,allFourSummaryActions:true,serviceSelectionStaysOnHome:true,noAudiContextRow:true,errors});await p.close();
 }
 fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
