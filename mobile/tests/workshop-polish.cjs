
const {chromium,expect}=require('@playwright/test');
const path=require('node:path');
const fs=require('node:fs');
const out=process.env.MOTEXA_TEST_OUTPUT||path.join(require('node:os').tmpdir(),'motexa-workshop-polish');
const base=process.env.MOTEXA_APP_URL||'http://localhost:8081';
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']});
  try{
    for(const [lang,theme,width,height] of [['ar','light',390,844],['ar','dark',390,844],['en','light',390,844],['ar','dark',360,740],['en','light',430,932]]){
      const ar=lang==='ar';
      const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
      try{
        await page.addInitScript(({lang,theme})=>{
          if(window!==window.top)return;
          localStorage.setItem('motexa_language',lang);
          localStorage.setItem('motexa_owner_appearance',theme);
        },{lang,theme});
        await page.goto(base+'/customer-care-review?screen=workshop',{timeout:90000});
        const nav=page.getByTestId('owner-navigation');
        const header=page.getByTestId('workshop-floating-header');
        const book=page.getByTestId('workshop-book-action');
        const name=page.getByTestId('workshop-navigation-destination');
        const map=page.getByTestId('workshop-directory-map');
        await expect(book).toBeInViewport({ratio:1,timeout:35000});
        await expect(name).toHaveText(ar?'ورشة الطريق':'Al Tareeq Workshop');
        await expect(map.locator('iframe').contentFrame().locator('canvas.maplibregl-canvas')).toBeVisible({timeout:30000});
        const [cta,tabs,title,arrow]=await Promise.all([
          book.boundingBox(),nav.boundingBox(),header.boundingBox(),page.getByTestId('workshop-book-action-arrow').boundingBox()]);
        expect(tabs.height).toBe(80);
        expect(cta.height).toBe(52);
        expect(cta.y+cta.height).toBeLessThan(tabs.y);
        expect(title.y).toBeGreaterThanOrEqual(8);
        if(ar)expect(arrow.x).toBeLessThan(cta.x+cta.width/2);
        else expect(arrow.x).toBeGreaterThan(cta.x+cta.width/2);
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if(width===390)await page.screenshot({path:path.join(out,lang+'-'+theme+'-workshop-web.png')});
        const handle=page.getByRole('button',{name:ar?'عرض قائمة الورش':'Show workshop list',exact:true});
        await handle.click();
        const carousel=page.getByTestId(ar?'workshop-glass-carousel-rtl':'workshop-glass-carousel');
        await expect(carousel).toBeInViewport();
        await carousel.getByTestId('workshop-choice-preview-rafidia').click();
        await expect(name).toHaveText(ar?'رفيديا لصيانة السيارات':'Rafidia Auto Care');
        await book.click();
        await expect(book).toHaveCount(0);
        console.log(lang,theme,width+'x'+height,'shared tabs, full CTA, RTL, workshop carousel and booking passed on web');
      }finally{await page.close();}
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

