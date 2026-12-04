use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri_plugin_dialog::DialogExt;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SystemPrinter {
    pub name: String,
    pub is_default: bool,
    pub port_name: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct FileFilter {
    pub name: String,
    pub extensions: Vec<String>,
}

#[derive(Default)]
struct DocumentGrants {
    sources: Mutex<BTreeSet<PathBuf>>,
    destinations: Mutex<BTreeSet<PathBuf>>,
}

fn normalized_document_path(path: &Path) -> Result<PathBuf, String> {
    if !path.is_absolute() {
        return Err("File picker did not select a local document.".to_string());
    }
    if let Ok(existing) = path.canonicalize() {
        return Ok(existing);
    }
    let filename = path.file_name().ok_or("Missing destination filename.")?;
    let parent = path.parent().ok_or("Missing destination folder.")?;
    let base = parent
        .canonicalize()
        .map_err(|_| "Destination folder is unavailable.")?;
    Ok(base.join(filename))
}

fn trusted_webview_navigation(url: &tauri::Url) -> bool {
    let host = url.host_str();
    (url.scheme() == "tauri" && host == Some("localhost"))
        || (matches!(url.scheme(), "http" | "https")
            && host == Some("tauri.localhost")
            && url.port().is_none())
        || (cfg!(debug_assertions)
            && url.scheme() == "http"
            && host == Some("localhost")
            && url.port() == Some(3000))
}

#[tauri::command]
async fn open_files(
    app: tauri::AppHandle,
    filters: Vec<FileFilter>,
    grants: tauri::State<'_, DocumentGrants>,
) -> Result<Vec<String>, String> {
    if cfg!(target_os = "android") {
        return Err("Use the Android document picker.".to_string());
    }
    let (tx, rx) = std::sync::mpsc::channel();
    let mut builder = app.dialog().file();

    for filter in filters {
        let exts: Vec<&str> = filter
            .extensions
            .iter()
            .map(|s| s.as_str())
            .filter(|s| *s != "*")
            .collect();
        if !exts.is_empty() {
            builder = builder.add_filter(filter.name, &exts);
        }
    }

    builder.pick_files(move |paths| {
        let _ = tx.send(paths);
    });

    match tauri::async_runtime::spawn_blocking(move || rx.recv())
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())?
    {
        Some(paths) => {
            let mut result = Vec::new();
            for path in paths {
                let resolved_path = normalized_document_path(
                    &path.into_path().map_err(|_| "Select a local file.")?,
                )?;
                grants
                    .sources
                    .lock()
                    .map_err(|_| "File selection is unavailable.")?
                    .insert(resolved_path.clone());
                result.push(resolved_path.display().to_string());
            }
            Ok(result)
        }
        None => Ok(vec![]),
    }
}

#[tauri::command]
async fn save_file(
    app: tauri::AppHandle,
    suggested_name: String,
    filters: Vec<FileFilter>,
    grants: tauri::State<'_, DocumentGrants>,
) -> Result<String, String> {
    if cfg!(target_os = "android") {
        return Err("Use the Android save document picker.".to_string());
    }
    let (tx, rx) = std::sync::mpsc::channel();
    let mut builder = app.dialog().file().set_file_name(suggested_name);

    for filter in filters {
        let exts: Vec<&str> = filter
            .extensions
            .iter()
            .map(|s| s.as_str())
            .filter(|s| *s != "*")
            .collect();
        if !exts.is_empty() {
            builder = builder.add_filter(filter.name, &exts);
        }
    }

    builder.save_file(move |path| {
        let _ = tx.send(path);
    });

    match tauri::async_runtime::spawn_blocking(move || rx.recv())
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())?
    {
        Some(path) => {
            let resolved_path =
                normalized_document_path(&path.into_path().map_err(|_| "Select a local file.")?)?;
            if grants
                .sources
                .lock()
                .map_err(|_| "File selection is unavailable.")?
                .contains(&resolved_path)
            {
                return Err(
                    "Choose a new file to keep the original document unchanged.".to_string()
                );
            }
            grants
                .destinations
                .lock()
                .map_err(|_| "File selection is unavailable.")?
                .insert(resolved_path.clone());
            Ok(resolved_path.display().to_string())
        }
        None => Err("No file selected".to_string()),
    }
}

