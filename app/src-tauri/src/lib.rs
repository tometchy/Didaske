mod github;
mod updates;
use flate2::read::GzDecoder;
use fs2::FileExt;
use rusqlite::{params_from_iter, types::Value as SqlValue, Connection, OpenFlags};
use serde::Deserialize;
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeMap,
    fs::{self, File, OpenOptions},
    io::{self, Read},
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
};
use tauri::Manager;
use tempfile::NamedTempFile;

type Failure = Box<dyn std::error::Error + Send + Sync>;

struct Bundle {
    name: &'static str,
    bytes: &'static [u8],
    manifest: &'static str,
    queries: &'static str,
    allowlist: OnceLock<BTreeMap<String, String>>,
}

impl Bundle {
    fn statements(&self) -> &BTreeMap<String, String> {
        self.allowlist.get_or_init(|| {
            serde_json::from_str(self.queries).expect("Invalid built-in query definitions")
        })
    }
}

static CORE: Bundle = Bundle {
    name: "core",
    bytes: include_bytes!(concat!(env!("OUT_DIR"), "/content.sqlite3.gz")),
    manifest: include_str!("../../../build/manifest.json"),
    queries: include_str!("../../src/queries.json"),
    allowlist: OnceLock::new(),
};
static LITERATURE: Bundle = Bundle {
    name: "literature",
    bytes: include_bytes!(concat!(env!("OUT_DIR"), "/literature.sqlite3.gz")),
    manifest: include_str!("../../../build/literature-manifest.json"),
    queries: include_str!("../../src/literature-queries.json"),
    allowlist: OnceLock::new(),
};

fn resolve_query(name: &str) -> Result<(&'static Bundle, &'static str), Failure> {
    for bundle in [&CORE, &LITERATURE] {
        if let Some(sql) = bundle.statements().get(name) {
            return Ok((bundle, sql.as_str()));
        }
    }
    Err("Unknown public query".into())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    sha256: String,
    bytes: u64,
    schema_version: u32,
}

fn matches_manifest(path: &Path, manifest: &Manifest) -> Result<bool, Failure> {
    let mut file = match File::open(path) {
        Ok(file) => file,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(false),
        Err(e) => return Err(e.into()),
    };
    if file.metadata()?.len() != manifest.bytes {
        return Ok(false);
    }
    let digest = sha256_reader(&mut file)?;
    Ok(digest == manifest.sha256)
}

// sha2 0.11 no longer provides std::io::Write or LowerHex for its digest.
// Read explicit chunks and encode the bytes; this also works with sha2 0.10.
fn sha256_reader(mut reader: impl Read) -> io::Result<String> {
    let mut hash = Sha256::new();
    let mut buffer = [0u8; 8192];
    loop {
        match reader.read(&mut buffer) {
            Ok(0) => break,
            Ok(n) => hash.update(&buffer[..n]),
            Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
            Err(e) => return Err(e),
        }
    }
    Ok(hex_digest(&hash.finalize()[..]))
}

fn hex_digest(bytes: &[u8]) -> String {
    use std::fmt::Write;
    let mut result = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        write!(&mut result, "{byte:02x}").expect("Writing to String cannot fail");
    }
    result
}

#[cfg(test)]
mod digest_tests {
    use super::{hex_digest, sha256_reader};

    #[test]
    fn encodes_lowercase_with_leading_zeroes() {
        assert_eq!(hex_digest(&[0, 1, 0xab, 0xff]), "0001abff");
    }

