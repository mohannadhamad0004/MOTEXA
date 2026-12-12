const {chromium,expect}=require('@playwright/test');const fs=require('fs'),path=require('path');
const out=path.resolve('test-results/editorial-routes');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({channel:'msedge'}),results=[];try{
 for(const [width,height,ar] of [[390,844,false],[360,740,false],[390,844,true],[360,740,true]]){
  const p=await browser.newPage({viewport:{width,height}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await p.addInitScript(ar=>{localStorage.setItem('motexa_language',ar?'ar':'en');localStorage.setItem('motexa_owner_appearance',ar?'light':'dark');},ar);
  await p.goto('http://localhost:58134/customer-care-review',{timeout:120000});await p.getByTestId('owner-service-modes').waitFor();await p.evaluate(()=>document.fonts.ready);
  await expect(p.getByTestId('drive-selected-details')).toHaveCount(0);await expect(p.getByTestId('drive-continue')).toBeDisabled();
  const boxes=await Promise.all(['workshop','on_site','online'].map(async k=>p.getByTestId('choose-service-'+k).boundingBox()));expect(Math.max(...boxes.map(b=>b.height))-Math.min(...boxes.map(b=>b.height))).toBeLessThan(2);
  await p.getByTestId('drive-mode-picker').scrollIntoViewIfNeeded();await p.screenshot({path:path.join(out,`${ar?'ar':'en'}-${width}-routes.png`)});
  for(const key of ['WORKSHOP','ON_SITE','ONLINE']){
   await p.getByTestId('choose-service-'+key.toLowerCase()).click();await expect(p.getByTestId('choose-service-'+key.toLowerCase())).toHaveAttribute('aria-selected','true');await expect(p.getByTestId('drive-continue')).toBeEnabled();await p.getByTestId('drive-selected-details').waitFor();await p.waitForTimeout(350);
   if(key==='ONLINE'){await expect(p.getByTestId('drive-consultation-summary')).toBeVisible();await expect(p.getByTestId('drive-call-pulse')).toHaveCount(0);await expect(p.locator('img[src*="owner-mode-online"],img[src*="8986142"]')).toHaveCount(0);}
   await p.getByTestId('drive-scene-'+key.toLowerCase()).scrollIntoViewIfNeeded();await p.screenshot({path:path.join(out,`${ar?'ar':'en'}-${width}-${key.toLowerCase()}.png`)});
   await p.getByTestId('drive-continue').click();await p.getByTestId('owner-mechanic-journey-directory').waitFor();const change=p.getByRole('button',{name:ar?'تغيير نوع الخدمة':'Change service type',exact:true});await expect(change).toContainText({WORKSHOP:ar?'في الورشة':'At the workshop',ON_SITE:ar?'عند سيارتك':'At your car',ONLINE:ar?'استشارة عن بُعد':'Online consultation'}[key]);await change.click();await p.getByTestId('owner-service-modes').waitFor();
  }
  expect(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);expect(errors).toEqual([]);results.push({width,height,ar,equalRoutes:true,explicitSelection:true,threeExistingFlows:true,noRejectedImages:true,noChatAnimation:true,errors});await p.close();
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
