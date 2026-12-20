# تشغيل عرض MOTEXA Intelligence

ابدأ من جذر المستودع الأساسي `C:\Users\Zain\OneDrive\Dokumente\GitHub\MOTEXA`. يحتاج العرض إلى Node.js 24، وتبعيات `backend` و`mobile` المثبتة من ملفّي القفل، وPostgreSQL 18. جهّز Ollama ونموذج `qwen3:4b` قبل العرض.

## التشغيل على Windows

في نافذة PowerShell أولى، شغّل Ollama إن لم يكن يعمل بالفعل. استخدم حساب Windows الذي يملك حق قراءة مخزن النموذج.

```powershell
$env:OLLAMA_HOST = '127.0.0.1:11436'
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_NUM_PARALLEL = '1'
$env:OLLAMA_MAX_LOADED_MODELS = '1'
ollama serve
```

في نافذة ثانية نفّذ التالي من جذر المستودع.

```powershell
$env:OLLAMA_HOST = '127.0.0.1:11436'
ollama list
$env:MOTEXA_DEMO_OLLAMA_URL = 'http://127.0.0.1:11436'
$env:MOTEXA_DEMO_PG_BIN = 'C:/Program Files/PostgreSQL/18/bin'
node backend/scripts/graduation-demo.mjs --full
```

إذا لم يكن النموذج مثبتًا، نزّله أثناء التحضير باستخدام `ollama pull qwen3:4b` مع تعيين عنوان خادم Ollama. اضبط مسار أدوات PostgreSQL فقط إذا كانت غير موجودة في `PATH`. إن كان Ollama يعمل على `11434` فاستخدم عنوانه في `MOTEXA_DEMO_OLLAMA_URL`.

افتح [تسجيل الدخول للعرض](http://127.0.0.1:55287/graduation) بعد ظهور الرابط في الطرفية. افتح [Intelligence](http://127.0.0.1:55287/customer/?screen=intelligence) بعد دخول حساب المالك.

| الدور | البريد |
|---|---|
| مالك المركبة | `graduation-owner@example.invalid` |
| الميكانيكي | `graduation-mechanic@example.invalid` |

كلمة مرور الحسابين `Motexa-Graduation-2026!`. هذه الحسابات اصطناعية ويعمل المشغّل على عنوان loopback. لإيقافه اضغط `Ctrl+C`.

## أوضاع الاستدلال والتخزين

- `--full` يطلب ترتيب المرشحين من النموذج عندما توجد أدلة وفرضيات قابلة للمقارنة. `--hybrid` يستخدم النموذج بصورة انتقائية عند غموض القرار. `--rules` هو الوضع الافتراضي للتجربة المستقلة عن Ollama. تتولى طبقة السلامة الفرز قبل استدعاء النموذج في الأوضاع الثلاثة.
- `GET /api/ready` يعرض وضع تشغيل التطبيق. لإثبات تنفيذ استدلال حي، افحص `generation: MODEL` في رد حالة مؤهلة وابحث عن `Intelligence local inference` بحالة `completed` في الطرفية. يضبط `MOTEXA_INTELLIGENCE_METRICS=0` إخفاء مقاييس التنفيذ.
- يطبّق المشغّل الترحيلات الموجودة على عنقود العرض فقط. يحفظ البيانات في `backend/node_modules/.motexa-graduation-55287/pgdata` عبر إعادة تشغيل العرض على المنفذ نفسه. إعادة تثبيت التبعيات بحذف `node_modules` تزيل بيانات العرض معه. غيّر `MOTEXA_DEMO_WEB_PORT` لاستخدام نسخة عرض مستقلة في مجلد يحمل المنفذ الجديد.
- يعيد المشغّل تصدير Expo Web من المصدر. يمكن تعيين `MOTEXA_DEMO_PREBUILT_WEB_DIR` لإعادة استخدام تصدير معروف للمنفذ نفسه. بعد تغيير الواجهة شغّل التصدير الكامل. راجع [أوامر Expo CLI](https://docs.expo.dev/more/expo-cli/) و[تصدير الويب](https://docs.expo.dev/deploy/web/).

## Android عبر USB

هذا مسار تحقق يدوي. استخدم جهازًا عليه Expo Go متوافق مع SDK المشروع، وشغّل الخادم بالحسابات الاصطناعية أعلاه. فعّل USB debugging ووافق على اتصال الحاسوب، ثم نفّذ التالي.

```powershell
adb devices
adb reverse tcp:55287 tcp:55287
adb reverse tcp:8081 tcp:8081
Set-Location mobile
$env:EXPO_PUBLIC_API_URL = 'http://127.0.0.1:55287'
$env:EXPO_NO_DOTENV = '1'
npx expo start --go --localhost --port 8081
```

افتح المشروع باستخدام أمر Android الذي يظهر في Metro أو افتح `exp://127.0.0.1:8081` على الجهاز. نفّذ [دليل التجربة](intelligence-test-guide.md) وراجع لوحة المفاتيح، التمرير، المحافظة على المسودة، تفاصيل التقرير، الموافقة على المشاركة والعربية والإنجليزية في الوضعين الفاتح والداكن. راجع [مرجع Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/).

- [التوثيق الفني](intelligence-final.md)
- [دليل التجربة](intelligence-test-guide.md)
- [سيناريو تصوير الديمو](intelligence-demo-script.md)