    #[test]
    fn known_sha256_vector() {
        assert_eq!(
            sha256_reader(&b"abc"[..]).unwrap(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }
}

fn open_snapshot(path: &Path) -> Result<Connection, Failure> {
    let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    db.execute_batch("PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;")?;
    Ok(db)
}

fn validate_schema(path: &Path, manifest: &Manifest) -> Result<(), Failure> {
    let db = open_snapshot(path)?;
    let schema: u32 = db.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if schema != 1 || schema != manifest.schema_version {
        return Err("Unsupported public snapshot schema".into());
    }
    let result: String = db.query_row("PRAGMA quick_check", [], |row| row.get(0))?;
    if result != "ok" {
        return Err("The public snapshot failed SQLite integrity validation".into());
    }
    Ok(())
}

/// Each binary opens the immutable file corresponding to its own embedded digest.
/// The OS releases the installation lock if a process is interrupted.
fn materialize(directory: &Path, bundle: &Bundle) -> Result<PathBuf, Failure> {
    let manifest: Manifest = serde_json::from_str(bundle.manifest)?;
    if manifest.sha256.len() != 64 || !manifest.sha256.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("Invalid public snapshot digest".into());
    }
    fs::create_dir_all(directory)?;
    let lock = OpenOptions::new()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(directory.join("install.lock"))?;
    lock.lock_exclusive()?;
    let path = directory.join(format!("{}.sqlite3", manifest.sha256));
    if !matches_manifest(&path, &manifest)? {
        let mut staging = NamedTempFile::new_in(directory)?;
        let written = io::copy(
            &mut GzDecoder::new(bundle.bytes).take(manifest.bytes + 1),
            &mut staging,
        )?;
        if written != manifest.bytes || !matches_manifest(staging.path(), &manifest)? {
            return Err("Bundled public snapshot digest or size mismatch".into());
        }
        validate_schema(staging.path(), &manifest)?;
        staging.as_file().sync_all()?;
        staging.persist(&path)?;
    }
    Ok(path)
}

fn query(path: &Path, sql: &str, params: Vec<Value>) -> Result<Vec<Value>, Failure> {
    if params.len() > 32 {
        return Err("Too many public query parameters".into());
    }
    let params = params
        .into_iter()
        .map(|value| match value {
            Value::Null => Ok(SqlValue::Null),
            Value::String(s) if s.len() <= 4096 => Ok(SqlValue::Text(s)),
            Value::Number(n) if n.is_i64() => Ok(SqlValue::Integer(n.as_i64().unwrap())),
            _ => Err("Invalid public query parameter"),
        })
        .collect::<Result<Vec<_>, _>>()?;
    let db = open_snapshot(path)?;
    let mut stmt = db.prepare(sql)?;
    if !stmt.readonly() {
        return Err("Public queries must be read-only".into());
    }
    let columns: Vec<String> = stmt.column_names().into_iter().map(str::to_owned).collect();
    let mut rows = stmt.query(params_from_iter(params))?;
    let mut output = Vec::new();
    while let Some(row) = rows.next()? {
        if output.len() >= 8192 {
            return Err("Public query exceeded the result limit".into());
        }
        let mut item = Map::new();
        for (i, name) in columns.iter().enumerate() {
            let value = match row.get(i)? {
                SqlValue::Null => Value::Null,
                SqlValue::Integer(n) => Value::from(n),
                SqlValue::Real(n) => Value::from(n),
                SqlValue::Text(s) => Value::from(s),
                SqlValue::Blob(_) => {
                    return Err("Binary values are unsupported in public queries".into())
                }
            };
            item.insert(name.clone(), value);
        }
        output.push(Value::Object(item));
    }
    Ok(output)
}

type InstalledPaths = Mutex<BTreeMap<&'static str, PathBuf>>;

fn snapshot_path(app: &tauri::AppHandle, bundle: &Bundle) -> Result<PathBuf, Failure> {
    let state = app.state::<InstalledPaths>();
    let mut paths = state
        .lock()
        .map_err(|_| "Snapshot initialization was interrupted")?;
    if let Some(path) = paths.get(bundle.name) {
        return Ok(path.clone());
    }
    let path = materialize(&app.path().app_data_dir()?.join("public"), bundle)?;
    paths.insert(bundle.name, path.clone());
    Ok(path)
}

#[tauri::command]
async fn read_public(
    app: tauri::AppHandle,
    name: String,
    params: Vec<Value>,
) -> Result<Vec<Value>, String> {
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<Value>, Failure> {
        let (bundle, sql) = resolve_query(&name)?;
        let path = snapshot_path(&app, bundle)?;
        query(&path, sql, params)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

pub fn self_test() -> Result<(), Failure> {
    let scratch = tempfile::tempdir()?;
    if resolve_query("unknown public query").is_ok() {
        return Err("Unknown query was accepted".into());
    }
    for bundle in [&CORE, &LITERATURE] {
        let path = materialize(scratch.path(), bundle)?;
        {
            let db = open_snapshot(&path)?;
            let table = if bundle.name == "core" {
                "verses"
            } else {
                "passages"
            };
            let count: i64 =
                db.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0))?;
            if count <= 0 {
                return Err(format!("The bundled database contains no {table}").into());
            }
            for (name, sql) in bundle.statements() {
                if !db.prepare(sql)?.readonly() {
                    return Err(format!("Writable query: {name}").into());
                }
            }
            println!(
                "Verified {count} {table} and {} named queries.",
                bundle.statements().len()
            );
        }
        // Verify that a same-size corruption is repaired before this generation opens.
        use std::io::Write;
        OpenOptions::new()
            .write(true)
            .open(&path)?
            .write_all(b"corrupt")?;
        let repaired = materialize(scratch.path(), bundle)?;
        validate_schema(&repaired, &serde_json::from_str(bundle.manifest)?)?;
    }
    Ok(())
}

pub fn standalone_self_test() -> Result<(), Failure> {
    if updates::desktop_update_channel() {
        return self_test();
    }
    Err("No standalone update channel for this package".into())
}

// Phosh provides its own system navigation and overview. Desktop GTK windows
// still need their title bar for moving, resizing and closing the application.
#[cfg(target_os = "linux")]
fn is_phosh_session(current_desktop: Option<&str>, session_desktop: Option<&str>) -> bool {
    current_desktop
        .into_iter()
        .chain(session_desktop)
        .flat_map(|desktop| desktop.split(':'))
        .any(|desktop| desktop.trim().eq_ignore_ascii_case("phosh"))
}

// GTK 3 derives xdg_toplevel.app_id from GLib's program name. The GTK
// application ID configured by Tauri is separate and is not sufficient for
// shells (including Phosh) that use the xdg-shell identity.
#[cfg(target_os = "linux")]
fn configure_wayland_window_identity(identifier: &str) {
    glib::set_prgname(Some(identifier));
}

#[cfg(all(test, target_os = "linux"))]
mod window_decoration_tests {
    use super::{configure_wayland_window_identity, is_phosh_session};

