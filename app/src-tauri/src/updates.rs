use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Available {
    current_version: String,
    version: String,
    bytes: u64,
}

#[tauri::command]
pub fn desktop_update_channel() -> bool {
    #[cfg(all(
        feature = "standalone-updates",
        any(target_os = "linux", target_os = "windows")
    ))]
    return standalone::channel().is_some();
    #[cfg(not(all(
        feature = "standalone-updates",
        any(target_os = "linux", target_os = "windows")
    )))]
    false
}

#[tauri::command]
pub async fn check_desktop_update(app: tauri::AppHandle) -> Result<Option<Available>, String> {
    #[cfg(all(
        feature = "standalone-updates",
        any(target_os = "linux", target_os = "windows")
    ))]
    return standalone::check(app).await;
    #[cfg(not(all(
        feature = "standalone-updates",
        any(target_os = "linux", target_os = "windows")
    )))]
    {
        let _ = app;
        Ok(None)
    }
}

#[tauri::command]
pub async fn install_desktop_update(app: tauri::AppHandle, version: String) -> Result<(), String> {
    #[cfg(all(
        feature = "standalone-updates",
        any(target_os = "linux", target_os = "windows")
    ))]
    return standalone::install(app, version).await;
    #[cfg(not(all(
        feature = "standalone-updates",
        any(target_os = "linux", target_os = "windows")
    )))]
    {
        let _ = (app, version);
        Err("Desktop updates are unavailable".into())
    }
}

#[cfg(all(
    feature = "standalone-updates",
    any(target_os = "linux", target_os = "windows")
))]
pub mod standalone {
    use super::Available;
    use base64::{engine::general_purpose::STANDARD, Engine};
    use fs2::FileExt;
    use minisign_verify::{PublicKey, Signature};
    use serde::Deserialize;
    use serde_json::Value;
    use sha2::{Digest, Sha256};
    use std::{fs, path::Path, time::Duration};
    use tauri::{Manager, Wry};
    use tauri_plugin_updater::{Update, UpdaterExt};
    use tokio::sync::Mutex;

    type Result<T> = std::result::Result<T, super::super::Failure>;

    struct Candidate {
        update: Update,
        sha256: String,
        bytes: u64,
    }

    #[derive(Deserialize)]
    struct SignedCatalog {
        catalog: String,
        signature: String,
    }

    #[derive(Deserialize)]
    struct Asset {
        sha256: String,
        bytes: u64,
    }

    pub fn configure(builder: tauri::Builder<Wry>) -> tauri::Builder<Wry> {
        builder
            .plugin(tauri_plugin_updater::Builder::new().build())
            .manage(Mutex::new(None::<Candidate>))
    }

    pub fn channel() -> Option<(&'static str, &'static str)> {
        use tauri::utils::{config::BundleType, platform::bundle_type};
        match (bundle_type()?, std::env::consts::ARCH) {
            (BundleType::AppImage, arch @ ("aarch64" | "x86_64"))
                if std::env::var_os("APPIMAGE").is_some()
                    && !Path::new("/.flatpak-info").exists() =>
            {
                if arch == "aarch64" {
                    Some(("linux-aarch64", "Didaske-linux-aarch64.AppImage"))
                } else {
                    Some(("linux-x86_64", "Didaske-linux-x86_64.AppImage"))
                }
            }
            (BundleType::Nsis, "x86_64") => {
                Some(("windows-x86_64", "Didaske-windows-x86_64-setup.exe"))
            }
            _ => None,
        }
    }

    fn decode_catalog(envelope: &[u8], key: &str) -> Result<Value> {
        let envelope: SignedCatalog = serde_json::from_slice(envelope)?;
        let catalog = STANDARD.decode(envelope.catalog)?;
        let public_key = PublicKey::decode(&String::from_utf8(STANDARD.decode(key)?)?)?;
        let signature =
            Signature::decode(&String::from_utf8(STANDARD.decode(envelope.signature)?)?)?;
        public_key.verify(&catalog, &signature, true)?;
        Ok(serde_json::from_slice(&catalog)?)
    }

    fn restore_release<R: tauri::Runtime>(
        app: &tauri::AppHandle<R>,
        endpoint: url::Url,
        target: &str,
        catalog: Value,
    ) -> Result<Option<Update>> {
        let mut update = app
            .updater_builder()
            .endpoints(vec![endpoint])?
            .target(target)
            .build()?
            .restore_update(catalog)?;
        if let Some(update) = &mut update {
            update.timeout = Some(Duration::from_secs(900));
        }
        Ok(update)
    }

