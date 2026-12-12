const {chromium, expect} = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const url = process.env.MOTEXA_APP_URL || 'http://localhost:58134';
const out = process.env.MOTEXA_TEST_OUTPUT || 'test-results/drive-landing';
const modes = {
  WORKSHOP: ['MOTEXA workshop — sample', 'ورشة الطريق — مثال'],
  ON_SITE: ['Mobile mechanic — sample', 'ميكانيكي متنقل — مثال'],
  ONLINE: ['Car consultant — sample', 'استشاري سيارات — مثال'],
};

async function run() {
  fs.mkdirSync(out, {recursive: true});
  const browser = await chromium.launch({channel: 'msedge'});
  try {
    for (const [ar, dark, width, reducedMotion] of [
      [false, true, 390, 'no-preference'],
      [true, false, 320, 'reduce'],
      [false, false, 320, 'reduce'],
      [true, true, 390, 'no-preference'],
    ]) {
      const page = await browser.newPage({viewport: {width, height: 845}, reducedMotion});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(({ar, dark}) => {
        localStorage.setItem('motexa_language', ar ? 'ar' : 'en');
        localStorage.setItem('motexa_owner_appearance', dark ? 'dark' : 'light');
      }, {ar, dark});
      const button = (en, arabic) => page.getByRole('button', {name: ar ? arabic : en, exact: true});
      const modeTab = mode => page.getByTestId('choose-service-' + mode.toLowerCase());
      const vehicleStep = page.getByTestId('owner-confirm-vehicle');
      const directory = page.getByTestId('owner-mechanic-journey-directory');
      const name = (ar ? 'ar' : 'en') + '-' + (dark ? 'dark' : 'light') + '-' + width;

      await page.goto(url + '/customer-care-review', {timeout: 120000});
      await expect(page.getByTestId('drive-hero')).toBeVisible({timeout: 90000});
      await expect(page.getByTestId('drive-continue')).toHaveCount(0);
      for (const [mode, provider] of Object.entries(modes)) {
        await modeTab(mode).click();
        await expect(modeTab(mode)).toHaveAttribute('aria-selected', 'true');
        await page.getByTestId('drive-continue').click();
        await expect(vehicleStep).toBeVisible();
        await expect(directory).toHaveCount(0);

        if (mode === 'WORKSHOP') {
          await expect(vehicleStep.getByTestId('owner-confirm-vehicle-scene')).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          await expect(page.getByTestId('owner-screen-transition')).toHaveCSS('opacity', '1');
          await page.screenshot({path: path.join(out, name + '-studio.png')});
          await page.getByTestId('drive-change-vehicle').click();
          await page.getByRole('radio', {name: 'Toyota Corolla · 2018', exact: true}).click();
          await expect(page.getByTestId('drive-selected-vehicle')).toHaveText('Toyota Corolla');
          await page.getByTestId('drive-car-photo').click();
          await expect(page.getByTestId('owner-service-photo')).toBeVisible();
          await expect(button('Save photo changes', 'حفظ تغييرات الصورة')).toBeDisabled();
          if (!ar && dark) {
            const png = await page.evaluate(() => {
              const canvas = document.createElement('canvas');
              canvas.width = canvas.height = 160;
              const ctx = canvas.getContext('2d');
              ctx.fillStyle = '#8c673e';
              ctx.fillRect(0, 0, 160, 160);
              return canvas.toDataURL('image/png').split(',')[1];
            });
            const pending = page.waitForEvent('filechooser');
            await button('Upload car photo', 'رفع صورة السيارة').click();
            await (await pending).setFiles({name: 'car.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64')});
            await button('Save photo changes', 'حفظ تغييرات الصورة').click();
            await expect(vehicleStep.getByTestId('owner-uploaded-car-photo')).toBeVisible();
          } else {
            await button('Back to vehicle confirmation', 'الرجوع لتأكيد السيارة').click();
          }
          await expect(page.getByTestId('drive-selected-vehicle')).toHaveText('Toyota Corolla');
          await expect(page.getByText(ar ? 'زيارة الورشة' : 'Workshop visit', {exact: true})).toBeVisible();
          await expect(page.getByTestId('owner-screen-transition')).toHaveCSS('opacity', '1');
          await page.screenshot({path: path.join(out, name + '.png')});
        }

        await button('Confirm car and find mechanics', 'تأكيد السيارة واختيار ميكانيكي').click();
        await expect(directory.getByRole('heading', {name: provider[0], exact: true}).or(
          directory.getByRole('heading', {name: provider[1], exact: true}),
        )).toBeVisible();
        await expect(directory.getByText('Toyota Corolla · 2018', {exact: true})).toBeVisible();
        if (mode === 'WORKSHOP') {
          await button('Back', 'رجوع').click();
          await expect(vehicleStep).toBeVisible();
          await expect(page.getByTestId('drive-selected-vehicle')).toHaveText('Toyota Corolla');
          await button('Confirm car and find mechanics', 'تأكيد السيارة واختيار ميكانيكي').click();
        }
        if (mode !== 'ONLINE') {
          await button('Change service type', 'تغيير نوع الخدمة').click();
        }
      }

      await button('View mechanic profile', 'عرض ملف الميكانيكي').click();
      await button('Request this mechanic', 'طلب هذا الميكانيكي').click();
      await expect(page.getByText('Toyota Corolla', {exact: true})).toBeVisible();
      await page.getByRole('textbox', {name: ar ? 'عنوان الطلب' : 'Request title', exact: true}).fill('Engine inspection');
      await page.getByRole('textbox', {name: ar ? 'شو بتحتاج سيارتك؟' : 'What does your car need?', exact: true}).fill('Engine makes a rattling sound.');
      await button('Review request', 'مراجعة الطلب').click();
      await button('Send service request', 'إرسال طلب الخدمة').click();
      await expect(page.getByText('Toyota Corolla · 2018', {exact: true})).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(errors).toEqual([]);
      console.log(name + ' passed');
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
