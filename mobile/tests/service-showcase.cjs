const {chromium,expect}=require('@playwright/test');
const fs=require('node:fs');
const path=require('node:path');
const base=process.env.MOTEXA_APP_URL||'http://localhost:58138';
const out=process.env.MOTEXA_TEST_OUTPUT||'test-results/service-showcase';

async function verify(){
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:'msedge'});
  try{
    for(const [ar,width,reducedMotion] of [[false,390,'no-preference'],[true,320,'reduce']]){
      const page=await browser.newPage({viewport:{width,height:820},reducedMotion});
      await page.route('https://tiles.openfreemap.org/**',route=>route.abort());
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.addInitScript(value=>{if(window.top!==window)return;
        localStorage.setItem('motexa_language',value?'ar':'en');
        localStorage.setItem('motexa_owner_appearance','light');
      },ar);
      await page.goto(base+'/customer-care-review',{timeout:120000});
      const hero=page.getByTestId('drive-hero');
      const scroll=page.getByTestId('owner-workspace-scroll');
      await expect(hero).toHaveAttribute('data-scene','WORKSHOP',{timeout:90000});
      await expect(hero.locator('img')).toHaveCount(1);
      const workshopMotion=page.getByTestId('service-workshop-motion');
      if(reducedMotion==='reduce'){
        await expect(page.getByTestId('owner-service-modes')).toHaveAttribute('data-motion','quiet');
        await expect(workshopMotion).toHaveCSS('animation-name','none');
      }else{
        await expect(workshopMotion).toHaveCSS('animation-play-state','running');
      }
      for(const mode of ['WORKSHOP','ON_SITE','ONLINE']){
        const tab=page.getByTestId('choose-service-'+mode.toLowerCase());
        await tab.click();
        await expect(tab).toHaveAttribute('aria-selected','true');
        await expect(hero).toHaveAttribute('data-scene',mode);
        const photo=hero.locator('[data-active=true] picture img');
        await expect.poll(()=>photo.evaluate(img=>img.complete&&img.naturalWidth>0&&img.currentSrc.includes('/hero/'))).toBe(true);
        if(mode==='ONLINE'){
          const chat=hero.getByTestId('drive-live-scene');
          await expect(chat).toBeVisible();
          await expect.poll(async()=>{
            const [scene,heading]=await Promise.all([chat.boundingBox(),hero.getByRole('heading').boundingBox()]);
            return scene.y+scene.height<heading.y;
          }).toBe(true);
        }
        await expect(page.getByTestId('drive-hero').locator('[data-active=true]')).toHaveCount(1);
        const panel=page.getByTestId('drive-mode-description');
        const cta=page.getByTestId('drive-continue');
        await expect(cta).toHaveAccessibleName(ar?'متابعة لتأكيد السيارة':'Continue to vehicle confirmation');
        await expect(hero.getByTestId('service-hero-caption')).toHaveText({
          WORKSHOP:ar?'الطريق بعد قبول الطلب':'Directions after acceptance',
          ON_SITE:ar?'ترتيب الزيارة بعد القبول':'Visit arranged after acceptance',
          ONLINE:ar?'تابع الرد من طلباتي':'Follow the reply in My requests',
        }[mode]);
        if(mode==='ON_SITE'){
          await expect(hero.getByTestId('visit-route-trace')).toHaveCSS('animation-duration',reducedMotion==='reduce'?'0s':'2.4s');
          await expect(hero).not.toContainText('12 min');
        }
        await expect(panel).toBeVisible();
        await expect(panel.getByRole('listitem')).toHaveCount(3);
        await expect(panel.getByRole('listitem').first().getByText(ar?'تأكيد السيارة':'Confirm car',{exact:true})).toBeVisible();
        await expect(panel.getByRole('heading')).toHaveText({
          WORKSHOP:ar?'العناية داخل الورشة':'Care at the workshop',
          ON_SITE:ar?'سيارتك بتضل بمكانها':'Your car stays where it is',
          ONLINE:ar?'ابدأ باللي لاحظته':'Start with what you noticed',
        }[mode]);
        await scroll.evaluate(element=>{element.scrollTop=element.scrollHeight;});
        await expect.poll(async()=>{
          const [content,button]=await Promise.all([panel.boundingBox(),cta.boundingBox()]);
          return content.y+content.height <= button.y;
        }).toBe(true);
        if(mode==='ONLINE'){
          await expect(panel).toHaveCSS('opacity','1');
          await panel.screenshot({path:path.join(out,(ar?'ar':'en')+'-consultation-details.png')});
        }
        await scroll.evaluate(element=>{element.scrollTop=0;});
        await expect(page.getByTestId('owner-screen-transition')).toHaveCSS('opacity','1');
        await expect(hero.locator('[data-active=true]')).toHaveCSS('opacity','1');
        await expect(panel).toHaveCSS('opacity','1');
        await page.screenshot({path:path.join(out,(ar?'ar':'en')+'-'+mode.toLowerCase()+'.png')});
      }
      if(reducedMotion==='no-preference'){
        await page.setViewportSize({width,height:390});
        await scroll.evaluate(element=>{element.scrollTop=element.scrollHeight;});
        await expect(page.getByTestId('owner-service-modes')).toHaveAttribute('data-motion','quiet');
        await page.setViewportSize({width,height:820});
      }
      await scroll.evaluate(element=>{element.scrollTop=0;});
      await hero.getByRole('button',{name:ar?'زيارة الورشة':'Workshop visit',exact:true}).click();
      const box=await hero.boundingBox();
      const start=ar?box.x+45:box.x+box.width-45;
      await page.mouse.move(start,box.y+90);
      await page.mouse.down();
      await page.mouse.move(start+(ar?100:-100),box.y+90,{steps:6});
      await page.mouse.up();
      await expect(hero).toHaveAttribute('data-scene','ON_SITE');
      await page.getByTestId('choose-service-on_site').press('Home');
      await expect(page.getByTestId('choose-service-workshop')).toHaveAttribute('aria-selected','true');
      await page.getByTestId('drive-continue').click();
      await expect(page.getByTestId('owner-confirm-vehicle')).toBeVisible();
      await expect(page.getByTestId('owner-booking-road')).toHaveCount(1);
      await expect(page.getByTestId('owner-booking-road')).toHaveAttribute('aria-label',ar?'خطوة الطلب 2 من 5':'Request step 2 of 5');
      await expect(page.getByTestId('motexa-logo').getByTestId('brand-monogram')).toHaveCount(0);
      const watermark=page.getByTestId('customer-road-backdrop').getByTestId('brand-monogram');
      await expect(watermark).toBeVisible();
      await expect(watermark).toHaveCSS('position','absolute');
      await expect(page.getByTestId('booking-road-car')).toHaveCSS('left',/px/);
      await page.getByRole('button',{name:ar?'رجوع':'Back',exact:true}).click();
      await expect(page.getByTestId('owner-booking-road')).toHaveAttribute('aria-label',ar?'خطوة الطلب 1 من 5':'Request step 1 of 5');
      await page.getByTestId('drive-continue').click();
      const confirm=page.getByTestId('owner-confirm-vehicle');
      await expect(confirm.getByRole('heading',{name:ar?'أكّد سيارتك':'Confirm your car'})).toBeVisible();
      await expect(confirm.getByTestId('drive-selected-vehicle')).toHaveText('RS7 Sportback');
      await expect(confirm.getByTestId('owner-uploaded-car-photo')).toHaveCount(0);
      await confirm.getByRole('button',{name:'Porsche 911 Carrera · 2024',exact:true}).click();
      await expect(confirm.getByTestId('drive-selected-vehicle')).toHaveText('911 Carrera');
      const carName='Porsche 911 Carrera';
      await expect(confirm.getByTestId('owner-confirm-vehicle-scene')).toHaveCount(0);
      await expect(confirm.getByTestId('owner-vehicle-reference')).toHaveCount(0);
      await expect(page.getByTestId('journey-summary')).toContainText(ar?'زيارة الورشة':'Workshop visit');
      const pinnedHeight=await page.getByTestId('journey-pinned-action').evaluate(el=>Math.ceil(el.getBoundingClientRect().height));
      await expect.poll(()=>scroll.evaluate(el=>Number.parseFloat(getComputedStyle(el.firstElementChild).paddingBottom))).toBe(pinnedHeight+24);
      await expect(page.getByTestId('owner-screen-transition')).toHaveCSS('opacity','1');
      await page.screenshot({path:path.join(out,(ar?'ar':'en')+'-vehicle-confirmation.png')});
      await page.getByRole('button',{name:ar?'تأكيد السيارة واختيار ميكانيكي':'Confirm car and find mechanics',exact:true}).click();
      const directory=page.getByTestId('workshop-visit-directory');
      await expect(directory.getByTestId('workshop-directory-map')).toBeVisible();
      await expect(page.getByTestId('journey-summary')).toContainText(carName);
      const workshop=directory.getByTestId('journey-specialist-preview-workshop');
      await expect(workshop.getByText(ar?'معتمدة':'Verified',{exact:true})).toBeVisible();
      const workshopName=await directory.getByTestId('workshop-navigation-destination').innerText();
      await expect(directory.getByTestId('workshop-book-action')).toBeInViewport();
      await page.screenshot({path:path.join(out,(ar?'ar':'en')+'-workshop-directory.png')});
      await directory.getByTestId('workshop-book-action').click();
      await expect(page.getByRole('heading',{name:workshopName,exact:true})).toBeVisible();
      await expect(page.getByTestId('owner-screen-transition')).toHaveCSS('opacity','1');
      await page.screenshot({path:path.join(out,(ar?'ar':'en')+'-mechanic-profile.png')});
      await page.getByRole('button',{name:ar?'احجزي زيارة':'Book a visit',exact:true}).click();
      await expect(page.getByRole('textbox',{name:ar?'عنوان الطلب':'Request title',exact:true})).toBeVisible();
      await expect(page.getByText(carName,{exact:false}).first()).toBeVisible();
      await expect(page.getByTestId('owner-screen-transition')).toHaveCSS('opacity','1');
      await page.screenshot({path:path.join(out,(ar?'ar':'en')+'-booking-details.png')});
      await page.getByRole('textbox',{name:ar?'عنوان الطلب':'Request title',exact:true}).fill('Workshop inspection');
      await page.getByRole('textbox',{name:ar?'شو بتحتاج سيارتك؟':'What does your car need?',exact:true}).fill('A vibration appears when braking.');
      await page.getByRole('button',{name:ar?'مراجعة الطلب':'Review request',exact:true}).click();
      await expect(page.getByRole('heading',{name:ar?'راجع طلب زيارة الورشة':'Review your workshop request'})).toBeVisible();
      await expect(page.getByText(workshopName,{exact:true})).toBeVisible();
      const summary=page.getByTestId('journey-summary');
      await expect(summary).toContainText('Workshop inspection');
      await expect(summary).toContainText(carName);
      await expect(page.getByText(carName,{exact:true})).toBeVisible();
      await expect(page.getByTestId('owner-screen-transition')).toHaveCSS('opacity','1');
      await page.screenshot({path:path.join(out,(ar?'ar':'en')+'-booking-review.png')});
      await page.getByRole('button',{name:ar?'إرسال طلب الخدمة':'Send service request',exact:true}).click();
      await expect(page.getByText('Workshop inspection',{exact:true})).toBeVisible();
      await expect(page.getByTestId('journey-summary')).toContainText('Workshop inspection');
      expect(errors).toEqual([]);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.close();
      console.log((ar?'Arabic 320px reduced motion':'English 390px motion')+' passed');
    }

    const desktop=await browser.newPage({viewport:{width:800,height:900},reducedMotion:'reduce'});
    await desktop.goto(base+'/customer-care-review',{timeout:120000});
    const desktopScroll=desktop.getByTestId('owner-workspace-scroll');
    await desktop.getByTestId('choose-service-workshop').click();
    await expect.poll(()=>desktopScroll.evaluate(el=>Math.round(el.firstElementChild.getBoundingClientRect().width))).toBe(520);
    const desktopAction=desktop.getByTestId('journey-pinned-action');
    const [action,button]=await Promise.all([desktopAction.boundingBox(),desktop.getByTestId('drive-continue').boundingBox()]);
    expect(Math.abs(action.width-button.width)).toBeLessThan(1);
    await desktop.screenshot({path:path.join(out,'wide-workshop.png')});
    await desktop.close();
    console.log('Wide layout and full-width sticky action passed');

    const drive=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const businessCalls=[];
    await drive.addInitScript(()=>{if(window.top!==window)return;
      localStorage.setItem('motexa_language','ar');
      localStorage.setItem('motexa_owner_appearance','light');
      const geolocation=navigator.geolocation;
      geolocation.getCurrentPosition=()=>{window.dispatchEvent(new Event('motexa-gps-called'));};
      geolocation.watchPosition=()=>{window.dispatchEvent(new Event('motexa-gps-called'));return 1;};
      window.addEventListener('motexa-gps-called',()=>{document.documentElement.dataset.gpsCalled='yes';});
    });
    drive.on('request',request=>{if(request.url().includes('/api/'))businessCalls.push(request.url());});
    await drive.goto(base+'/customer-preview',{timeout:120000});
    const home=drive.getByTestId('owner-immersive-home');
    await expect(home).toBeVisible({timeout:90000});
    await expect(home.getByTestId('owner-home-workshop-drive')).toHaveCount(0);
    await expect(home.getByTestId('owner-story-stage')).toBeVisible();
    await expect(drive.getByTestId('owner-screen-transition')).toHaveCSS('opacity','1');
    await drive.screenshot({path:path.join(out,'ar-home.png')});
    await drive.getByTestId('owner-navigation').getByText('طلباتي',{exact:true}).click();
    await drive.getByTestId('request-open-workshop-drive').click();
    const sample=drive.getByTestId('workshop-drive-preview');
    const trace=sample.getByTestId('workshop-recorded-trace');
    await expect(trace).toBeVisible();
    await sample.getByRole('button',{name:'شغّل الرحلة',exact:true}).click();
    await expect(sample.getByText('في الطريق',{exact:true})).toHaveAttribute('aria-current','step');
    await drive.screenshot({path:path.join(out,'ar-workshop-drive.png')});
    await expect(sample.getByRole('button',{name:'إعادة عرض الرحلة',exact:true})).toBeVisible({timeout:15000});
    await expect(sample.getByText('تم الوصول',{exact:true})).toHaveAttribute('aria-current','step');
    await expect(drive.locator('html')).not.toHaveAttribute('data-gps-called','yes');
    await drive.getByRole('button',{name:'رجوع',exact:true}).click();
    await expect(drive.getByTestId('request-open-workshop-drive')).toBeVisible();
    expect(businessCalls).toEqual([]);
    await drive.close();
    console.log('Restored home, accepted request, recorded route, and arrival preview passed');

    const demo=await browser.newPage({viewport:{width:390,height:820},reducedMotion:'reduce'});
    const live=[];
    demo.on('request',request=>{if(request.url().includes('/api/'))live.push(request.url());});
    await demo.goto(base+'/customer-care-review',{timeout:120000});
    await expect(demo.getByTestId('owner-service-modes')).toBeVisible({timeout:90000});
    const logo=demo.getByTestId('motexa-showcase-logo');
    const box=await logo.boundingBox();
    await demo.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await demo.mouse.down();
    await expect(demo.getByTestId('owner-showcase-controls')).toBeVisible();
    await demo.mouse.up();
    await expect(demo.getByTestId('owner-showcase-stage')).toContainText('Track request',{timeout:50000});
    await expect(demo.getByRole('button',{name:'Replay presentation',exact:true})).toBeVisible();
    expect(live).toEqual([]);
    await demo.getByTestId('owner-showcase-exit').click();
    await expect(demo.getByTestId('owner-showcase-controls')).toHaveCount(0);
    console.log('Logo hold and full local demo passed');
  }finally{await browser.close();}
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
