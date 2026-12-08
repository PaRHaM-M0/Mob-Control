# Mob Rush 3D — Android crowd runner

نسخهٔ سه‌بعدی بازی با Godot و GDScript ساخته می‌شود؛ خروجی هدف APK اندروید است، نه WebView یا نسخهٔ مرورگری. اجرای بازی از یک صحنهٔ سه‌بعدی عمودی، مدل‌های rigged و انیمیشن‌های KayKit، محیط جنگلی Kenney، دروازه‌های عددی، مبارزه با باس و کنترل swipe تشکیل شده است.

## اجرای پروژه

1. Godot **4.7.2** استاندارد را نصب و پروژهٔ ریشه را باز کن.
2. صبر کن تا Godot فایل‌های GLB را import کند.
3. صحنهٔ اصلی `scenes/main.tscn` را اجرا کن.
4. روی **START RUN** بزن و برای هدایت گروه صفحه را به چپ و راست بکش. دروازه‌های آبی مسیر `+1` و طلایی `+99` را می‌دهند.

## ساخت APK اندروید

نصب Godot 4.7.2 export templates، JDK 17 و Android SDK Platform 35 / Build Tools 35.0.0 الزامی است. از ریشهٔ پروژه:

```bash
godot --headless --editor --path . --quit
godot --headless --path . --install-android-build-template --export-debug "Android" build/MobRush-debug.apk
```

فایل `export_presets.cfg` یک APK debug برای arm64-v8a، armeabi-v7a و x86_64 تعریف می‌کند. Workflow مستقل `.github/workflows/godot-android.yml` پروژه را import و APK را به‌صورت artifact با نام `mob-rush-3d-android-debug` بارگذاری می‌کند. تست headless در همان workflow شروع بازی، عبور از دروازه‌ها، ورود به مبارزهٔ باس و راه‌اندازی مجدد را اجرا می‌کند.

Emulator لینوکسی CI از SwiftShader برای Vulkan استفاده می‌کند؛ اگر ارائهٔ سطح Vulkan در آن محیط شکست بخورد، workflow این محدودیت را به‌صورت هشدار ثبت می‌کند و تصویر خالی را به‌عنوان تأیید بصری نمی‌پذیرد. در این حالت build و تست‌های منطق اجرا می‌شوند، اما تأیید بصری همچنان باید روی دستگاه Android واقعی انجام شود.

## محتوا و مجوز

مدل‌های کاراکتر از KayKit Adventurers و Skeletons، و مدل‌های محیط از Kenney Nature Kit انتخاب شده‌اند. فایل‌های مجوز CC0 همراه assetها در `docs/assets/` هستند. منابع اصلی در `assets/` نگهداری می‌شوند.

دایرکتوری `android/` شامل نسخهٔ Android Java/OpenGL قدیمی‌تر است و با پروژهٔ Godot جدید یکی نیست؛ APK ارتقای سه‌بعدی از preset و workflow ریشهٔ پروژه ساخته می‌شود.