    async fn candidate(app: &tauri::AppHandle) -> Result<Option<Candidate>> {
        let (target, filename) = channel().ok_or("Unsupported update channel")?;
        let config: Value = serde_json::from_str(include_str!("../../src/app-config.json"))?;
        let repo = config["repository"]
            .as_str()
            .ok_or("Missing release repository")?;
        let root = format!("https://github.com/{repo}/releases");
        let endpoint = url::Url::parse(&format!("{root}/latest/download/desktop-update.json"))?;
        let key = app.config().plugins.0["updater"]["pubkey"]
            .as_str()
            .ok_or("Missing desktop signing key")?;
        let mut response = reqwest::Client::builder()
            .timeout(Duration::from_secs(30))
            .build()?
            .get(endpoint.clone())
            .send()
            .await?
            .error_for_status()?;
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await? {
            if bytes.len() + chunk.len() > 64 * 1024 {
                return Err("Update catalog exceeds its size limit".into());
            }
            bytes.extend_from_slice(&chunk);
        }
        let catalog = decode_catalog(&bytes, key)?;
        let asset: Asset = serde_json::from_value(catalog["platforms"][target].clone())?;
        let update = restore_release(app, endpoint, target, catalog)?;
        let Some(update) = update else {
            return Ok(None);
        };
        let expected = format!("{root}/download/v{}/{filename}", update.version);
        if update.download_url.as_str() != expected || asset.bytes == 0 {
            return Err("Unexpected desktop release asset".into());
        }
        Ok(Some(Candidate {
            update,
            sha256: asset.sha256,
            bytes: asset.bytes,
        }))
    }

    pub async fn check(app: tauri::AppHandle) -> std::result::Result<Option<Available>, String> {
        let state = app.state::<Mutex<Option<Candidate>>>();
        let mut checked = state.lock().await;
        *checked = candidate(&app).await.map_err(|error| error.to_string())?;
        Ok(checked.as_ref().map(|candidate| Available {
            current_version: candidate.update.current_version.clone(),
            version: candidate.update.version.clone(),
            bytes: candidate.bytes,
        }))
    }

    pub async fn install(
        app: tauri::AppHandle,
        version: String,
    ) -> std::result::Result<(), String> {
        install_checked(&app, &version)
            .await
            .map_err(|error| error.to_string())
    }

    async fn install_checked(app: &tauri::AppHandle, version: &str) -> Result<()> {
        let state = app.state::<Mutex<Option<Candidate>>>();
        let mut checked = state.lock().await;
        let candidate = checked
            .as_ref()
            .filter(|item| item.update.version == version)
            .ok_or("Check for updates again")?;
        let directory = app.path().app_data_dir()?;
        fs::create_dir_all(&directory)?;
        let lock = fs::OpenOptions::new()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .open(directory.join("desktop-update.lock"))?;
        FileExt::try_lock_exclusive(&lock)?;
        let bytes = candidate.update.download(|_, _| {}, || {}).await?;
        if bytes.len() as u64 != candidate.bytes
            || crate::hex_digest(&Sha256::digest(&bytes)[..]) != candidate.sha256
        {
            return Err("Desktop release digest or size mismatch".into());
        }
        candidate.update.install(bytes)?;
        *checked = None;
        #[cfg(target_os = "linux")]
        app.request_restart();
        Ok(())
    }

    #[test]
    fn restores_only_newer_packages_from_the_verified_catalog() {
        use serde_json::json;
        use tauri::test::{mock_builder, mock_context, noop_assets};

        let mut context = mock_context(noop_assets());
        context.config_mut().plugins.0.insert(
            "updater".into(),
            json!({"pubkey": "unused until download", "requireSignedVersion": true}),
        );
        let app = mock_builder()
            .plugin(tauri_plugin_updater::Builder::new().build())
            .build(context)
            .unwrap();
        let endpoint: url::Url = "https://example.com/desktop-update.json".parse().unwrap();
        let url = "https://example.com/Didaske.AppImage";
        let catalog = json!({
            "version": "99.0.0",
            "platforms": {"linux-aarch64": {"url": url, "signature": "test"}}
        });
        let update = restore_release(app.handle(), endpoint.clone(), "linux-aarch64", catalog)
            .unwrap()
            .unwrap();
        assert_eq!(update.download_url.as_str(), url);
        assert_eq!(update.timeout, Some(Duration::from_secs(900)));
        let older = json!({"version": "0.0.0", "platforms": {}});
        assert!(
            restore_release(app.handle(), endpoint, "linux-aarch64", older)
                .unwrap()
                .is_none()
        );
    }
}
