# WordTrail

<div dir="rtl">

**اتعلّم إنجليزي من فيديوهات يوتيوب اللي بتحبها.**
إضافة لمتصفح Chrome: دوس على أي كلمة في الترجمة، افهمها من جملتها، احفظها، وهتقابلها تاني في المراجعة.

</div>

*A free Chrome extension for Arabic speakers learning English on YouTube. No account and no server: bring your own AI key if you want explanations.*

<div dir="rtl">

> المشروع لسه بيتطوّر، ومش منشور على متجر Chrome. الاختبارات بتشتغل على صفحة فيديو تجريبية، فممكن تقابل حاجة على يوتيوب الحقيقي. لو قابلتك، افتح Issue.

<img src="docs/screenshots/01-watch.png" width="100%" alt="الترجمة على الفيديو والنص جنبه">

<sub>كل الصور من صفحة تجريبية ببيانات مثال، مش من يوتيوب الحقيقي ولا من حساب حد.</sub>

## المميزات

### وإنت بتتفرج

- **ترجمة على الفيديو نفسه:** كل كلمة تقدر تدوس عليها، بالترجمة العربي تحتها أو بالإنجليزي بس.
- **ماشية مع الكلام:** الكلمة بتنوّر وهي بتتقال. في الفيديو اللي ترجمته مكتوبة بإيد صاحبه، التوقيت بيتظبط على ترجمة يوتيوب التلقائية لما تكون موجودة.
- **كارت للكلمة:** معناها في الجملة دي، ومستواها، ونطقها من صوت الفيديو نفسه أو ببطء أو من القاموس، وحفظ الكلمة أو العبارة أو الجملة.
- **اختبار مستوى** في دقيقتين (من A1 لـ C2)، والكلمات اللي فوق مستواك بتتعلّم لوحدها.
- **النص جنب الفيديو:** ابحث فيه، ودوس على أي جملة تروح لها.
- **ركّز على زمن:** اختار زمن أو اتنين، وشوف أفعالهم وهي بتتقال، والفيديو يقف أحياناً يسألك المتكلم قصده إيه.
- **تدريب من نفس الفيديو:** أكمل الفراغ، وإملاء، وترديد، ومعاهم أسئلة فهم وملخص (محتاجين مفتاح AI).

<p align="center">
<img src="docs/screenshots/02-word-card.png" width="49%" alt="كارت الكلمة">
<img src="docs/screenshots/03-tense-focus.png" width="49%" alt="ركّز على زمن: فعل المضارع البسيط متعلّم وهو بيتقال">
</p>

### بعد ما تتفرج

- **مراجعة بكروت** بخوارزمية FSRS (اللي بيستخدمها Anki)، وصوت الكلمة من الفيديو اللي شفتها فيه.
- **كلماتي:** بحث، واختبار من كلماتك، وتصدير CSV أو Anki، ونسخة احتياطية.
- **الكتابة:** اكتب جملة، وخد تلميح أو تصحيح (محتاجة مفتاح AI).

<p align="center">
<img src="docs/screenshots/08-review.png" width="49%" alt="المراجعة">
<img src="docs/screenshots/09-words.png" width="49%" alt="كلماتي">
</p>

### يومك وعادتك

- **هدف كل يوم** من 5 لـ 120 دقيقة، وسلسلة الأيام، وقوة العادة.
- **يوتيوب بيتحسب لوحده**، وأي حاجة برا يوتيوب تضيفها من **أضف وقت** بإيدك أو بتايمر.
- **أفلام ومسلسلات** اتفرجت عليها تتحسب في يومك، بالبوستر.
- **سجل** فيه اتفرجت على إيه وقد إيه، يوم بيوم.

<p align="center">
<img src="docs/screenshots/04-home.png" width="49%" alt="الرئيسية">
<img src="docs/screenshots/05-add-time.png" width="49%" alt="أضف وقت">
</p>
<p align="center">
<img src="docs/screenshots/06-history.png" width="49%" alt="السجل والعادة">
<img src="docs/screenshots/10-home-dark.png" width="49%" alt="الوضع الغامق">
</p>

### كارت اليوم

