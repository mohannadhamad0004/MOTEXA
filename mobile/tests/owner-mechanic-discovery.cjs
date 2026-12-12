const {chromium,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');
const out=path.resolve('test-results/mechanic-discovery');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({channel:'msedge'}),results=[];try{
 for(const [width,ar] of [[390,false],[320,true]]){
  const p=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:2}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(ar=>{localStorage.setItem('motexa_language',ar?'ar':'en');localStorage.setItem('motexa_owner_appearance',ar?'light':'dark');},ar);
  await p.goto('http://localhost:58134/customer-preview',{timeout:120000});await p.getByTestId('console-mechanic').click();
  await p.getByTestId('choose-service-workshop').click();await p.getByRole('button',{name:ar?'عرض ميكانيكيي هذا المسار':'Explore mechanics for this route',exact:true}).click();
  await expect(p.getByTestId('owner-mechanic-discovery')).toBeVisible();await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(450);await p.screenshot({path:out+'/directory-'+width+'.png'});
  await p.getByTestId('specialty-AUTO_ELECTRICAL').click();await expect(p.getByTestId('specialty-AUTO_ELECTRICAL')).toHaveAttribute('aria-pressed','true');
  await p.getByTestId('directory-map-toggle').click();await expect(p.getByText(ar?'تأكد من الموقع الدقيق قبل الانطلاق':'Confirm the exact location before travelling',{exact:true})).toBeVisible();
  await p.getByRole('button',{name:ar?'عرض ملف الميكانيكي':'View mechanic profile',exact:true}).click();await p.getByRole('button',{name:ar?'طلب هذا الميكانيكي':'Request this mechanic',exact:true}).click();
  await expect(p.getByRole('textbox',{name:ar?'عنوان الطلب':'Request title',exact:true})).toBeVisible();await p.screenshot({path:out+'/request-'+width+'.png'});
  expect(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);expect(errors).toEqual([]);results.push({width,ar,homeToWorkshop:true,specialtyFilter:true,noFakeMapPin:true,profileToRequest:true,errors});await p.close();
 }
 fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
