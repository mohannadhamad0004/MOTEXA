const {chromium,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');const out=path.resolve('test-results/care-concept');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({channel:'msedge'}),results=[];try{
 for(const [width,ar] of [[390,false],[320,true]]){
  const p=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:2}),errors=[],api=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().includes('/api/'))api.push(r.url());});
  await p.addInitScript(ar=>{localStorage.setItem('motexa_language',ar?'ar':'en');localStorage.setItem('motexa_owner_appearance',ar?'light':'dark');},ar);
  await p.goto('http://localhost:58134/customer-care-review',{timeout:120000});await p.getByTestId('care-concept').waitFor();await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);await p.screenshot({path:out+'/screen-'+width+'.png'});
  for(const mode of ['WORKSHOP','ON_SITE','ONLINE']){await p.getByTestId('care-mode-'+mode).click();await expect(p.getByTestId('care-mode-'+mode)).toHaveAttribute('aria-selected','true');}
  await p.getByTestId('care-reason-warning').click();await expect(p.getByTestId('care-reason-warning')).toHaveAttribute('aria-pressed','true');await p.getByTestId('care-review-selection').click();await p.getByTestId('care-review-sheet').waitFor();await p.screenshot({path:out+'/selection-'+width+'.png'});await p.getByRole('button',{name:ar?'العودة لهذا التصميم':'Return to this design',exact:true}).click();
  expect(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);expect(errors).toEqual([]);expect(api).toEqual([]);results.push({width,ar,threeModes:true,reasonSelection:true,reviewSheet:true,noApiRequests:true,errors});await p.close();
 }
 fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
