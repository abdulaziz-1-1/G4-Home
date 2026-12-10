<p align="center"><img src="g4dev/launcher/src/icon.svg" width="96" alt="G4 Home"></p>

# G4 Home

واجهة رئيسية مخصّصة لتلفزيونات LG بنظام webOS، تدعم العربية والإنجليزية.

[English](README.md) · [التنزيل](https://github.com/abdulaziz-1-1/G4-Home/releases) · [التثبيت](docs/INSTALL.md)

## المزايا

- المفضلة، التطبيقات الأخيرة وأجهزة HDMI المتصلة.
- التحكم بالريموت ومؤشر Magic Remote وريموت من متصفح الجوال.
- خلفيات وملفات عائلية اختيارية، وإعدادات صورة وصوت حسب التطبيق.
- تشغيل الوسائط والترجمة واستئناف المشاهدة وإرسال الملفات من الجوال.
- متجر Homebrew، وإدارة التحميل المسبق وتشخيص محلي.

يحافظ الإصدار 2.2.1 على إعداد التحميل المسبق لواجهة LG كما ضبطه المستخدم، ولا يعيد تشغيل G4 فوق تطبيق فتحه المستخدم للتو، ويشدّد حماية الواجهة البرمجية المحلية: لا تستطيع المواقع استخدامها، والإجراءات والقراءات الحساسة تتطلب رمز الوصول. التفاصيل في [سجل التغييرات](CHANGELOG.md).

## المتطلبات

- تلفزيون LG webOS مجهّز بصلاحيات Root وHomebrew Channel واتصال SSH بصلاحيات root.
- Node.js 12 أو أحدث، وWebAppMgr بإصدار Chromium 111 أو أحدث.
- مساحة لا تقل عن 100 ميجابايت في تخزين المطوّر.

اختُبر التطبيق على **LG OLED77G46LA** بإصدار النظام **43.21.96** وSDK **11.2.0**. حزمة المجتمع **تجريبية** إلى أن تُختبر إجراءات تثبيتها واستعادتها على الجهاز. الموديلات وإصدارات النظام الأخرى لم تُختبر. راجع [التوافق](docs/COMPATIBILITY.md).

## التثبيت

حمّل الحزمة الكاملة `g4home-2.2.1.tar.gz` وملف `SHA256SUMS` من [الإصدارات](https://github.com/abdulaziz-1-1/G4-Home/releases)، ثم اتبع [دليل التثبيت](docs/INSTALL.md).

ملف IPK المنفرد يحتوي الواجهة فقط؛ الحزمة الكاملة تتضمن الخدمة والمثبّت وأدوات الاستعادة. استخدم ريموت الجوال داخل شبكة محلية موثوقة.

## التطوير

الواجهة مكتوبة بـ JavaScript وCSS، والخدمة بـ Node.js. الاختبارات المحلية تتطلب Node.js 18 أو أحدث. بناء الحزمة يعتمد على مكتبات Python القياسية.

```sh
node tools/qa/preload_boot_sim.js
node --test tools/qa/launcher.test.cjs
python tools/build_release.py 2.2.1
python tools/verify_release.py dist
```

[المعمارية](docs/ARCHITECTURE.md) · [البناء](docs/BUILD.md) · [الاختبارات](docs/TESTING.md) · [المساهمة](CONTRIBUTING.md)

## التوثيق

[دليل الاستخدام](docs/USER-GUIDE.md) · [الخصوصية](docs/PRIVACY.md) · [الأمان](SECURITY.md)

## الترخيص

[PolyForm Noncommercial 1.0.0](LICENSE). إشعارات المكونات الخارجية في [THIRD-PARTY.md](THIRD-PARTY.md) و[NOTICE.md](NOTICE.md).