#[tauri::command]
async fn read_file(
    path: String,
    grants: tauri::State<'_, DocumentGrants>,
) -> Result<Vec<u8>, String> {
    if cfg!(target_os = "android") {
        return Err("Use the Android document picker.".to_string());
    }
    let path = normalized_document_path(Path::new(&path))?;
    if !grants
        .sources
        .lock()
        .map_err(|_| "File selection is unavailable.")?
        .contains(&path)
    {
        return Err("Open the document with the file picker before reading it.".to_string());
    }
    tauri::async_runtime::spawn_blocking(move || {
        fs::read(path).map_err(|_| "Could not read the file.".to_string())
    })
    .await
    .map_err(|_| "Could not read the file.".to_string())?
}

#[tauri::command]
async fn write_file(
    path: String,
    data: Vec<u8>,
    grants: tauri::State<'_, DocumentGrants>,
) -> Result<(), String> {
    if cfg!(target_os = "android") {
        return Err("Use the Android save document picker.".to_string());
    }
    let path = normalized_document_path(Path::new(&path))?;
    if !grants
        .destinations
        .lock()
        .map_err(|_| "File selection is unavailable.")?
        .remove(&path)
    {
        return Err("Choose a destination with the save picker before writing.".to_string());
    }
    if grants
        .sources
        .lock()
        .map_err(|_| "File selection is unavailable.")?
        .contains(&path)
    {
        return Err("Choose a new file to keep the original document unchanged.".to_string());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let expected = data.len() as u64;
        fs::write(&path, data).map_err(|_| "Could not save the selected document.".to_string())?;
        let actual = fs::metadata(path)
            .map_err(|_| "The saved document size could not be verified.".to_string())?
            .len();
        if actual != expected {
            return Err("The saved document has an unexpected size.".to_string());
        }
        Ok(())
    })
    .await
    .map_err(|_| "Could not save the selected document.".to_string())?
}

#[tauri::command]
fn get_temp_dir() -> String {
    env::temp_dir().display().to_string()
}

#[tauri::command]
async fn open_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let parsed = tauri::Url::parse(&url).map_err(|_| "Invalid URL".to_string())?;
    if !matches!(parsed.scheme(), "http" | "https")
        || parsed.host_str().is_none()
        || !parsed.username().is_empty()
        || parsed.password().is_some()
        || url.chars().any(|c| c.is_control() || c.is_whitespace())
    {
        return Err("Invalid external web URL".to_string());
    }
    let url = parsed.as_str();
    #[cfg(target_os = "android")]
    return tauri_plugin_pdf_print::open_web_url(&app, url).await;
    #[cfg(not(target_os = "android"))]
    let _ = app;

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        // Pass a separate process argument; never interpolate untrusted
        // URL text through the command-shell parser.
        std::process::Command::new("rundll32.exe")
            .args(["url.dll,FileProtocolHandler", url])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(url)
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(any(
        target_os = "windows",
        target_os = "macos",
        target_os = "linux",
        target_os = "android"
    )))]
    {
        Err("Unsupported platform for opening URL".to_string())
    }
}