    #[test]
    fn wayland_program_name_matches_the_packaged_desktop_id() {
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let identifier = config["identifier"].as_str().unwrap();
        let previous = glib::prgname();
        configure_wayland_window_identity(identifier);
        let actual = glib::prgname();
        glib::set_prgname(previous.as_ref().map(|name| name.as_str()));
        assert_eq!(actual.as_ref().map(|name| name.as_str()), Some(identifier));
    }

    #[test]
    fn phosh_sessions_use_mobile_window_chrome() {
        assert!(is_phosh_session(Some("GNOME:Phosh"), None));
        assert!(is_phosh_session(Some("Phosh:GNOME"), None));
        assert!(is_phosh_session(None, Some("phosh")));
        assert!(is_phosh_session(Some(""), Some("phosh")));
    }

    #[test]
    fn desktop_and_unknown_sessions_keep_window_decorations() {
        for desktop in ["GNOME", "X-Cinnamon", "XFCE", "KDE", "not-phosh", ""] {
            assert!(!is_phosh_session(Some(desktop), None));
        }
        assert!(!is_phosh_session(None, None));
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();
    #[cfg(target_os = "linux")]
    let context = {
        let mut context = context;
        let desktop = std::env::var("XDG_CURRENT_DESKTOP").ok();
        let session = std::env::var("XDG_SESSION_DESKTOP").ok();
        let phosh = is_phosh_session(desktop.as_deref(), session.as_deref());
        // Set the name before Tauri initializes GTK or maps any window.
        // Leave existing native X11 desktop sessions unchanged.
        if phosh
            || std::env::var_os("WAYLAND_DISPLAY").is_some()
            || std::env::var_os("WAYLAND_SOCKET").is_some()
            || std::env::var("XDG_SESSION_TYPE").ok().as_deref() == Some("wayland")
        {
            configure_wayland_window_identity(&context.config().identifier);
        }
        if phosh {
            // Configure before creating the window, without entering fullscreen.
            for window in &mut context.config_mut().app.windows {
                if window.label == "main" {
                    window.decorations = false;
                }
            }
        }
        context
    };
    let builder = tauri::Builder::default();
    #[cfg(all(feature = "standalone-updates", any(target_os = "linux", target_os = "windows")))]
    let builder = updates::standalone::configure(builder);
    builder
        .plugin(tauri_plugin_opener::init())
        .manage(github::GitHub::new())
        .manage(InstalledPaths::default())
        .invoke_handler(tauri::generate_handler![
            read_public,
            updates::desktop_update_channel,
            updates::check_desktop_update,
            updates::install_desktop_update,
            github::github_status,
            github::github_start,
            github::github_poll,
            github::github_logout,
            github::github_notes,
            github::github_open_installation,
            github::github_list_notes,
            github::github_get_note,
            github::github_note_history,
            github::github_note_search_page,
            github::github_put_note,
            github::tags::github_tag_access,
            github::tags::github_get_tag,
            github::tags::github_find_tag_submission,
            github::tags::github_list_tag_submissions,
            github::tags::github_put_tag
        ])
        .run(context)
        .expect("Start the Didaske reader");
}
