# Distribution, updates and repository identity

The target matrix records the evidence required for each channel. Current implementation and device evidence are tracked in the [checkpoint](progress.md).

## Existing evidence and its limits

- [`tauri-postmarketos.yml`](https://github.com/tometchy/KazdyDzienZJezusem/blob/47dfc1d1558a7bf7df2199318f84ad6b645200bc/.github/workflows/tauri-postmarketos.yml) builds on `ubuntu-24.04-arm` inside `alpine:3.24`, compiles an AArch64/musl ELF, runs its non-GUI `--self-test`, and uploads an archive with a 14-day retention. This is neither an Android APK nor a permanent public release. It does not test installation, WebView persistence, Flatpak, signing or updating.
- [`tauri.conf.json`](https://github.com/tometchy/KazdyDzienZJezusem/blob/47dfc1d1558a7bf7df2199318f84ad6b645200bc/poc/frontend/src-tauri/tauri.conf.json) has the benchmark identifier `pl.kazdydzienzjezusem.benchmark`, one window, `bundle.active: false` and no CSP. [`Cargo.toml`](https://github.com/tometchy/KazdyDzienZJezusem/blob/47dfc1d1558a7bf7df2199318f84ad6b645200bc/poc/frontend/src-tauri/Cargo.toml) pins Tauri 2.12.3 and tauri-build 2.7.2; it has bundled `rusqlite`, but no updater. These choices are experimental inputs, not a production security configuration.
- [`lib.rs`](https://github.com/tometchy/KazdyDzienZJezusem/blob/47dfc1d1558a7bf7df2199318f84ad6b645200bc/poc/frontend/src-tauri/src/lib.rs) embeds the compressed corpus and verifies its hash during extraction; it uses a process-local mutex. Reuse checks file length, so the production snapshot verifier must not treat matching length as content integrity. This is not proof of cross-process snapshot or IndexedDB safety.
- [`install-pixel.sh`](https://github.com/tometchy/KazdyDzienZJezusem/blob/47dfc1d1558a7bf7df2199318f84ad6b645200bc/poc/tauri-pmos/install-pixel.sh) enables `WEBKIT_DISABLE_DMABUF_RENDERER=1`. Preserve the observation in device evidence and enable the workaround only for the tested device/runtime combination after comparison with the default renderer.
- [`poc-pages.yml`](https://github.com/tometchy/KazdyDzienZJezusem/blob/47dfc1d1558a7bf7df2199318f84ad6b645200bc/.github/workflows/poc-pages.yml) is manual, hardcodes `/KazdyDzienZJezusem/POC/`, and publishes a POC landing redirect. It is not the proposed per-verse website or a rename-safe updater origin.

## Target and evidence matrix

All build runners are GitHub-hosted. No owner laptop or phone compiles the product. Build success, automatic GUI tests, physical installation and distribution approval are separate results. Every GUI checkpoint is captured in PL and EN. `Required` means a release gate once the associated implementation stage is reached, not an assertion of present support.

| Target and priority | Runtime, package and build runner | Automatic driver and screenshot evidence | Signing and update channel | Remaining gate |
| --- | --- | --- | --- | --- |
| WWW, required | Static Pages; SQLite WASM worker; Chromium, Firefox, WebKit; `ubuntu-24.04` Node build | CodeceptJS Playwright helper, desktop/tablet/phone; JS on/off; three tabs | Pages deployment identity and verified public-content manifest; no app installer | Full real HTML, Pages budget, cross-browser storage/locks; WebKit on Linux is not physical Safari |
| Linux Mint x86_64/glibc, required | Flatpak first; GNOME runtime with WebKitGTK; `ubuntu-24.04` + pinned Flatpak SDK | CodeceptJS WebDriver through `tauri-driver`/WebKitWebDriver under Xvfb; installed Flatpak sandbox smoke; actual Mint check | Flathub signing/distribution; updates by Flatpak | Runtime version, sandbox/portal and IDB update evidence |
| X13s Ubuntu aarch64/glibc, required | Same Flatpak manifest, architecture-specific dependencies; `ubuntu-24.04-arm` | Same CodeceptJS driver where ARM WebKitWebDriver is available; actual X13s screenshots and touch/scale check | Flathub | ARM build does not establish hardware GPU or window behavior |
| Pixel 3a XL postmarketOS/Alpine aarch64/musl host, required | Prefer aarch64 Flatpak with its glibc runtime; `ubuntu-24.04-arm` + Flatpak SDK | Hosted sandbox smoke; physical Phosh/Wayland/touch screenshots and durability test | Flathub; app never runs Tauri updater inside Flatpak | Real Pixel performance, portals, disk/RAM, profile sharing, device login and upgrade |
| Linux standalone, including early ARM64 testing | AppImage x86_64/aarch64 glibc; native `ubuntu-24.04` / `ubuntu-24.04-arm` builds | Packaged snapshot self-test; installed UI and update harness on supported targets | Tauri updater signatures and signed release catalog | ABI/WebKitGTK/FUSE compatibility and version 1→2 on Mint/X13s and in the Pixel glibc environment |
| Pixel native musl, conditional fallback | Alpine AArch64 archive initially; signed Alpine `.apk` only if a maintained package is justified; `ubuntu-24.04-arm` + pinned Alpine image | Existing self-test retained; CodeceptJS driver feasibility and physical device test separately | Signed static archive manifest and explicit restart/rollback, described below | Activated only after measured Flatpak failure; no glibc AppImage offered as musl package |
| Windows x86_64, required | WebView2, per-user NSIS EXE; `windows-2022`, Rust MSVC/C++ tools | CodeceptJS WebDriver through `tauri-driver` + matching Edge WebDriver; installed-app screenshots and upgrade harness | Tauri updater signature; Authenticode identity separately | Signing budget/identity, clean WebView2 install and multi-process IDB |
| Windows ARM64, conditional | WebView2 ARM64, NSIS; `windows-11-arm`, MSVC ARM64 tools | Native ARM64 install/driver probe then CodeceptJS; do not replace with x64 emulation evidence | Separate ARM64 signed asset/manifest entry | Native driver and installer availability; promote to required only after probe |
| Android arm64-v8a, required before mobile launch | Android System WebView; signed APK pre-store, AAB for Play; `ubuntu-24.04`, pinned JDK/SDK/NDK | CodeceptJS Appium/UiAutomator2 on x86_64 emulator; real ARM64 phone separately | Stable Android signing key; user-approved APK install before Play, Play updates afterwards | ARM64 real-device IDB and WebView lifecycle; Play enrollment/testing/listing |
| iOS arm64, required before iOS launch | WKWebView; signed archive/IPA; `macos-15`, pinned installed Xcode and Rust iOS targets | CodeceptJS Appium/XCUITest simulator integration probe; simulator screenshot plus actual provisioned iPhone test | Apple certificate/provisioning; TestFlight then App Store; Ad Hoc only registered devices | Membership, certificates, real installation and WKWebView durability; no public unrestricted IPA button |

The audited GitHub repository (ID `1183859367`) is public. GitHub lists native Linux ARM64, Windows ARM64 and macOS ARM64 among its free standard public-repository runners. Private-repository usage and larger runners have different billing. Recheck label availability and record runner-image/tool versions with the first build. Account-specific billing and store membership remain unverified. [Repository metadata](https://api.github.com/repos/tometchy/KazdyDzienZJezusem), [GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).

ARM AppImages must be built on ARM hardware or emulation; use hosted native ARM rather than QEMU. Build against the oldest declared compatible glibc baseline and test actual newer targets; an Ubuntu build is not automatic Mint/X13s compatibility. [Tauri AppImage guidance](https://v2.tauri.app/distribute/appimage/). Windows ARM64 NSIS may use an x86 installer while installing a native ARM64 app; WebView2 bootstrapper and offline runtime choices must be explicit. Prefer a normal small installer and a separately labeled offline installer when the runtime needs bundling. [Windows installer guidance](https://v2.tauri.app/distribute/windows-installer/).

The release jobs record the exact runner image, compiler, SDK, driver and installed runtime. For iOS the macOS image inventory includes iPhone Simulator SDKs. Select the installed Xcode explicitly, enumerate available runtimes and boot a matching simulated phone with `simctl` before Appium attaches. Archive the device build for a separate provisioned-phone check. For Android, build both the arm64-v8a release and an x86_64 test APK from the same commit, then boot the x86_64 emulator on Linux with KVM access verified at startup. A failed boot is a failed GUI check. On Windows, launch an installed per-user NSIS build on a runner with the matching WebView2/Edge driver. Validate Windows 10 and 11 on supported client OS installations before advertising both, since a green Server 2022 job covers its own image only. [macOS image inventory](https://github.com/actions/runner-images/blob/main/images/macos/macos-15-arm64-Readme.md), [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/), [Tauri distribution targets](https://v2.tauri.app/distribute/).

## Flatpak first, including the Pixel

Use **Didaske** as the display name of the installed reader, its Application page, installers and PL/EN store listings. Select a permanent reverse-DNS package identifier under the controlled domain before first persistent user data (candidate `com.didaske.Didaske`, subject to namespace, store and signing checks). Record each channel's final identifier and freeze it across upgrades. Keep the Tauri WebView origin and profile stable alongside it so pending notes survive a rebrand, repo move or package update. Preserve the benchmark identity for benchmark history. Select and pin a supported GNOME runtime/SDK with WebKitGTK 4.1 in the first packaging PR.

The future manifest vendors locked npm/Cargo inputs, has network-free compilation, installs the desktop file, icons, license notices and PL/EN AppStream metadata. CI runs `flatpak-builder`, dependency/license audit, manifest lint and a sandbox smoke on both architectures. Proposed runtime permissions are display/Wayland with necessary fallback, graphics devices and network for GitHub/public snapshots; use document portals for export rather than unrestricted home access. Test the system browser portal for Device Flow. No generic shell or unrestricted filesystem capability is needed in the frontend.

Flathub normally builds x86_64 and aarch64 and requires dependency sources before its offline build. Submit the manifest in a PR to the `new-pr` branch of `flathub/flathub` for review. After acceptance, maintain the manifest in the resulting application repository. Release automation proposes version and source-hash updates there. Wait for Flathub to publish each architecture before enabling its store link. [Flathub requirements](https://docs.flathub.org/docs/for-app-authors/requirements), [submission procedure](https://docs.flathub.org/docs/for-app-authors/submission), [Tauri packaging instructions](https://v2.tauri.app/distribute/flatpak/).

The device validation PR supplies installation instructions built around `doas apk add flatpak`, adding the official Flathub remote, `flatpak install flathub <stable-app-id>` and `flatpak update <stable-app-id>`. These are future user setup instructions, not commands executed by this task. Verify the actual Phosh software-center integration; do not promise unattended background updates. [Official Alpine setup](https://flathub.org/en/setup/Alpine), [Flatpak commands](https://docs.flatpak.org/en/latest/using-flatpak.html).

Keep persistent WebView data under the package's data location, public disposable data under an appropriate cache/data directory, and prove which path the engine actually uses. Flatpak maps XDG data into `~/.var/app/<app-id>/data`; a native musl installation has a different sandbox boundary. Treat switching channels as an explicit export/import of pending records, preserving operation IDs, versions, account IDs and hashes, verified before deleting anything at the old location. This is a user-mediated recovery artifact, not a second live Outbox. Do not copy an open WebView database or promise cross-sandbox automatic sharing. [Flatpak conventions](https://docs.flatpak.org/en/latest/conventions.html).

Pixel go/no-go: record cold app-to-first-verse time, warmed navigation/query latency, peak RSS, installed/runtime/download bytes and touch usability with a representative offline corpus; compare native musl and Flatpak on the same device. Require no OOM under a three-window reading workload on the 4 GB device, correct fonts/Greek, functional file/browser portals, preserved pending Markdown after kill/reboot/upgrade, and the same queue in all supported windows/processes. Establish acceptable measured start/RAM budgets with evidence in that PR. A failure requires a concrete report, not an assertion that Alpine cannot use Flatpak.

Only after a demonstrated Flatpak blocker, propose the smallest musl updater: a signed, fixed-target static manifest points to a versioned archive in Releases; a minimal native verifier stages it beside the active executable, checks signature, target and content hash, and requests restart after JS commits pending edits and every window closes. A launcher switches an atomic version pointer and retains the previous executable until a health marker is written. Reject archive traversal, unexpected files and downgrades. Failure leaves the previous pointer intact. Test crash at every transition, low disk space and invalid signatures on the Pixel before approval. This is a future platform-specific fallback, not an existing updater and not a new backend. Never `curl | sh`, and never label it the official AppImage updater.

## Desktop updates and recovery

### GitHub release workflow

Once publication is enabled, the [desktop release workflow](../../.github/workflows/desktop-release.yml) publishes one GitHub Release per verified push to `master`, including pushes created by merging a pull request. Every release uses the commit that passed **Verify reader and corpus** and version `0.1.<verification run number>`. It includes the signed Windows x86-64 NSIS installer, signed Linux x86-64 and ARM64 AppImages, their signed update catalog bare preview executables for Linux and Windows on both architectures, and development Flatpak bundles for both Linux architectures. The workflow tests the packaged snapshots and verifies the draft's asset digests before publication.

Publishing a higher version advances the README downloads and in-app update feed. A build that finishes after a higher version still gets its own release page and downloads. Rerunning verification for the same push keeps the version and leaves any published release intact. After a failed release attempt, rerun the failed jobs or the original push verification to retry that version.

After this change, the Application page can ship independently of the first public package. Until the production release gates are approved, publication is disabled by default (including when the flag is unset). Once the owner has confirmed M02–M03 distribution review, desktop installation, signed upgrade and recovery evidence, and the signing configuration, set repository variable `DIDASKE_PUBLISH_DESKTOP=true` once. Every subsequent verified push to master automatically attempts a signed release without a per-merge toggle. Unset the variable or set it to `false` to pause publication; set `DIDASKE_BUILD_DESKTOP=true` with publication paused to build signed test artifacts only. Keep the protected environment approval policy in place. A missing signing key fails the job with a configuration error rather than silently skipping. Configure the `desktop-release` Actions environment for `master`, with an owner-controlled offline backup of the Tauri signing key. Set its `DIDASKE_UPDATER_PUBLIC_KEY` variable and `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secrets. Use `npm --prefix app run tauri -- signer generate --write-keys <path-outside-checkout>` to create an owner-controlled key. Keep it separate from Authenticode credentials. Rerunning the successful verification for a `master` push can start the release workflow after activation. Review the current [checkpoint](progress.md) for missing evidence.

After the distribution review, set `DIDASKE_PUBLISH_DESKTOP=false` and `DIDASKE_BUILD_DESKTOP=true` and rerun verification for a `master` push to prepare signed Actions artifacts for device and profile checks. Authorize GitHub Releases after reviewing that evidence.

Standalone testing keeps the existing `com.didaske.Didaske.Dev` identifier and WebView origin so a subsequent install uses the existing profile. The release workflow leaves Notes sign-in disabled until both public identifiers, `DIDASKE_GITHUB_APP_ID` and `DIDASKE_GITHUB_CLIENT_ID`, are set in the release environment. Add them after the writable Notes gates pass. User authorization runs through Device Flow on the device. The updater is compiled into the standalone build only and checks that it is running from an actual AppImage or a packaged NSIS install. The reader checks on startup and at approximately 15-minute intervals while active. **Application** offers an immediate check. The signed catalog and package signatures bind each platform, version, URL, size and digest to the same release. A new version appears in the reader with **Install and restart** and **Later**. The reader defers installation while an editor has open changes or a save is in progress. Existing versions remain available in GitHub Releases for recovery.

### Android release APK and the Application page

After M18's Android signing, redistribution and physical upgrade checks are approved, set repository variable `DIDASKE_PUBLISH_ANDROID=true`. Create the protected `android-release` environment limited to master, with an owner-controlled stable signing key and backup. Configure environment variables `ANDROID_KEY_ALIAS` and `ANDROID_CERT_SHA256` (the lowercase SHA-256 certificate fingerprint without separators), and secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_PASSWORD`. The workflow uses the verification run number as version code, checks the certificate, package identity, version and ABI, and adds the non-debug APK to the same draft. If the enabled Android job fails, publication fails closed. Android remains unavailable until this channel is authorized. Do not substitute the CI debug APK. Google Play, Flathub and iOS device distribution remain separate approval and signing tasks.

The release job packages the same Linux preview executable in the development Flatpak, installs it in the GNOME 51 runtime and checks the embedded snapshots. These direct bundles are not Flathub releases, have no automatic update remote and retain the development identity. The separate release rehearsal workflow signs a synthetic desktop catalog, rejects tampering and builds/signs an actual Android release APK with a disposable key. Its jobs have no production credentials or publication permission.

The PL/EN Application page provides a permanent Releases link and installation guidance even before the first release. Its browser enhancement checks the public latest stable release API and displays direct versioned asset URLs only for recognized uploaded assets with digest metadata (and companion desktop signature/catalog assets for standalone installers). No new Pages deployment is needed when the latest release changes. This lookup is availability metadata, not client-side cryptographic verification; the publishing job verifies the draft assets. If the API is unavailable, the permanent Releases link remains usable. Native clients do not make this extra network request; use the web Application page to see current downloads.

### Development build artifacts

Each default-branch push prepares unsigned development AppImages, development Flatpaks and standalone executables for both Linux glibc architectures. The same workflow verifies the bare Windows ARM64 and x86-64 executables and prepares a development NSIS installer for x86-64. The bare Linux files use the host GTK 3 and WebKitGTK 4.1, and the Windows files use WebView2. Select a successful workflow run by commit to download its development build. These builds are updated by downloading another revision. Release downloads and the in-app updater use the separate protected workflow.

The mobile workflow retains the Android ARM64 development APK and AAB, and installs and runs the iOS development app on an iPhone Simulator before retaining the simulator bundle. Device and store signing continue through the existing channel gates. The Pages workflow builds and verifies the complete static site on every push to `master`. The current verified revision publishes through the protected `github-pages` environment. Pull requests build a preview artifact. A manual run builds a preview by default and can retry publication on master with the publish input.

### Testing the ARM64 executable on postmarketOS

The experimental [postmarketOS build](../../.github/workflows/postmarketos.yml) compiles and runs the snapshot self-test on an ARM64 Alpine 3.24 runner image. Download the successful run's `didaske-linux-aarch64-musl` artifact and extract it. It requires the device's GTK 3 and WebKitGTK 4.1 runtime libraries. On a matching postmarketOS system with those libraries installed, run the file directly.

```sh
chmod +x ./Didaske-linux-aarch64-musl-preview
./Didaske-linux-aarch64-musl-preview
```

Phone launch, rendering and compatibility with other postmarketOS versions still need device checks. Download another build when you want to test a different revision.

### Testing the ARM64 AppImage on postmarketOS

The ARM64 AppImage targets Ubuntu 24.04's glibc baseline. On musl-based postmarketOS, test it from a persistent ARM64 Ubuntu 24.04 environment that can access the desktop session and your Downloads folder. If [Distrobox with Podman](https://distrobox.it/compatibility/) works on your device, create the environment once, then launch the AppImage you downloaded to `~/Downloads`.

```sh
distrobox create --name didaske --image docker.io/library/ubuntu:24.04
chmod +x ~/Downloads/Didaske-linux-aarch64.AppImage
distrobox enter didaske -- env APPIMAGE_EXTRACT_AND_RUN=1 "$HOME/Downloads/Didaske-linux-aarch64.AppImage"
```

The extract-and-run option avoids mounting the AppImage through FUSE. Use the same environment and writable file for two successive releases. Check touch, rendering, update installation and restart in that environment, then record the OS, device and versions in the checkpoint. Physical-device compatibility and update behavior remain to be verified.

### Updater contract

Use the official Tauri updater for standalone NSIS and AppImage only. It verifies signatures using a public key bundled with the application; build jobs create signatures using a protected private key. A static HTTPS JSON contains `version` and `platforms[target].url` / `.signature` (the signature text, not its URL). Tauri's default version comparison accepts newer versions, and Windows installation exits the running application. [Updater reference](https://v2.tauri.app/plugin/updater/).

The native packaging step embeds the install channel and target in trusted build metadata. For standalone bundles, cross-check the detected NSIS/AppImage bundle type. For Flatpak, test the packaged channel and sandbox identity in the installed build. Register the updater capability only in the standalone build. Expose the resolved channel to the common Application view. A missing or inconsistent identity leaves manual instructions available and disables automatic installation. [Tauri bundle type API](https://v2.tauri.app/reference/javascript/api/namespaceapp/#getbundletype).

Release acceptance also covers coordinated checks across multiple windows, detailed progress and recovery, navigation to localized release notes, and working package-manager links for store builds. Before Play publication the APK row opens the signed download and hands installation to Android. The manual link always points to the matching platform and architecture and remains available when an automatic check fails.

Our release policy:

1. Store signing secrets only in a protected Actions release environment, with an offline owner-controlled backup and a recovery rehearsal. Distinguish Tauri artifact signatures from Windows Authenticode, Android signing and Apple provisioning. PR/fork jobs never receive these credentials.
2. Publish immutable assets first, then a manifest verified to reference successful downloads. Start with `stable`; add `beta` only when there is a genuine test audience. Pin a signing identity and target per installed channel. Use separate manifest URLs for glibc AppImage and any musl fallback; no ambiguous `linux-aarch64` file selection.
3. Before closing windows, request draft flush, await IndexedDB transaction completion, stop new sync leases, wait/cancel outstanding HTTP with recoverable operation state and release public SQLite handles. The OS harness verifies that Windows exit cannot outrun an unsaved transaction. Recovery uses the committed pending record and remote reconciliation.
4. Do not claim automatic crash rollback from the plugin alone. Retain a known-good installer/AppImage and test recovery. For a faulty higher release, publish a corrected higher version containing reverted code. An explicit user-initiated reinstall of an older compatible package is a documented emergency option; never silently disable anti-downgrade checks.
5. Rotate updater keys by a bridge release trusted by the previous key before changing the publishing key. A lost key with no bridge requires separately authenticated reinstall; it cannot be repaired by unsigned JSON. Do not distribute private keys as recovery assets.

Bind version, channel, target, permitted asset URL and hash together in a signed release catalog. The native adapter checks that entry, calls the updater's `Update::download`, verifies the hash of its returned bytes and passes those bytes to `Update::install` once the windows are ready. Test replay of an older signed asset with a relabelled version. Apply OS signing first, then produce the updater signature and SHA from the final distributed bytes. The protected release runs a second upgrade against these exact signed bytes before it publishes them. [Tauri updater download and install API](https://docs.rs/tauri-plugin-updater/2.14.1/tauri_plugin_updater/struct.Update.html).

Flatpak installation displays “Updates are managed by Flathub/Flatpak” and opens its published store page or software center. It cannot also update the sandbox's files through the desktop updater. Test Flatpak version 1→2 and rollback to an available prior commit without removing app data; package downgrade is not permission to downgrade an incompatible Outbox envelope.

## Public-content update is a separate operation

App SemVer, `publicSchemaVersion`, `publicContentVersion` and `minAppVersion` are distinct. A tag/source change can publish a new public snapshot without a new executable. A code change may require an executable and a compatible snapshot. No runtime `ALTER TABLE` or `schema_migrations` exists.

The Didaske repository is authoritative for public texts. Each standalone build bundles freshly generated Bible and literature SQLite files from its verified commit. On restart it selects and verifies the files for the new build's content hashes, materializing whole files when needed. The old generation can remain on disk for recovery and processes still using it. The private GitHub `Notes` repository is authoritative for synchronized notes. Reconnecting after an upgrade loads the remote Markdown again. Pending unsynchronized edits remain in the existing WebView IndexedDB outbox and reconcile against GitHub after reconnection. Neither private content nor the outbox belongs in the corpus snapshots or release build.

Download a content-addressed snapshot to staging, verify the trusted manifest, size, SHA-256, schema and quick-check, then activate an atomic pointer. Keep the last compatible snapshot until all readers release it. Never overwrite a SQLite file open in another process. On incompatible schema, continue the prior version and explain which app update is needed. Old browser JS keeps a compatible content generation rather than mixing a new DB with old SQL contracts. The stable IndexedDB Outbox is outside this replacement and survives all cache resets. See [data and synchronization](data-and-sync.md).

Each update acceptance test starts with an offline unconfirmed note, two windows and a second process if supported. Upgrade app, replace public DB, restart offline, inspect the exact pending bytes, reconnect to a stub, reconcile and confirm that the acknowledged payload disappears. Repeat after corrupted download, failed install, canceled restart and recovery. Cache disappearance is allowed; disappearance of pending edits is not.

## Mobile installation and costs

Android pre-store distribution is a signed ARM64 APK with a stable application ID and signing key, downloaded from an immutable Release. Show version and hash, then hand installation to the system with explicit user consent. On Play, publish AAB through the protected release job and use Play updates. Preserve signing compatibility when moving from direct APK distribution to Play; an upload key and Play app-signing key are different concepts. A higher version code and compatible signing identity are required for updates. [Android update rules](https://developer.android.com/google/play/app-updates).

iOS starts with simulator builds, then TestFlight for authorized testers, then the App Store. For Ad Hoc, register the target iPhone, include its UDID in the provisioning profile and sign the archive with the corresponding distribution identity. Apple caps registration at 100 devices per product family per membership year. External TestFlight testing requires approval of the first build. Gate the Application page on an actual invitation or approved store listing. Record a successful installation on a provisioned phone before marking device installation supported. [Apple device limits](https://developer.apple.com/help/account/devices/devices-overview/), [Ad Hoc provisioning](https://developer.apple.com/help/account/provisioning-profiles/create-an-ad-hoc-provisioning-profile), [TestFlight](https://developer.apple.com/testflight/).

Apple Developer Program currently lists US$99 per membership year (regional terms/waivers may apply); Google Play lists a US$25 registration fee and additional verification/testing requirements. These are owner decisions before store launch, not runtime backend costs. Domain registration and optional Windows certificate services may also cost money. No paid device farm is assumed. [Apple enrollment](https://developer.apple.com/programs/enroll/), [Play enrollment](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en).

## One public repository parameter and stable installed identity

Proposed build input: `KDZJ_PUBLIC_REPOSITORY`, an optional repository variable defaulting to the Actions `github.repository` context. One generated `app-config.json` is consumed only through `config.js`; no views, API calls or fixtures hardcode the production owner/name. Build-time metadata supplies the rest, rather than requiring five manually duplicated environment variables. [Actions variables](https://docs.github.com/en/actions/reference/workflows-and-actions/variables).

Illustrative public contract (not a committed runtime file):

```json
{
  "configVersion": 1,
  "publicRepository": { "id": 123456, "fullName": "owner/project" },
  "siteOrigin": "https://didaske.com",
  "basePath": "/",
  "contentManifestUrl": "https://didaske.com/content/manifest.json",
  "releaseManifestUrl": "https://didaske.com/releases/stable.json",
  "notesRepositoryName": "Notes",
  "appVersion": "1.0.0",
  "publicSchemaVersion": 1,
  "publicContentVersion": "sha256:example"
}
```

The target public home is **https://didaske.com/**. Derive canonical, sitemap, help and static manifest URLs from that Pages origin. Before cutover, verify domain control, Pages custom-domain verification, DNS and TLS, then test old inbound links from the legacy site. The configured GitHub repository separately determines REST and Releases destinations. Didaske's public domain is independent of the private repository named `Notes`, the package ID and the local WebView origin. Tauri bundles the validated config for offline startup. Validate HTTPS, allowed hosts, schema and repository numeric identity. Changing a write destination or trusted updater endpoint in an installed client requires a signed app release or migration manifest under an existing trusted key.

Rename/transfer procedure: prepare a bridge release while the old endpoint works; record old/new full names and the same repository numeric ID; recheck installation access and branch rules; update the one repository input; regenerate base, canonical, sitemap, release links and store links; test every legacy deep link and 404; publish through the unchanged domain. If no stable domain exists, maintain an explicit old static site/link page while possible and accept that old binaries may need manual installation. GitHub project Pages URLs do not automatically follow repository rename. [GitHub rename behavior](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository).

Outbox partitioning uses GitHub numeric user ID and stored destination repository ID; neither locale, login spelling nor public repo name changes it. `<login>/Notes` remains exactly `Notes`. Resolve a changed login using identity, not by silently creating a second repository. Freeze pending shared edits when the destination cannot be verified; only an authorized identity-preserving migration resumes them. Test repo A→B with both a private note and a tag pending: note sync remains independent, unauthorized tag transmission never occurs.

## Release manifest and the Application page

One release manifest records per asset: OS, architecture, ABI, channel, version, source commit, date, bytes, SHA-256, signature status, permanent URL, install/update instructions key and availability reason. The updater-specific JSON is generated from that manifest. Validate URLs by downloading and hashing the actual public asset before publishing download buttons. Artifacts requiring an Actions account or expiring in 14 days are never download links.

Create a draft GitHub Release, attach every required asset and signature, verify the draft against the CI manifest, then publish with repository release immutability enabled. Address files as `https://github.com/{publicRepository.fullName}/releases/download/{tag}/{assetName}`. Generation uses the release API's `browser_download_url` and verifies the expected repository/tag/filename. Promote the stable Pages manifest only after anonymous downloads pass. If a download fails, keep the previous stable manifest and publish a corrected release under a new version. [GitHub release links](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases), [immutable release publication](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases).

The shared renderer generates a real PL/EN Application HTML page with available package/store links, manual-download fallback, changelog and clear update ownership. Unsupported/unsigned/unpublished platforms show their actual status without an active fake button. Linux distinguishes Flatpak from AppImage and musl; Android differs from Alpine `.apk`; iOS distinguishes TestFlight/App Store from restricted Ad Hoc. See [localization requirements](i18n-and-store-listings.md).

Store links have different acceptance evidence from downloadable files. Record
provider, listing ID, release/build number, supported devices, enabled territories,
publication state and test date. Check the public listing from the intended
storefronts, then install or upgrade through that channel on an eligible device.
An HTTP 200 might be a landing page for a closed test, the wrong territory or an
incompatible device. Label a limited rollout or invitation accordingly. Direct
APK, NSIS, musl and AppImage downloads need anonymous byte/hash checks plus the
matching installation result in the platform matrix.

Publish order is tests → reproducible content → required target builds/tests → protected signing → immutable Release assets → verified static manifests → atomic Pages deployment and reviewed store submissions. A missing required platform blocks claiming a complete release; an explicitly optional platform is marked unavailable. Keep previous static artifacts and manifests for a verified rollback, without reverting private notes or their Outbox. This plan does not run any of those publication steps.
