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
| Linux ARM64, musl | postmarketOS preview bundle with a user-local launcher from [Build postmarketOS ARM64 preview](https://github.com/tometchy/Didaske/actions/workflows/postmarketos.yml) |
| Windows x86‑64 and ARM64 | Bare `.exe` for both architectures and a development NSIS installer for x86‑64 from [Verify installed reader](https://github.com/tometchy/Didaske/actions/workflows/native.yml) |
| Android and iOS | Debug APK and AAB for Android ARM64, and an iPhone Simulator app, from [Verify mobile development packages](https://github.com/tometchy/Didaske/actions/workflows/mobile.yml) |
| Web | Verified Pages artifact from [Build Didaske Pages](https://github.com/tometchy/Didaske/actions/workflows/pages.yml) |

The bare files run without an installer. Linux requires GTK 3 and WebKitGTK 4.1 for the matching libc. Windows requires WebView2. Enable the Linux executable bit after extracting the Actions ZIP. The postmarketOS preview includes `install-user.sh`, which registers its executable, desktop entry and icons for the current user; run it with `sh ./install-user.sh` after extraction. The [release guide](docs/migration/releases.md#development-build-artifacts) documents the preview and publication paths.

## Run the Linux reader

From the repository root on x86-64 Linux, run these commands to rebuild the local test executable. Install Node 24+, Python 3.11+ with SQLite FTS5, Rust and the [Tauri 2 Linux prerequisites](https://v2.tauri.app/start/prerequisites/#linux) first. On Debian, Ubuntu and Linux Mint, those system packages include GTK 3 and WebKitGTK 4.1 development libraries.

```sh
npm --prefix app ci &&
  (cd app && CARGO_TARGET_DIR="$PWD/src-tauri/target" npm run tauri -- build --no-bundle) &&
  app/src-tauri/target/release/didaske --self-test &&
  install -D -m 755 app/src-tauri/target/release/didaske build/native/didaske
```

The build uses the host architecture, regenerates both embedded databases, and builds the native frontend. Once dependencies are installed, repeat the build, self-test and install commands after changing the checkout. Launch the development executable with `./build/native/didaske`.

Didaske opens in **Bible**, with books grouped by testament and the translation picker at the top. Select a book to see its chapters. Open **Literature** to choose Ignatius of Antioch or Philo of Alexandria. A work opens its chapter list, and the edition picker switches between Greek and English on the list or while reading. Didaske remembers your Bible translation and the edition you select for each work in the current app or browser profile. Edition sources and coverage are documented in the [Ignatius source notes](input-raw/ignatius/README.md) and [Philo inventory](input-raw/philo/README.md).

Start a search from the header anywhere in the reader. Choose a Bible translation, book, collection or text language from the suggestions. When the search field is idle, filters that do not fit are summarized by a count; focus the field to see all filters in a dropdown that does not change the height of the search bar, on any screen size. For example, `translation:UBG book:J lang:pl ("życie wieczne" OR świat) AND Jezus` searches Polish text in that translation of John. Put phrases in quotes, group expressions with parentheses, and use `NOT` between terms to exclude a match.

Use **+ New tab** below the navigation bar to open another copy of the current page. Each tab remembers its reading position, **Continuous reading** setting and its own magnifier placement and size. The installed reader restores the last active tab and all open tabs when restarted; browser tabs keep independent session state. Continuous reading loads all available chapters of a Bible book in order. The navigation and tab bar remain outside the scrolling workspace.

Select a verse number to mark it or remove the mark. **Copy Markdown** collects the marked verses across tabs, books and translations, with a link to the start of each consecutive range. Use the arrows beside a number to compare translations.

A comparison, footnote or word replaces the current detail at the bottom of the tab. The toolbar below the detail has controls to open its full page, move it to another edge, undock or close it, and enlarge or shrink it. Click outside a floating dialog or press Escape to dismiss it. The next detail uses the same placement.

The earlier GNOME 51 development Flatpak is available locally at `build/native/Didaske.flatpak`. Install and open it with:

```sh
flatpak install --user ./build/native/Didaske.flatpak
flatpak run --branch=dev com.didaske.Didaske.Dev
```

Use `./build/native/didaske --self-test` to check both embedded databases. The executable uses the system GTK 3 and WebKitGTK 4.1 runtime. Local packages and build products live under the ignored `build/` directory.

## Architecture

Didaske builds its public library ahead of time. A reader opening John 3:16 on the web can follow a printed marker to a complete HTML note with JavaScript disabled. In the interactive reader, the same link opens a detail below the passage by default. The installed app renders that passage from its bundled SQLite databases, even on first launch without a network connection.

```mermaid
flowchart TD
    sources["Edition sources and public tag Markdown"] --> build["Python corpus builders"]
    build --> db["Core and literature SQLite snapshots with search indexes"]
    db --> site["Static site generator"]
    views["Shared reader views, routes and PL/EN text"] --> site
    site --> html["Public HTML, assets and compressed databases"]
    html --> web["Browser reader"]
    views --> web
    web --> worker["SQLite WASM worker and browser cache"]
    db --> native["Tauri package with embedded databases"]
    views --> native
    native --> rust["Rust bridge and local SQLite"]
    native --> drafts["Pending edits in IndexedDB"]
    drafts --> sync["Notes and tag synchronization"]
    sync --> github["GitHub via the native bridge"]
```

| Component | Responsibility |
| --- | --- |
| [Corpus builders](data/build/) | Import Bible text, footnote associations, Greek grammar, dictionary entries and public tags into the core snapshot. The literature builder uses an [edition catalog](data/build/literature-catalog.json) to index authors, works, divisions and edition-specific notes. The core retains legacy Ignatius references. The Bible source registry still lives in Python. |
| [Shared reader](app/src/) | Routes identify a passage or detail, views request data by query name, and the PL/EN catalogs supply interface text independently of the edition language. Bible, Literature and search share the reader shell. The [application configuration](app/src/app-config.json) supplies the public origin. |
| [Static generator](app/scripts/static.js) and [browser worker](app/src/browser-db-worker.js) | The generator runs the views over local SQLite to produce linkable HTML at build time. For interactive queries such as full-text search, the worker verifies the downloaded snapshot against its manifest and queries it using SQLite WASM. It can reuse a verified browser file-system copy or load the database in memory. |
| [Installed reader](app/src-tauri/src/lib.rs) | The WebView calls the Rust bridge for named, read-only queries over the bundled data. Rust and the web build share the [core](app/src/queries.json) and [literature](app/src/literature-queries.json) query definitions. Platform packaging and desktop updates sit outside the shared views. |
| [Local edits](app/src/outbox.js) and [GitHub integration](app/src-tauri/src/github.rs) | In a configured native app, pending drafts survive in IndexedDB. Notes sync to the reader's private GitHub repository. Shared tag changes go to the public repository, directly or through review, and enter the public library on a subsequent build. The public website is read-only. |

The current build ships both public snapshots. Additional editions, hosting capacity and distribution rights have separate design and release gates. [Library growth design](docs/migration/pages-library-design.md) · [Migration roadmap](docs/migration/migration-roadmap.md)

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

GitHub Actions is authoritative for technical PR readiness. Every PR runs the [complete verification workflow](.github/workflows/pr-verification.yml), including the seven verification groups described in the [CI audit](docs/migration/ci-audit.md). Require the actual successful `PR verification complete` check for the latest integrated PR revision and review applicable visual/manual gates. Agents open Draft PRs and mark them Ready for review only when these requirements pass. The following equivalent local commands are optional for development or diagnosis, not a second merge gate.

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

### Develop a reader feature with ATDD

Start with a reader-visible example before changing the implementation. For a printed footnote, specify the passage, the marker the reader sees and the explanation it opens. The [John examples](tests/fixtures/tnp-notes.cjs) distinguish two different notes in 3:16 from two references to one note in 1:42. The [reader DSL](tests/dsl/reader.cjs) expresses that rule once. The [browser driver](tests/drivers/browser.cjs) follows the links on the built site, through the detail panel or with JavaScript disabled. Run the example locally or in a Draft PR, observe the failure for the intended reason, implement the behavior and verify the complete hosted checks. [Review findings and test boundaries](docs/migration/testing-and-ci.md#current-didaske-acceptance-suite)

In Codex, invoke `$msec-atdd` in Didaske. The project skill reads the current upstream command each time. Claude Code uses the project marketplace setting for `msec@cd-training` with automatic updates enabled. Run `/msec:atdd-review tests/` there for the corresponding review. Both clients use the CD.Training content server, which requires a browser sign-in. These tools are for development and are independent of the application build. [Upstream plugin and sign-in instructions](https://github.com/cd-training-courses/claude-skills)

## Edit shared tags

In a configured native build, sign in to GitHub on the Application page, then open Tags. Select an existing tag or create one. The editor can add a Bible verse or a section of Ignatius, or revise the full Markdown file including its description and ranges. Save the draft on the device before sending it. Didaske checks the public repository and current access before each write. If the branch requires review, submit the draft as a pull request. A draft survives a denied write and can be exported.

Accepted changes become visible in the public reader when the matching snapshot is built and published. Every push to `master` builds and verifies the complete static site. The current verified revision deploys automatically through the protected `github-pages` environment. [GitHub App setup](app/src-tauri/README.md#optional-github-app-configuration)

## Project status and sources

Read the [development ADRs](docs/adr/README.md) for decisions and historical verification evidence; consult current issues, PRs and applicable release gates for active work. The [roadmap](docs/migration/migration-roadmap.md) records the complete migration and cutover criteria. Public web reading is anonymous and read-only. Native GitHub sign-in requires registration of a GitHub App and a configured build.

Didaske's own application code is licensed under GNU GPL v3 only (see [LICENSE](LICENSE)). Third-party Bible translations, literature, dictionaries, annotations, editorial materials and their derived data retain their own rights and terms; they are not relicensed under the GPL by inclusion in this repository or an application bundle. See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for the scope, attribution, source-specific terms and fork/redistribution guidance, and the [redistribution matrix](docs/migration/repository-audit.md) for outstanding channel-specific gates.

