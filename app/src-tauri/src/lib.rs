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
    let mut hash = Sha256::new();
    io::copy(&mut file, &mut hash)?;
    Ok(format!("{:x}", hash.finalize()) == manifest.sha256)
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
            let count: u64 =
                db.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0))?;
            if count == 0 {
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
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
            github::github_list_notes,
            github::github_get_note,
            github::github_put_note,
            github::tags::github_tag_access,
            github::tags::github_get_tag,
            github::tags::github_find_tag_submission,
            github::tags::github_list_tag_submissions,
            github::tags::github_put_tag
        ])
        .run(tauri::generate_context!())
        .expect("Start the Didaske reader");
}
