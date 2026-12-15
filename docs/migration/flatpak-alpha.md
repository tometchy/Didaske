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

The existing single Pages workflow and reusable Pages verification build both native architectures, signs commits and summary, tests install and update through HTTP, then appends the candidate to the previously verified website archive. Public verification installs both architectures on native runners. Existing GitHub Releases and their version calculation are unchanged: master uses the Verify reader and corpus push run number. Production signing is limited to the master publication and requires the stable key. PR builds use disposable GPG keys. The previous deployed signed repository is the durable state; a failed deployment leaves that state untouched. Latest refs only are retained (depth 0), no static deltas, older standalone releases remain in Releases. Before a successful production deployment, stale master builds are rejected. The original 800 MB site budget remains in force; combined served bytes must be at most 950 MB (GitHub Pages hard limit 1 GB). If CI exceeds it, do not bypass the check; revisit corpus deduplication or hosting architecture. No other Pages workflow or DNS changes.

The synthetic first-run upgrade tests distinct signed commits and sandbox data persistence; after activation it uses the real preceding public build. Real IndexedDB Notes recovery and physical device validation remain separate required evidence. The hosted checks do not prove Pixel hardware rendering.

References: [Flatpak repository hosting](https://docs.flatpak.org/en/latest/hosting-a-repository.html), [command reference](https://docs.flatpak.org/en/latest/flatpak-command-reference.html), [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [Alpine Flatpak setup](https://flathub.org/en/setup/Alpine).
