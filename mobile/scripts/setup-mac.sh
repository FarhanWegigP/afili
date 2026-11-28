#!/bin/zsh
# Siapin toolchain iOS di Mac. Jalanin SETELAH Xcode kepasang dari App Store:
#   zsh scripts/setup-mac.sh
set -e

if [ ! -d /Applications/Xcode.app ]; then
  echo "❌ Xcode belum ada. Install dari App Store dulu, buka sekali, terima lisensinya."
  exit 1
fi

echo "→ Arahin xcode-select ke Xcode + terima lisensi (minta password)"
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
sudo xcodebuild -license accept
xcodebuild -runFirstLaunch

echo "→ Download runtime iOS Simulator (kalau belum)"
xcodebuild -downloadPlatform iOS || true

if ! command -v brew >/dev/null; then
  echo "→ Install Homebrew"
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
  eval "$(/opt/homebrew/bin/brew shellenv)"
fi

echo "→ Install CocoaPods + watchman"
brew install cocoapods watchman

echo "→ Dependency JS"
cd "$(dirname "$0")/.."
npm install
npx expo-doctor

echo
echo "✅ Siap. Lanjut:"
echo "   npx expo prebuild --platform ios"
echo "   npx expo run:ios       # simulator (dev build)"
echo "   npm run ios:device     # iPhone (colok kabel, login Apple ID di Xcode → Settings → Accounts)"