#[tauri::command]
fn get_system_printers() -> Result<Vec<SystemPrinter>, String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let script = r#"
            [Console]::OutputEncoding = [System.Text.Encoding]::UTF8;
            $printers = Get-CimInstance Win32_Printer | Select-Object -Property Name, Default, PortName;
            if ($printers) {
                if ($printers -isnot [array]) {
                    $printers = @($printers)
                }
                ConvertTo-Json -InputObject $printers -Compress
            } else {
                "[]"
            }
        "#;
        let output = std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;

        if !output.status.success() {
            let err_str = String::from_utf8_lossy(&output.stderr);
            return Err(format!("Failed to query printers: {}", err_str));
        }

        let json_str = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if json_str.is_empty() || json_str == "null" {
            return Ok(vec![]);
        }

        #[derive(Deserialize)]
        struct RawPrinter {
            #[serde(rename = "Name")]
            name: Option<String>,
            #[serde(rename = "Default")]
            is_default: Option<bool>,
            #[serde(rename = "PortName")]
            port_name: Option<String>,
        }

        if let Ok(raw_list) = serde_json::from_str::<Vec<RawPrinter>>(&json_str) {
            let printers = raw_list
                .into_iter()
                .filter_map(|p| {
                    p.name.map(|name| SystemPrinter {
                        name,
                        is_default: p.is_default.unwrap_or(false),
                        port_name: p.port_name,
                    })
                })
                .collect();
            return Ok(printers);
        } else if let Ok(single) = serde_json::from_str::<RawPrinter>(&json_str) {
            if let Some(name) = single.name {
                return Ok(vec![SystemPrinter {
                    name,
                    is_default: single.is_default.unwrap_or(false),
                    port_name: single.port_name,
                }]);
            }
        }

        Ok(vec![])
    }

    #[cfg(target_os = "macos")]
    {
        let output = std::process::Command::new("lpstat")
            .args(["-p"])
            .output()
            .map_err(|e| e.to_string())?;
        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut printers = Vec::new();
        for line in stdout.lines() {
            if let Some(rest) = line.strip_prefix("printer ") {
                if let Some(name) = rest.split_whitespace().next() {
                    printers.push(SystemPrinter {
                        name: name.to_string(),
                        is_default: false,
                        port_name: None,
                    });
                }
            }
        }
        Ok(printers)
    }

    #[cfg(target_os = "linux")]
    {
        let output = std::process::Command::new("lpstat")
            .args(["-p"])
            .output()
            .map_err(|e| e.to_string())?;
        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut printers = Vec::new();
        for line in stdout.lines() {
            if let Some(rest) = line.strip_prefix("printer ") {
                if let Some(name) = rest.split_whitespace().next() {
                    printers.push(SystemPrinter {
                        name: name.to_string(),
                        is_default: false,
                        port_name: None,
                    });
                }
            }
        }
        Ok(printers)
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        Ok(vec![])
    }
}

