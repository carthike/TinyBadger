#!/usr/bin/env bash
set -euo pipefail

# Repackages a Tauri-built Linux x86_64 AppImage with:
#   1. X-AppImage-* desktop entry metadata (version read from tauri.conf.json)
#   2. Embedded gh-releases-zsync update information via appimagetool -u
#   3. Matching .AppImage.zsync companion artifact for AppImageUpdate / AppManager

OWNER="${OWNER:-carthike}"
REPO="${REPO:-TinyBadger}"
APP_NAME="${APP_NAME:-TinyBadger}"
ARCH_LABEL="${ARCH_LABEL:-x86_64}"

APPIMAGE_DIR="src-tauri/target/release/bundle/appimage"
APPIMAGE_PATH="$(find "$APPIMAGE_DIR" -maxdepth 1 -type f -name '*.AppImage' | head -n 1)"

if [ -z "${APPIMAGE_PATH:-}" ] || [ ! -f "$APPIMAGE_PATH" ]; then
  echo "Error: no .AppImage found under $APPIMAGE_DIR" >&2
  exit 1
fi

VERSION="$(node -p "require('./src-tauri/tauri.conf.json').version")"
APPIMAGE_ABS="$(realpath "$APPIMAGE_PATH")"
APPIMAGE_NAME="$(basename "$APPIMAGE_ABS")"
UPDATE_INFO="gh-releases-zsync|${OWNER}|${REPO}|latest|${APP_NAME}_*_amd64.AppImage.zsync"
REPO_URL="https://github.com/${OWNER}/${REPO}"

echo "Repacking $APPIMAGE_NAME (version=$VERSION, update-info=$UPDATE_INFO)"

WORKDIR="$(mktemp -d)"
cleanup() {
  rm -rf "$WORKDIR"
}
trap cleanup EXIT

cd "$WORKDIR"

# Extract the Tauri-generated AppImage without requiring FUSE
chmod +x "$APPIMAGE_ABS"
"$APPIMAGE_ABS" --appimage-extract >/dev/null

if [ ! -d "squashfs-root" ]; then
  echo "Error: failed to extract squashfs-root from $APPIMAGE_ABS" >&2
  exit 1
fi

# Locate and resolve the primary .desktop entry inside squashfs-root (often a symlink)
DESKTOP_LINK="$(find squashfs-root -maxdepth 1 \( -type f -o -type l \) -name '*.desktop' | head -n 1)"
if [ -z "${DESKTOP_LINK:-}" ]; then
  echo "Error: no .desktop file found in squashfs-root" >&2
  exit 1
fi
DESKTOP_FILE="$(realpath "$DESKTOP_LINK")"

upsert_desktop_key() {
  local file="$1"
  local key="$2"
  local value="$3"
  if grep -q "^${key}=" "$file"; then
    sed -i "s|^${key}=.*|${key}=${value}|" "$file"
  else
    printf '%s=%s\n' "$key" "$value" >> "$file"
  fi
}

# Ensure trailing newline before appending keys
if [ -s "$DESKTOP_FILE" ] && [ "$(tail -c1 "$DESKTOP_FILE" | wc -l)" -eq 0 ]; then
  printf '\n' >> "$DESKTOP_FILE"
fi

upsert_desktop_key "$DESKTOP_FILE" "X-AppImage-Homepage" "$REPO_URL"
upsert_desktop_key "$DESKTOP_FILE" "X-AppImage-Name" "$APP_NAME"
upsert_desktop_key "$DESKTOP_FILE" "X-AppImage-Version" "$VERSION"
upsert_desktop_key "$DESKTOP_FILE" "X-AppImage-Arch" "$ARCH_LABEL"
upsert_desktop_key "$DESKTOP_FILE" "X-AppImage-UpdateURL" "$REPO_URL"

echo "Updated $DESKTOP_FILE:"
grep '^X-AppImage-' "$DESKTOP_FILE"

# Download appimagetool (continuous x86_64 release)
curl -fsSL -o appimagetool "https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-x86_64.AppImage"
chmod +x appimagetool

# Repack with embedded update-information (runs without FUSE via --appimage-extract-and-run;
# -n skips AppStream validation since Tauri's AppDir doesn't include metainfo XML)
REPACKED="${WORKDIR}/${APPIMAGE_NAME}"
ARCH="$ARCH_LABEL" VERSION="$VERSION" ./appimagetool --appimage-extract-and-run -n -u "$UPDATE_INFO" squashfs-root "$REPACKED"

# Replace the original AppImage with the repacked one
mv "$REPACKED" "$APPIMAGE_ABS"

# Ensure the companion .AppImage.zsync file sits right next to the AppImage
ZSYNC_DEST="${APPIMAGE_ABS}.zsync"
if [ -f "${REPACKED}.zsync" ]; then
  mv "${REPACKED}.zsync" "$ZSYNC_DEST"
elif [ -f "${WORKDIR}/${APPIMAGE_NAME}.zsync" ]; then
  mv "${WORKDIR}/${APPIMAGE_NAME}.zsync" "$ZSYNC_DEST"
else
  zsyncmake -u "$APPIMAGE_NAME" -o "$ZSYNC_DEST" "$APPIMAGE_ABS"
fi

echo "Generated:"
ls -lh "$APPIMAGE_ABS" "$ZSYNC_DEST"
