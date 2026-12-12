#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Tauri Build 2.7 links the application manifest into binaries only. Its Rust
# test executable needs Common Controls v6 for TaskDialogIndirect on Windows.
windows_test_config=$(cat <<'EOF'
target.'cfg(all(windows, target_env = "msvc"))'.rustflags = [
  "-Clink-arg=/MANIFEST:EMBED",
  "-Clink-arg=/MANIFESTDEPENDENCY:type='win32' name='Microsoft.Windows.Common-Controls' version='6.0.0.0' processorArchitecture='*' publicKeyToken='6595b64144ccf1df' language='*'",
]
EOF
)
exec cargo --config "$windows_test_config" test --locked --manifest-path app/src-tauri/Cargo.toml --features standalone-updates --lib
