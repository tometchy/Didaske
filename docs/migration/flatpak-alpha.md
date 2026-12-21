# Didaske ALPHA — private testing channel (publicly readable)

No Flathub submission. Flathub supplies only GNOME Platform/SDK 51. The stable identity is the existing `com.didaske.Didaske.Dev`, distribution branch `alpha`. The app uses Flatpak updates rather than the standalone updater. This channel is intended for the owner's testing; it is not a production store listing.

## One-time maintainer setup (before merge or before manually publishing)

Generate a dedicated signing key on a trusted Linux machine. Keep an offline backup; never paste private keys into a chat or commit them. The unencrypted export is intended only for the protected GitHub Actions environment.

```bash
umask 077
export GNUPGHOME="$(mktemp -d)"
gpg --batch --pinentry-mode loopback --passphrase '' --quick-generate-key 'Didaske Flatpak ALPHA' rsa3072 sign 0
fingerprint=$(gpg --batch --with-colons --list-secret-keys | awk -F: '$1=="fpr"{print $10;exit}')
gpg --batch --export-secret-keys "$fingerprint" > didaske-flatpak-private.gpg
printf '%s\n' "$fingerprint"
base64 -w0 didaske-flatpak-private.gpg | gh secret set DIDASKE_FLATPAK_GPG_KEY_BASE64 --repo tometchy/Didaske --env github-pages
gh variable set DIDASKE_FLATPAK_GPG_FINGERPRINT --repo tometchy/Didaske --body "$fingerprint"
```

Restrict the existing `github-pages` environment to master. Keep the key stable and back it up securely before deleting the temporary GPG home/export. Do not configure production secrets in the repository-level or rehearsal environment. Master publication automatically requires the signing secret. The fingerprint variable is recommended as an extra pin but optional: the signing job accepts exactly one primary key from the secret, and verifies the preceding public repository with that same key. If the merge was already done, run Build Didaske Pages on master with publish=true. Never disable verification to work around signing failures. Missing or incorrect signing configuration fails publication rather than replacing an existing signed repository or publishing an unsigned one.

## Pixel 3a XL (postmarketOS) — instalacja jednorazowa

```sh
flatpak --version || doas apk add flatpak
flatpak remote-add --user --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo
flatpak remote-add --user --if-not-exists didaske https://didaske.com/flatpak/didaske.flatpakrepo
flatpak install --user didaske com.didaske.Didaske.Dev//alpha
flatpak run --branch=alpha com.didaske.Didaske.Dev
```

Użyj polecenia `sudo apk add flatpak` zamiast doas, jeśli urządzenie używa sudo. Flatpak instaluje glibc runtime niezależnie od musl hosta. Po instalacji aplikacja powinna pojawić się w menu jako Didaske ALPHA; jeśli nie, wyloguj się i zaloguj. Sprawdź działanie Waylanda, dotyku, klawiatury ekranowej, otwierania linków i czytania bez internetu. Nie zmieniaj uprawnień sandboxa bez diagnostyki.

Kolejne aktualizacje (bez reinstalacji):
```sh
flatpak remote-ls --user --updates
flatpak update --user com.didaske.Didaske.Dev//alpha
flatpak info --user com.didaske.Didaske.Dev//alpha
```

Jeśli wersja dev była już zainstalowana, zainstaluj alpha obok niej, wybierz `flatpak make-current --user com.didaske.Didaske.Dev alpha`, sprawdź dane i nie usuwaj danych aplikacji. Jeśli istnieje profil standalone, nie zakładaj automatycznej migracji z innego sandboxa. Użyj udokumentowanego eksportu/importu danych.

Diagnostyka: `flatpak run --verbose --branch=alpha com.didaske.Didaske.Dev`, `flatpak run --branch=alpha com.didaske.Didaske.Dev --self-test`. Jeśli widzisz pusty ekran, jednorazowo porównaj `flatpak run --env=WEBKIT_DISABLE_DMABUF_RENDERER=1 --branch=alpha com.didaske.Didaske.Dev`. Nie ustawiaj obejścia bez potwierdzenia. Menedżer oprogramowania z obsługą Flatpak może proponować aktualizacje, ale automatyczne instalowanie zależy od środowiska graficznego i usług postmarketOS. Publikacja po merge nie oznacza automatycznej instalacji na urządzeniu.

