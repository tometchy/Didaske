# Didaske installed reader

From the repository root, launch the local Linux build with `./build/native/didaske`. This x86-64 executable uses the laptop's GTK 3 and WebKitGTK 4.1 runtime libraries. The executable bundles the frontend, the core Bible database and the literature database. Each database opens on its first query in a session. The reader verifies the database digest and extracts a local copy into its application data directory when needed. The Literature catalog, Ignatius and the included Greek and English editions of Philo can be read offline. The development package uses the application ID `com.didaske.Didaske.Dev`.

## Build and check

Install the [Tauri 2 platform prerequisites](https://v2.tauri.app/start/prerequisites/), Node 24, Python 3.11 or newer, and Rust. From the repository root run:

```sh
npm --prefix app ci
(cd app && npm run tauri -- build --no-bundle)
app/src-tauri/target/release/didaske --self-test
```

The build hook regenerates `build/content.sqlite3` and `build/literature.sqlite3` from the local sources and compiles the native Vite entry point. The self-test extracts both embedded databases into a temporary directory, verifies their digests, schemas and read-only query definitions, then damages each copy and checks that the reader repairs it. For Linux UI checks, install WebKitWebDriver, Xvfb, xauth and D-Bus. Run:

```sh
xvfb-run -a dbus-run-session -- node app/src-tauri/smoke.mjs app/src-tauri/target/release/didaske tests/visual/reports/native
cargo test --locked --manifest-path app/src-tauri/Cargo.toml --lib
```

On Linux with GNOME Flatpak platform 51 installed, build the development bundle with `app/src-tauri/flatpak/package.sh app/src-tauri/target/release/didaske build/Didaske.flatpak`. The hosted native workflow verifies Linux x86-64/ARM64 and Windows builds when it runs. Platform release, signing, hardware and upgrade gates are tracked in the [release plan](../../docs/migration/releases.md).

## Verify the Phosh/Wayland task-switcher icon

The installed launcher and running Wayland toplevel must use the same case-sensitive app ID, `com.didaske.Didaske.Dev`. GTK's application ID and its GLib program name are set separately before opening the window. An X11-only WebView smoke test cannot confirm the Wayland identity.

On a Phosh device, close Didaske completely, then start the installed alpha Flatpak from a terminal:

```sh
flatpak run --user --env=WAYLAND_DEBUG=client com.didaske.Didaske.Dev//alpha 2>&1 | grep 'set_app_id'
```

For the installed native postmarketOS preview instead, run:

```sh
WAYLAND_DEBUG=client "$HOME/.local/lib/didaske-postmarketos/didaske" 2>&1 | grep 'set_app_id'
```

The Didaske toplevel must report `set_app_id("com.didaske.Didaske.Dev")`. Close it and relaunch from the regular launcher; its overview card must display the Didaske icon, not the unknown-app placeholder. These are physical-device acceptance checks for the updated package, not results from an Xvfb or package-only test.

## Optional GitHub App configuration

Reading works offline. For a registered GitHub App with Device Flow enabled, set the public `DIDASKE_GITHUB_CLIENT_ID` and numeric `DIDASKE_GITHUB_APP_ID` when compiling the native binary. Device authorization opens GitHub in the system browser. Optionally set the public `DIDASKE_GITHUB_APP_SLUG` for the official installation page. The signed ALPHA build uses the owner's registered GitHub App for controlled-account trials. Readers sign in or register with GitHub in the browser, then Didaske attempts to reuse or create their private Notes repository. When GitHub requests separate consent for an existing Notes repo, select **Only select repositories** and **Notes**; never grant blanket access. Return to the app to retry. An account with no repositories still requires real-provider verification of the creation/installation sequence. Authorization and polling are explicit reader actions. Credentials live in native process memory until logout or exit. Reauthentication is required when the grant expires. The public website has no native transport.

The device flow and private Notes protocol require a controlled-account trial before release. The native transport checks personal installation membership, account ID, repository ID, exact name, private visibility, branch, namespace tree modes and expected blob SHA. It creates a commit on the verified parent and publishes it through a non-forced reference update. GitHub controls repository visibility; an owner can change visibility concurrently with a request. See the [GitHub App plan](../../docs/migration/github-auth.md).

For shared tags, install the GitHub App on the owner of the configured public Didaske repository and include Didaske in its selected repositories. Native commands check the pinned repository ID and full name in the bundled configuration, the contributor's account and push access, and the installation's Contents write permission. The branch-and-review path also requires Pull requests write. The built-in editor accepts only regular Markdown files immediately below `tags/`. A protected branch requires an explicit proposal. Its deterministic contribution branch and PR can be found again after a lost network response. Personal Notes has a separate repository binding.

To enable shared tags for this repository, the owner can start with the [GitHub App registration form for Didaske](https://github.com/settings/apps/new?name=Didaske&url=https%3A%2F%2Fdidaske.com%2F&contents=write&pull_requests=write&webhook_active=false). Select **Enable Device Flow** and save the registration. Under **Install App**, select the owner account and the Didaske repository. Use the registration's **App ID** and **Client ID** for the native build. After starting that build, open **Application**, sign in, and open **Tags**.
