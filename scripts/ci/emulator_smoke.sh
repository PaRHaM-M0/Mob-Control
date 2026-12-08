#!/usr/bin/env bash
set -Eeuo pipefail

APK_PATH="build/MobRush-debug.apk"
EVIDENCE_DIR="build/smoke"
PACKAGE_ID="com.parham.mobrush3d"
DEVICE_SCREEN="/sdcard/mob-rush-screen.png"

mkdir -p "$EVIDENCE_DIR"
# SwiftShader cannot sustain the Pixel 6 profile's 1080p render surface; lower
# only the CI emulator surface so the smoke can exercise several real frames.
adb shell wm size 360x800 >/dev/null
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
sleep 20

# Android asks for confirmation the first time an app enters immersive mode.
adb shell uiautomator dump /sdcard/mob-rush-window.xml >/dev/null 2>&1 || true
adb pull /sdcard/mob-rush-window.xml "$EVIDENCE_DIR/window.xml" >/dev/null 2>&1 || true
ui_nodes="$(python3 - "$EVIDENCE_DIR/window.xml" <<'PY'
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
path = Path(sys.argv[1])
if path.exists():
    try:
        root = ET.parse(path).getroot()
        print(" | ".join(f"{node.attrib.get('text', '') or node.attrib.get('content-desc', '')}:{node.attrib.get('bounds', '')}" for node in root.iter("node") if node.attrib.get("text") or node.attrib.get("content-desc"))[:1400])
    except ET.ParseError:
        pass
PY
)"
if [[ -n "$ui_nodes" ]]; then
    ui_nodes="${ui_nodes//%/%25}"
    ui_nodes="${ui_nodes//$'\r'/%0D}"
    ui_nodes="${ui_nodes//$'\n'/%0A}"
    echo "::notice title=Android system dialog controls::$ui_nodes"
fi
read -r dialog_x dialog_y < <(python3 - "$EVIDENCE_DIR/window.xml" <<'PY'
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
path = Path(sys.argv[1])
if path.exists():
    try:
        root = ET.parse(path).getroot()
        for node in root.iter("node"):
            text = (node.attrib.get("text", "") or node.attrib.get("content-desc", "")).strip().casefold()
            if text in ("wait", "keep waiting", "got it", "understood", "ok"):
                bounds = node.attrib.get("bounds", "")
                numbers = [int(part) for part in __import__("re").findall(r"\d+", bounds)]
                if len(numbers) == 4:
                    print((numbers[0] + numbers[2]) // 2, (numbers[1] + numbers[3]) // 2)
                    raise SystemExit
    except ET.ParseError:
        pass
print("0 0")
PY
)
if [[ "$dialog_x" =~ ^[1-9][0-9]*$ && "$dialog_y" =~ ^[1-9][0-9]*$ ]]; then
    adb shell input tap "$dialog_x" "$dialog_y"
else
    adb shell input keyevent 66
fi
sleep 2
adb shell dumpsys activity activities > "$EVIDENCE_DIR/activities.txt"
if ! grep -F "$PACKAGE_ID" "$EVIDENCE_DIR/activities.txt" | grep -Eiq 'Resumed|topResumed'; then
    adb shell am start -W -n "$PACKAGE_ID/com.godot.game.GodotAppLauncher" >/dev/null
    sleep 2
    adb shell dumpsys activity activities > "$EVIDENCE_DIR/activities.txt"
fi
if ! grep -F "$PACKAGE_ID" "$EVIDENCE_DIR/activities.txt" | grep -Eiq 'Resumed|topResumed'; then
    echo "Godot activity is not foreground after launch."
    exit 1
fi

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

size="$(adb shell wm size | awk -F': ' '/Physical size/ { print $2 }' | tr -d '\r')"
if [[ -z "$size" ]]; then size="1080x2400"; fi
width="${size%x*}"
height="${size#*x}"
# The Android "Wait" action is near 56% height; the title-card button sits lower.
# Clear a launcher ANR if present, then tap START RUN at about 62% of the viewport.
adb shell input tap "$((width / 2))" "$((height * 56 / 100))"
sleep 2
for attempt in 1 2 3; do
    adb shell input tap "$((width / 2))" "$((height * 62 / 100))"
    sleep 3
    adb logcat -d --pid="$pid" > "$EVIDENCE_DIR/app-logcat.txt"
    if grep -q 'MOB_RUSH_RUN_STARTED' "$EVIDENCE_DIR/app-logcat.txt"; then
        break
    fi
    adb shell uiautomator dump /sdcard/mob-rush-window.xml >/dev/null 2>&1 || true
    adb pull /sdcard/mob-rush-window.xml "$EVIDENCE_DIR/window.xml" >/dev/null 2>&1 || true
    read -r dialog_x dialog_y < <(python3 - "$EVIDENCE_DIR/window.xml" <<'PY'
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
path = Path(sys.argv[1])
if path.exists():
    try:
        root = ET.parse(path).getroot()
        for node in root.iter("node"):
            text = (node.attrib.get("text", "") or node.attrib.get("content-desc", "")).strip().casefold()
            if text in ("wait", "keep waiting"):
                bounds = node.attrib.get("bounds", "")
                numbers = [int(part) for part in re.findall(r"\d+", bounds)]
                if len(numbers) == 4:
                    print((numbers[0] + numbers[2]) // 2, (numbers[1] + numbers[3]) // 2)
                    raise SystemExit
    except ET.ParseError:
        pass
print("0 0")
PY
    )
    if [[ "$dialog_x" =~ ^[1-9][0-9]*$ && "$dialog_y" =~ ^[1-9][0-9]*$ ]]; then
        adb shell input tap "$dialog_x" "$dialog_y"
        sleep 2
    fi
done
for attempt in 1 2 3 4 5 6; do
    sleep 4
    adb logcat -d --pid="$pid" > "$EVIDENCE_DIR/app-logcat.txt"
    if grep -q 'MOB_RUSH_GAMEPLAY_ADVANCED' "$EVIDENCE_DIR/app-logcat.txt"; then
        break
    fi
done
if ! grep -q 'MOB_RUSH_RUN_STARTED' "$EVIDENCE_DIR/app-logcat.txt"; then
    echo "The game did not transition from its title screen into a run."
    exit 1
fi
if ! grep -q 'MOB_RUSH_COUNTDOWN_COMPLETE' "$EVIDENCE_DIR/app-logcat.txt"; then
    echo "The start tap registered, but the countdown did not complete."
    exit 1
fi
if ! grep -q 'MOB_RUSH_GAMEPLAY_ADVANCED' "$EVIDENCE_DIR/app-logcat.txt"; then
    echo "The game entered a run but its gameplay simulation did not advance."
    exit 1
fi
echo "::notice title=Emulator smoke::Countdown completed and gameplay simulation advanced after the start tap"
