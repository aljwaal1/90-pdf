use tauri::{AppHandle, Manager, Runtime};

struct PrintBridge<R: Runtime>(tauri::plugin::PluginHandle<R>);

pub fn init<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("pdf-print")
        .setup(|app, api| {
            let handle = api.register_android_plugin("com.pdfcraft.print", "PdfPrintPlugin")?;
            app.manage(PrintBridge(handle));
            Ok(())
        })
        .build()
}

pub async fn show_print_dialog<R: Runtime>(
    app: &AppHandle<R>,
    filename: &str,
) -> Result<(), String> {
    app.state::<PrintBridge<R>>()
        .0
        .run_mobile_plugin_async("print", serde_json::json!({ "file": filename }))
        .await
        .map_err(|_| "Could not open the Android print dialog.".to_string())
}

pub async fn open_web_url<R: Runtime>(app: &AppHandle<R>, url: &str) -> Result<(), String> {
    app.state::<PrintBridge<R>>()
        .0
        .run_mobile_plugin_async("openWebUrl", serde_json::json!({ "url": url }))
        .await
        .map_err(|_| "Could not open the external browser.".to_string())
}
