import { readFile, writeFile } from 'node:fs/promises';

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const match = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/.exec(pkg.version);
if (!match) throw new Error(`Invalid semantic version: ${pkg.version}`);
const major = Number(match[1]);
const minor = Number(match[2]);
const patch = Number(match[3]);
const code = major * 10_000 + minor * 100 + patch;
if (!Number.isSafeInteger(code) || code > 2_100_000_000) throw new Error('Version code exceeds Android limit');
const gradlePath = new URL('../android/app/build.gradle', import.meta.url);
const gradle = await readFile(gradlePath, 'utf8');
if (!/versionCode\s+\d+/.test(gradle) || !/versionName\s+"[^"]+"/.test(gradle)) {
  throw new Error('Could not find Android versionCode/versionName in build.gradle');
}
const updated = gradle.replace(/versionCode\s+\d+/, `versionCode ${code}`).replace(/versionName\s+"[^"]+"/, `versionName "${pkg.version}"`);
if (updated !== gradle) await writeFile(gradlePath, updated);
console.log(`Android app version synchronized to ${pkg.version} (versionCode ${code}).`);
