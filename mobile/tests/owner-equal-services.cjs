const {chromium,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');
const out=path.resolve('test-results/equal-services');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({channel:'msedge'}),results=[];try{
 for(const [width,ar,reduced] of [[390,false,false],[320,true,false],[390,false,true]]){
  const p=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:2,reducedMotion:reduced?'reduce':'no-preference'}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(ar=>{localStorage.setItem('motexa_language',ar?'ar':'en');localStorage.setItem('motexa_owner_appearance',ar?'light':'dark');},ar);
  await p.goto('http://localhost:58134/customer-preview',{timeout:120000});await p.getByTestId('console-mechanic').waitFor();await p.evaluate(()=>document.fonts.ready);
  const slots=await Promise.all(['mechanic','parts','towing','ai'].map(key=>p.getByTestId('service-slot-'+key).boundingBox()));
  expect(new Set(slots.map(v=>v.height)).size).toBe(1);expect(new Set(slots.map(v=>v.width)).size).toBe(1);
  for(const key of ['mechanic','parts','towing','ai']){
   await p.getByTestId('service-slot-'+key).scrollIntoViewIfNeeded();await p.waitForTimeout(400);
   const a=await p.getByTestId('service-index-'+key).boundingBox(),b=await p.getByTestId('service-arrow-'+key).boundingBox();expect(a.y+a.height<b.y).toBe(true);
   const line=await p.getByTestId('service-line-'+key).boundingBox();expect(line.width).toBeGreaterThan(40);
   if(!reduced&&key==='mechanic'){
    const before=await p.getByTestId('service-image-'+key).evaluate(e=>getComputedStyle(e).transform);
    await p.mouse.move(width/2,450);await p.mouse.wheel(0,90);await p.waitForTimeout(180);
    const after=await p.getByTestId('service-image-'+key).evaluate(e=>getComputedStyle(e).transform);expect(after).not.toBe(before);
    await p.mouse.wheel(0,-90);await p.waitForTimeout(180);expect(await p.getByTestId('service-image-'+key).evaluate(e=>getComputedStyle(e).transform)).toBe(before);
   }
   await p.screenshot({path:out+'/'+key+'-'+width+'-'+reduced+'.png'});
   await p.getByTestId('console-'+key).click();
   if(key==='mechanic'){
    await expect(p.getByTestId('owner-service-modes')).toBeVisible();await p.getByRole('button',{name:ar?'الرئيسية':'Home',exact:true}).click();
   }else{
    await expect(p.getByText(ar?'قيد التحضير · غير متاحة حاليًا':'In preparation · Not available yet',{exact:true})).toBeVisible();await p.getByRole('button',{name:ar?'العودة للرئيسية':'Back to home',exact:true}).click();
   }
  }
  const nav=await p.getByTestId('home-contained-tabs').boundingBox(),home=await p.getByRole('button',{name:ar?'الرئيسية':'Home',exact:true}).boundingBox();expect(home.y).toBeGreaterThanOrEqual(nav.y);expect(home.y+home.height).toBeLessThanOrEqual(nav.y+nav.height);
  expect(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);expect(errors).toEqual([]);results.push({width,ar,reduced,fourEqualCards:true,allRoutes:true,separateIndexAndArrow:true,homeContained:true,parallaxReversible:!reduced,errors});await p.close();
 }
 fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