ملخص يومك في صورة واحدة تحفظها أو تنسخها أو تشاركها. تختار المقاس (كامل، بوست، ستوري، مربع)، وفاتح أو غامق، وعربي أو إنجليزي، والثيم، وترتّب الأقسام أو تشيل اللي مش عاوزه.

<p align="center">
<img src="docs/screenshots/card-full.png" width="32%" alt="كارت اليوم فاتح">
<img src="docs/screenshots/card-full-dark.png" width="32%" alt="كارت اليوم غامق">
</p>

<img src="docs/screenshots/07-day-card.png" width="100%" alt="اختيارات كارت اليوم">

**«انسخ لـ Claude»** موجودة في أكتر من مكان: تنسخ الكلمة وجملتها ومستواك وتلزقهم في تطبيق Claude، من غير أي مفتاح.

## التثبيت

محتاج Chrome على الكمبيوتر. مش بتشتغل على الموبايل.

1. من صفحة [آخر إصدار](https://github.com/Mohamed-Ahmed-65/wordtrail/releases/latest) نزّل ملف `wordtrail-….zip` اللي تحت **Assets**.
2. فك الضغط في مكان ثابت ومش هتمسحه (الإضافة بتشتغل من الفولدر ده).
3. افتح `chrome://extensions` في Chrome.
4. شغّل **Developer mode** (فوق على اليمين).
5. دوس **Load unpacked** واختار فولدر **`wordtrail`** اللي جوه الملفات.
6. افتح أي فيديو يوتيوب إنجليزي عليه ترجمة (علامة CC). لو كان مفتوح من قبلها، اعمل refresh.

## أول مرة

1. دوس على أيقونة WordTrail، وبعدين **افتح WordTrail**، وخد **اختبار المستوى**.
2. في **الإعدادات** اختار لغتك ولغة الواجهة وهدفك اليومي.
3. افتح فيديو، ودوس على أي كلمة مش عارفها، واحفظها.
4. بعدها ادخل **المراجعة**: الكلمة هترجعلك في ميعادها.

## اختصارات الكيبورد على يوتيوب

شغالين حتى لو الكيبورد عربي.

| المفتاح | بيعمل إيه |
| :---: | --- |
| `A` / `D` | الجملة اللي قبلها / اللي بعدها |
| `S` | عيد الجملة |
| `R` | كرّر الجملة، أو وقّف التكرار |
| `B` | احفظ الجملة |
| `Q` | وضع المذاكرة |
| `W` | الترجمة: مخفية، أو لما تقرّب الماوس، أو دايماً |
| `E` | النص جنب الفيديو |
| `Esc` | اقفل اللي مفتوح |

## مفتاح الذكاء الاصطناعي (اختياري)

الترجمة على الفيديو والحفظ والمراجعة شغالين من غير مفتاح. المفتاح بس عشان **معنى الكلمة وشرحها** جوه الإضافة.

1. هات مفتاح API من المزوّد اللي يعجبك:
   [Anthropic (Claude)](https://console.anthropic.com/) أو
   [OpenAI](https://platform.openai.com/api-keys) أو
   [Google Gemini](https://aistudio.google.com/apikey) أو
   [OpenRouter](https://openrouter.ai/keys).
2. دوس على أيقونة WordTrail، وبعدين **افتح WordTrail**، وبعدين **الإعدادات**.
3. في **الذكاء الاصطناعي بتاعك** اختار المزوّد، والزق المفتاح، واختار الموديل (زرار **هات الموديلات** بيجيب القايمة)، ودوس **احفظ وجرّب**.

المزوّد ممكن يحاسبك على كل طلب. وتقدر تستخدم سيرفر متوافق مع OpenAI (زي موديل شغال على جهازك) من اختيار **Other**.

**مفتاحك بيتحفظ في متصفحك إنت بس. متبعتهوش لحد، ومتحطهوش في أي ملف في المشروع.**

## إزاي تضيف وقت من برا يوتيوب

يوتيوب بيتحسب لوحده. لأي حاجة تانية:

1. دوس **أضف وقت** من **الرئيسية**، أو من **السجل**، أو من أيقونة الإضافة.
2. اختار عملت إيه، وقد إيه، وإمتى، ودوس **أضف**.

أو دوس **ابدأ تايمر**: بيفضل شغال لو قفلت الصفحة، ولما توقّفه تراجع الوقت قبل ما يتضاف. الوقت ده بيتحسب في هدف اليوم والسلسلة والسجل وكارت اليوم.

## الأفلام والمسلسلات (اختياري)

المسلسلات شغالة من غير مفتاح (TVmaze). للأفلام محتاج مفتاح مجاني من
[TMDB](https://www.themoviedb.org/settings/api) أو [OMDb](https://www.omdbapi.com/apikey.aspx)،
وتحطه في **مصادر البيانات** تحت في صفحة **أفلام ومسلسلات**.

## التحديث

نزّل الـ ZIP من [آخر إصدار](https://github.com/Mohamed-Ahmed-65/wordtrail/releases/latest)، وانسخ اللي جوه فولدر `wordtrail` الجديد **فوق نفس الفولدر القديم**، وبعدين دوس ↻ على الإضافة في `chrome://extensions`، واعمل refresh ليوتيوب.
لو حطيته في فولدر تاني، Chrome هيعتبرها إضافة جديدة فاضية. وما تمسحش الإضافة: المسح بيمسح بياناتك.
للاحتياط خد **نسخة احتياطية** من صفحة **كلماتي** قبل ما تحدّث. النسخة مفيهاش مفاتيحك. ورقم نسختك تلاقيه في **الإعدادات** (قسم **بياناتك**).

## الخصوصية

مفيش حساب ولا سيرفر لينا، وكلماتك وسجلك وإعداداتك محفوظين في متصفحك. اللي بيخرج من جهازك:

- نص من الفيديو لمزوّد الـ AI اللي تختاره، **لو** حطيت مفتاح.
- الكلمة اللي بتسمع نطقها بتتدوّر في Wiktionary على تسجيل.
- صور الفيديوهات من يوتيوب، والبحث عن الأفلام وبوسترها من TMDB أو TVmaze أو OMDb.
- تمرين الترديد بيستخدم التعرف على الكلام في المتصفح، وفي Chrome ده ممكن يبعت صوتك لجوجل وقت التمرين.

## عاوز تعدّل فيه؟

اعمل Fork وعدّل براحتك. مفيش build: عدّل الملف، ودوس ↻ على الإضافة.

| المكان | فيه إيه |
| --- | --- |
| `wordtrail/src/` | اللي بيظهر على يوتيوب |
| `wordtrail/app.js` | صفحات التطبيق |
| `wordtrail/src/i18n.js` | كل النصوص بالعربي والإنجليزي |
| `wordtrail/card-draw.js` | رسم كارت اليوم |
| `tests/` | الاختبارات |
| `DESIGN.md` | شكل التصميم وقواعده |

الاختبارات محتاجة Node 22 أو أحدث، واختبار المتصفح محتاج كمان Chromium (`npx playwright install chromium`):

</div>

```
node tests/unit.mjs
node tests/providers.mjs
node tests/e2e.mjs
```

## Credits

- Word levels: CEFR-J (Tono Laboratory, TUFS), Octanove (CC BY-SA 4.0) and the NGSL lists (CC BY-SA 4.0). See [data/sources](data/sources/README.md).
- Word recordings: contributors to Wiktionary and Wikimedia Commons, under their CC licences.
- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT, licence in `wordtrail/vendor/`).
- Film and series data and posters: [TMDB](https://www.themoviedb.org/), [TVmaze](https://www.tvmaze.com/) (CC BY-SA 4.0) and [OMDb](https://www.omdbapi.com/) (CC BY-NC 4.0). This product uses the TMDB API but is not endorsed or certified by TMDB.
- Habit strength uses the smoothing formula of [Loop Habit Tracker](https://github.com/iSoron/uhabits). The code here is our own.

## Licence

The code is under the [MIT licence](LICENSE): use it, change it and share it. The word lists keep their own licences (see [data/sources](data/sources/README.md)); the generated data in `wordtrail/data/` is CC BY-SA 4.0.
