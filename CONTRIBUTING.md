# Contributing

Thanks for helping improve Mob Rush. This repository favors small, reviewable changes and a playable offline build.

## Local checks

```bash
npm ci
npm test
npm run build
npm run version:sync
npx cap sync android
```

For a device-installable local APK, use JDK 17+, Android SDK Platform 35, and run `cd android && ./gradlew assembleDebug`.

## Change and release conventions

- Keep gameplay constants and pure rules in `src/rules.js`; add or update a Vitest regression test when changing them.
- Keep source assets original and the core loop independent of network services.
- Update `CHANGELOG.md` for player-facing changes.
- Use Semantic Versioning in `package.json`; `npm run version:sync` writes matching Android `versionCode` and `versionName` values.
- A tag must exactly match the package version (for example, `v1.0.0`). The GitHub workflow builds and attaches an installable debug-signed APK.
- Do not commit private signing keys. Play Store releases need an owner-managed release-signing setup.