## Ubuntu and Linux Mint

Install `sudo apt install flatpak` if missing, then use the same user remote, install, run and update commands. The native architecture is selected automatically.

## Publication design and limits

The reusable Pages verification still builds both native architectures, signs commits and summary with the original GPG key, and tests install/update and profile persistence through HTTP. The source version remains the Verify reader and corpus master push run number. Each verified master build publishes its complete signed OSTree repository as `flatpak-repo.tar.gz` in a dedicated prerelease (`flatpak-alpha-<run-id>-<attempt>`), without changing the latest standalone desktop release. GitHub Actions dispatches the [Didaske-Flatpak](https://github.com/tometchy/Didaske-Flatpak) workflow, which validates the archive, the established key, signed version and both refs and deploys a separate Pages site. The main deployment proceeds only after the new public origin serves the exact candidate's signed metadata. Production archives are distinct from short-lived Actions rehearsal artifacts.

### Completed staged migration (no DNS or device reinstallation)

1. Create the public hosting repository, enable GitHub Actions as its Pages source, and merge its publisher workflow. The fine-grained PAT needs only Actions: read/write for that repository; store it as `DIDASKE_FLATPAK_PUBLISH_TOKEN` in Didaske's protected `github-pages` environment. Rotate it before expiry. No GPG signing key is shared with the hosting repository.
2. On the first verified master publication, the old install URL still works; its descriptor points at `https://tometchy.github.io/Didaske-Flatpak/repo/`. Existing Flatpak remotes learn the same destination from the signed legacy summary produced with `flatpak build-update-repo --redirect-url`. The original repository remains complete during this observation phase; a client unable to follow the redirect can still download the old URL's objects. New installations retain the same app ID, alpha branch and GPG key.
3. The owner performed the normal update on the physical Pixel on 2026-12-21: the 100.7 MB update completed, the didaske remote automatically changed to `https://tometchy.github.io/Didaske-Flatpak/repo/`, and the owner confirmed normal application operation. No manual remote modification or reinstall was required. The [production public checks](https://github.com/tometchy/Didaske/actions/runs/50846488494) passed on both architectures.
4. After this acceptance, the metadata-only legacy origin is the default in the Pages workflow; no repository variable is required. The legacy site retains its signed summary, index, config, refs, descriptor, version and public key, but excludes the large objects and deltas. The signing job always restores the previous signed version from the new host; an absent/incomplete mirror fails closed. The build summary reports actual served bytes and reclaimed space. Both Pages origins remain independently budget-checked; the original website archive is preserved byte for byte.
5. The split is not a DNS redirect. Continue keeping the legacy signed redirect metadata indefinitely so older installs can migrate. If an emergency requires restoring full legacy files, explicitly set the repository variable `DIDASKE_FLATPAK_SPLIT=false` and dispatch Build Didaske Pages (publish=true) on master. The signing job still restores the verified mirror, not the metadata-only legacy origin. Full restoration is possible only within the unchanged combined Pages budget; remove the variable (or set true) to resume metadata-only publication. Do not change app identity or trust key. Keep the source archive/release and working mirror available.

PRs use disposable keys and rehearse a legacy-to-new HTTP update with the legacy object directory removed. Both old and new repository layouts remain subject to the 950 MB publication budget and the existing WWW build budget. The main site stays at `didaske.com`.
The synthetic first-run upgrade tests distinct signed commits and sandbox data persistence; after activation it uses the real preceding public build. Real IndexedDB Notes recovery and physical device validation remain separate required evidence. The hosted checks do not prove Pixel hardware rendering.

References: [Flatpak repository hosting](https://docs.flatpak.org/en/latest/hosting-a-repository.html), [command reference](https://docs.flatpak.org/en/latest/flatpak-command-reference.html), [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [Alpine Flatpak setup](https://flathub.org/en/setup/Alpine).

