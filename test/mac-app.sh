#!/bin/bash
# mac-app.sh <build.tar.gz> <result.zip>   puts Purrr-sor.app together
set -e
A=Purrr-sor.app/Contents; rm -rf Purrr-sor.app; mkdir -p $A/MacOS $A/Resources pic.iconset
tar xzf "$1" -C $A/MacOS; mv $A/MacOS/icon.png pic.png
for s in 16 32 128 256; do sips -z $s $s pic.png --out pic.iconset/icon_${s}x$s.png > /dev/null; done
sips -z 32 32 pic.png --out pic.iconset/icon_16x16@2x.png > /dev/null; sips -z 256 256 pic.png --out pic.iconset/icon_128x128@2x.png > /dev/null
iconutil -c icns pic.iconset -o $A/Resources/icon.icns
cat > $A/Info.plist <<'P'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Purrr-sor</string><key>CFBundleDisplayName</key><string>Purrr-sor</string><key>CFBundleIdentifier</key><string>com.purrr-sor.app</string>
<key>CFBundleExecutable</key><string>Purrr-sor</string><key>CFBundleIconFile</key><string>icon</string><key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.2.0</string><key>CFBundleVersion</key><string>1.2.0</string>
<key>LSMinimumSystemVersion</key><string>14.0</string><key>LSUIElement</key><true/><key>NSHighResolutionCapable</key><true/>
</dict></plist>
P
cat > entitlements.plist <<'P'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>com.apple.security.cs.allow-jit</key><true/><key>com.apple.security.cs.allow-unsigned-executable-memory</key><true/><key>com.apple.security.cs.disable-library-validation</key><true/></dict></plist>
P
chmod +x $A/MacOS/Purrr-sor
codesign --force -s - $A/MacOS/*.dylib
codesign --force -s - --entitlements entitlements.plist Purrr-sor.app
codesign --verify --deep --strict Purrr-sor.app && echo "signature is whole"
ditto -c -k --keepParent Purrr-sor.app "$2"; ls -la "$2"