#[cfg(target_os = "android")]
#[tauri::command]
async fn print_pdf_file(
    app: tauri::AppHandle,
    data: Vec<u8>,
    printer_name: Option<String>,
) -> Result<(), String> {
    use std::io::Write;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::time::{Duration, SystemTime, UNIX_EPOCH};
    use tauri::Manager;

    let _ = printer_name; // Android presents its own printer selection.
    const MAX_PRINT_BYTES: usize = 32 * 1024 * 1024;
    if data.len() > MAX_PRINT_BYTES || !data.starts_with(b"%PDF-") {
        return Err("Print requires a PDF document no larger than 32 MB.".to_string());
    }
    static JOB_COUNTER: AtomicU64 = AtomicU64::new(0);
    let nonce = JOB_COUNTER.fetch_add(1, Ordering::Relaxed);
    let now = SystemTime::now();
    let timestamp = now
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let app_cache = app
        .path()
        .app_cache_dir()
        .map_err(|_| "Android print cache is unavailable.".to_string())?;
    let filename = format!("job-{timestamp}-{nonce}.pdf");
    let path = app_cache.join("pdf-print").join(&filename);
    let source = path.clone();
    tauri::async_runtime::spawn_blocking(move || -> std::io::Result<()> {
        let directory = app_cache.join("pdf-print");
        fs::create_dir_all(&directory)?;
        // Recover internal print scratch files left after system/process death.
        if let Ok(entries) = fs::read_dir(&directory) {
            for entry in entries.flatten() {
                let name = entry.file_name();
                let name = name.to_string_lossy();
                if name.starts_with("job-")
                    && name.ends_with(".pdf")
                    && entry
                        .metadata()
                        .ok()
                        .and_then(|m| m.modified().ok())
                        .and_then(|modified| now.duration_since(modified).ok())
                        .is_some_and(|age| age > Duration::from_secs(86_400))
                {
                    let _ = fs::remove_file(entry.path());
                }
            }
        }
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&source)?;
        let result = file.write_all(&data).and_then(|_| file.sync_all());
        if result.is_err() {
            let _ = fs::remove_file(source);
        }
        result
    })
    .await
    .map_err(|_| "Could not prepare PDF for Android printing.".to_string())?
    .map_err(|_| "Could not prepare PDF for Android printing.".to_string())?;

    let result = tauri_plugin_pdf_print::show_print_dialog(&app, &filename).await;
    if result.is_err() {
        let _ = fs::remove_file(path);
    }
    result
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn print_pdf_file(data: Vec<u8>, printer_name: Option<String>) -> Result<(), String> {
    #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
    let temp_file_path = env::temp_dir().join(format!("pdfcraft_print_{}.pdf", timestamp));
    #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
    fs::write(&temp_file_path, &data).map_err(|e| e.to_string())?;

    #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
    let file_path_str = temp_file_path.to_string_lossy().to_string();

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;

        let script = if let Some(printer) = printer_name {
            format!(
                "Start-Process -FilePath '{}' -Verb PrintTo -ArgumentList '\"{}\"'",
                file_path_str.replace("'", "''"),
                printer.replace("'", "''")
            )
        } else {
            format!(
                "Start-Process -FilePath '{}' -Verb Print",
                file_path_str.replace("'", "''")
            )
        };

        let output = std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;

        if !output.status.success() {
            let err_str = String::from_utf8_lossy(&output.stderr);
            return Err(format!("Print execution failed: {}", err_str));
        }

        Ok(())
    }

    #[cfg(any(target_os = "macos", target_os = "linux"))]
    {
        let mut cmd = std::process::Command::new("lpr");
        if let Some(printer) = printer_name {
            cmd.arg("-P").arg(printer);
        }
        cmd.arg(&file_path_str);
        let output = cmd.output().map_err(|e| e.to_string())?;
        if !output.status.success() {
            let err_str = String::from_utf8_lossy(&output.stderr);
            return Err(format!("Print execution failed: {}", err_str));
        }
        Ok(())
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        let _ = (data, printer_name);
        Err("Printing on Android requires the system print dialog; desktop printing is unavailable.".to_string())
    }
}

fn main() {
    #[cfg(target_os = "linux")]
    {
        // Mitigate WebKitGTK / Mesa EGL display initialization failure under modern Wayland (EGL_BAD_PARAMETER)
        if env::var("WEBKIT_DISABLE_DMABUF_RENDERER").is_err() {
            #[allow(unused_unsafe)]
            unsafe {
                env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
            }
        }
    }

    #[cfg(target_os = "windows")]
    {
        if let Ok(exe_path) = env::current_exe() {
            if let Some(exe_dir) = exe_path.parent() {
                let data_dir = exe_dir.join("data");
                let portable_marker = exe_dir.join("portable.txt");
                let is_portable = exe_path
                    .file_name()
                    .map(|n| n.to_string_lossy().to_lowercase().contains("portable"))
                    .unwrap_or(false)
                    || data_dir.exists()
                    || portable_marker.exists();

                if is_portable {
                    let _ = fs::create_dir_all(&data_dir);
                    #[allow(unused_unsafe)]
                    unsafe {
                        env::set_var("WEBVIEW2_USER_DATA_FOLDER", &data_dir);
                    }
                }
            }
        }
    }

    let builder = tauri::Builder::default()
        .manage(DocumentGrants::default())
        .plugin(
            tauri::plugin::Builder::<_, ()>::new("webview-origin-guard")
                .on_navigation(|_, url| trusted_webview_navigation(url))
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init());
    #[cfg(target_os = "android")]
    let builder = builder
        .plugin(tauri_plugin_android_fs::init())
        .plugin(tauri_plugin_pdf_print::init());
    builder
        .invoke_handler(tauri::generate_handler![
            open_files,
            save_file,
            read_file,
            write_file,
            get_temp_dir,
            open_url,
            get_system_printers,
            print_pdf_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
