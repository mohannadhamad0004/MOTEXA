const {chromium,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');
const out=path.resolve('test-results/service-atelier');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({channel:'msedge'}),results=[];try{
 for(const [width,ar] of [[390,false],[320,true]]){
  const p=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:2}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(ar=>{localStorage.setItem('motexa_language',ar?'ar':'en');localStorage.setItem('motexa_owner_appearance',ar?'light':'dark');},ar);
  await p.goto('http://localhost:58134/customer-preview',{timeout:120000});await p.getByTestId('console-mechanic').waitFor();await p.evaluate(()=>document.fonts.ready);
  await p.getByTestId('owner-quick-help').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/services-'+width+'.png'});
  for(const key of ['parts','towing','ai','mechanic']){
   await p.getByTestId('console-'+key).click();
   if(key!=='mechanic'){
    await expect(p.getByText(ar?'قيد التحضير · غير متاحة حاليًا':'In preparation · Not available yet',{exact:true})).toBeVisible();
    await p.getByRole('button',{name:ar?'العودة للرئيسية':'Back to home',exact:true}).click();
   }else{
    await expect(p.getByTestId('owner-service-modes')).toBeVisible();
    for(const mode of ['workshop','on_site','online']){
     await p.getByTestId('choose-service-'+mode).click();await expect(p.getByTestId('choose-service-'+mode)).toHaveAttribute('aria-pressed','true');
     await expect(p.getByRole('button',{name:ar?'عرض ميكانيكيي هذا المسار':'Explore mechanics for this route',exact:true})).toBeVisible();
    }
    await p.getByTestId('choose-service-workshop').click();await p.getByRole('heading',{name:ar?'كيف نعتني بسيارتك؟':'Your next move.',exact:true}).click();await p.screenshot({path:out+'/mechanic-'+width+'.png'});
    await p.getByRole('button',{name:ar?'عرض ميكانيكيي هذا المسار':'Explore mechanics for this route',exact:true}).click();await expect(p.getByTestId('owner-service-modes')).toHaveCount(0);
   }
  }
  expect(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);expect(errors).toEqual([]);results.push({width,ar,directServiceActions:true,threeModes:true,mechanicContinue:true,errors});await p.close();
 }
 fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
