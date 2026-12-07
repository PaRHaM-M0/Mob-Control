#!/usr/bin/env bash
set -Eeuo pipefail

APK_PATH="build/MobRush-debug.apk"
EVIDENCE_DIR="build/smoke"
PACKAGE_ID="com.parham.mobrush3d"
DEVICE_SCREEN="/sdcard/mob-rush-screen.png"

mkdir -p "$EVIDENCE_DIR"
adb logcat -c

collect_evidence() {
    local result=$?
    mkdir -p "$EVIDENCE_DIR"
    adb logcat -d -t 1200 > "$EVIDENCE_DIR/logcat.txt" 2>/dev/null || true
    adb shell screencap -p "$DEVICE_SCREEN" >/dev/null 2>&1 || true
    adb pull "$DEVICE_SCREEN" "$EVIDENCE_DIR/mob-rush-screen.png" >/dev/null 2>&1 || true
    if (( result != 0 )); then
        local details
        details="$(grep -Ei 'FATAL EXCEPTION|Fatal signal|Godot|Vulkan|ERROR|libgodot' "$EVIDENCE_DIR/logcat.txt" | tail -n 20 | paste -sd ' ' - | cut -c1-4500 || true)"
        if [[ -z "$details" ]]; then
            details="No crash signature found; see emulator logcat artifact."
        fi
        details="${details//%/%25}"
        details="${details//$'\r'/%0D}"
        details="${details//$'\n'/%0A}"
        echo "::error title=Mob Rush Android smoke test failed::$details"
    fi
}
trap collect_evidence EXIT

echo "::notice title=Emulator smoke::Installing APK"
adb install -r "$APK_PATH"
echo "::notice title=Emulator smoke::Launching app"
adb shell monkey -p "$PACKAGE_ID" 1
sleep 10

# Android asks for confirmation the first time an app enters immersive mode.
size="$(adb shell wm size | awk -F': ' '/Physical size/ { print $2 }' | tr -d '\r')"
if [[ -z "$size" ]]; then size="1080x2400"; fi
width="${size%x*}"
height="${size#*x}"
adb shell input tap "$((width * 7 / 8))" "$((height / 4))"
sleep 3

pid="$(adb shell pidof -s "$PACKAGE_ID" | tr -d '\r' || true)"
if [[ -z "$pid" ]]; then
    echo "App process did not remain alive after launch."
    exit 1
fi

adb logcat -d --pid="$pid" > "$EVIDENCE_DIR/app-logcat.txt"
if grep -Eiq 'FATAL EXCEPTION|Fatal signal|SCRIPT ERROR|Failed to load script|Parse Error:|Program linking failed|Couldn.t present to Vulkan queue' "$EVIDENCE_DIR/app-logcat.txt"; then
    echo "Android app log contains a crash, GDScript error, or renderer failure."
    exit 1
fi

echo "::notice title=Emulator smoke::App process $pid is alive after launch and immersive confirmation"
details="$(tail -n 35 "$EVIDENCE_DIR/app-logcat.txt" | paste -sd ' ' - | cut -c1-4500 || true)"
if [[ -n "$details" ]]; then
    echo "::notice title=Godot app logcat::$details"
fi
