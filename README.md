# Didaske

Didaske is a Polish and English reader for the Bible and ancient literature, built with Tauri 2, JavaScript and SQLite. The installed app bundles its texts and reads offline. The same views generate directly addressable HTML for the public website.

## Downloads

| Package | Latest download | Updates |
| --- | --- | --- |
| Linux ARM64 | [AppImage](https://github.com/tometchy/Didaske/releases/latest/download/Didaske-linux-aarch64.AppImage) | In Didaske |
| Linux x86‑64 | [AppImage](https://github.com/tometchy/Didaske/releases/latest/download/Didaske-linux-x86_64.AppImage) | In Didaske |
| Windows x86‑64 | [NSIS installer (.exe)](https://github.com/tometchy/Didaske/releases/latest/download/Didaske-windows-x86_64-setup.exe) | In Didaske |
| Linux Flatpak | Flathub publication pending | Flatpak |

The download links become live with the first [signed desktop release](https://github.com/tometchy/Didaske/releases). For an AppImage, make the downloaded file executable and run it from a writable location. On ARM64 postmarketOS, the AppImage needs an ARM64 glibc environment. See the [postmarketOS test procedure](docs/migration/releases.md#testing-the-arm64-appimage-on-postmarketos).

Open **Application** → **Check for updates** to check immediately. Didaske also checks when opened and periodically while running. An available version offers **Install and restart**.

### Test a specific build

After the first desktop release, its optional bare executables will also be available as individual downloads for [Linux x86‑64](https://github.com/tometchy/Didaske/releases/latest/download/Didaske-linux-x86_64-preview), [Linux ARM64](https://github.com/tometchy/Didaske/releases/latest/download/Didaske-linux-aarch64-preview), [Windows x86‑64](https://github.com/tometchy/Didaske/releases/latest/download/Didaske-windows-x86_64-preview.exe) and [Windows ARM64](https://github.com/tometchy/Didaske/releases/latest/download/Didaske-windows-aarch64-preview.exe). Choose an older tag in [Releases](https://github.com/tometchy/Didaske/releases) to run that version.

Open the successful run for the commit you want, then download its artifact from **Artifacts**. GitHub requires sign-in for these downloads. Development artifacts stay available for seven days.

| Target | Build artifacts |
| --- | --- |
| Linux x86‑64 and ARM64, glibc | Bare executable, development AppImage and Flatpak from [Verify installed reader](https://github.com/tometchy/Didaske/actions/workflows/native.yml) |
| Linux ARM64, musl | Bare executable from [Build postmarketOS ARM64 preview](https://github.com/tometchy/Didaske/actions/workflows/postmarketos.yml) |
| Windows x86‑64 and ARM64 | Bare `.exe` for both architectures and a development NSIS installer for x86‑64 from [Verify installed reader](https://github.com/tometchy/Didaske/actions/workflows/native.yml) |
| Android and iOS | Debug APK and AAB for Android ARM64, and an iPhone Simulator app, from [Verify mobile development packages](https://github.com/tometchy/Didaske/actions/workflows/mobile.yml) |
| Web | Verified `didaske-www` site archive from [Build Didaske Pages](https://github.com/tometchy/Didaske/actions/workflows/pages.yml) |

The bare files run without an installer. Linux requires GTK 3 and WebKitGTK 4.1 for the matching libc. Windows requires WebView2. Enable the Linux executable bit after extracting the Actions ZIP. The [release guide](docs/migration/releases.md#development-build-artifacts) documents the preview and publication paths.

## Run the Linux reader

On the migration laptop, launch the locally built executable from this checkout:

```sh
./build/native/didaske
```

Didaske opens in **Bible**, with books grouped by testament and the translation picker at the top. Select a book to see its chapters. Open **Literature** to choose Ignatius of Antioch or Philo of Alexandria. A work opens its chapter list, and the edition picker switches between Greek and English on the list or while reading. Didaske remembers your Bible translation and the edition you select for each work in the current app or browser profile. Edition sources and coverage are documented in the [Ignatius source notes](input-raw/ignatius/README.md) and [Philo inventory](input-raw/philo/README.md).

Start a search from the header anywhere in the reader. Choose a Bible translation, book, collection or text language from the suggestions. For example, `translation:UBG book:J lang:pl ("życie wieczne" OR świat) AND Jezus` searches Polish text in that translation of John. Put phrases in quotes, group expressions with parentheses, and use `NOT` between terms to exclude a match.

The earlier GNOME 51 development Flatpak is available locally at `build/native/Didaske.flatpak`. Install and open it with:

```sh
flatpak install --user ./build/native/Didaske.flatpak
flatpak run --branch=dev com.didaske.Didaske.Dev
```

Use `./build/native/didaske --self-test` to check both embedded databases. The executable uses the system GTK 3 and WebKitGTK 4.1 runtime. Local packages and build products live under the ignored `build/` directory.

## Build from source

Use Node 24+, Python 3.11+ with SQLite FTS5, a Rust toolchain compatible with Cargo.lock, and the Tauri 2 development prerequisites for your OS. Run from the repository root:

```sh
npm --prefix app ci
(cd app && npm run tauri -- build --no-bundle)
```

The Tauri preparation step rebuilds the snapshot and native frontend. On Linux the built executable is normally `app/src-tauri/target/release/didaske`.

For a browser preview including static sample pages and the full searchable SQLite database:

```sh
python3 data/build/snapshot.py
npm --prefix app run build
python3 -m http.server --bind 127.0.0.1 --directory app/dist 8000
```

Open `http://127.0.0.1:8000/pl/` or `http://127.0.0.1:8000/en/`. The sample includes John 1–4. The full local Pages build is `npm --prefix app run build:pages:preview` and writes to `app/dist-preview/`. To produce the complete site as one local archive, use `npm --prefix app run build:pages:tar` and verify its contents with `python3 app/scripts/check-pages.py --tar`. [Site measurements](docs/migration/pages-measurement.md) document page coverage and the hosting budget.

## Verify a checkout

```sh
bash scripts/setup-visual-tests.sh --with-deps
python3 -m unittest discover -s tests
python3 data/build/snapshot.py
python3 tests/data/check-content-integrity.py
node --test tests/data/integrity.test.mjs
npm --prefix app test
env -u KDJ_VISUAL_BASE_URL bash scripts/test-screenshots.sh
```

The screenshot runner builds the current sources, serves them at an isolated loopback address and tests Polish/English desktop and mobile views. Open `screenshots/report/index.html` for results. The [corpus verification guide](tests/data/README.md) describes checks against the independent source archive.

## Edit shared tags

In a configured native build, sign in to GitHub on the Application page, then open Tags. Select an existing tag or create one. The editor can add a Bible verse or a section of Ignatius, or revise the full Markdown file including its description and ranges. Save the draft on the device before sending it. Didaske checks the public repository and current access before each write. If the branch requires review, submit the draft as a pull request. A draft survives a denied write and can be exported.

Accepted changes become visible in the public reader when the matching snapshot is built and published. GitHub Actions verifies merged changes under `tags/*.md`. After the publication handover, the owner can enable deployment on tag changes with the repository Actions variable `DIDASKE_PUBLISH_TAGS=true`. The Pages environment and its approval rules still apply. [GitHub App setup](app/src-tauri/README.md#optional-github-app-configuration)

## Project status and sources

Read the [implementation checkpoint](docs/migration/progress.md) for verified behavior and remaining release gates. The [roadmap](docs/migration/migration-roadmap.md) records the complete migration and cutover criteria. Public web reading is anonymous and read-only. Native GitHub sign-in requires registration of a GitHub App and a configured build.

The transferred texts retain their original notices. Application code is licensed under the root [LICENSE](LICENSE). Source and channel-specific conditions are recorded in the [redistribution matrix](docs/migration/repository-audit.md).
