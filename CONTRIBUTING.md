# Contributing

Thanks for helping improve Mob Rush. The Android game is native Java/OpenGL ES and is designed to run offline.

## Local checks

Install JDK 17+ and Android SDK Platform 35, then run:

```bash
cd android
./gradlew testDebugUnitTest assembleDebug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

## Change and release conventions

- Keep pure gameplay rules in `NativeGameRules.java`; add or update JVM regression tests when changing them.
- Keep the core loop independent of network services.
- Update `CHANGELOG.md` for player-facing changes.
- Update `versionName` and `versionCode` in `android/app/build.gradle` together.
- A release tag must match the Android version (for example, `v3.0.0`). GitHub Actions builds and attaches an installable debug APK.
- Do not commit private signing keys. Play Store releases need an owner-managed release-signing setup.
