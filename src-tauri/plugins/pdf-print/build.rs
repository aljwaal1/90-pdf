fn main() {
    // No direct web commands. The app invokes the mobile bridge only after
    // staging verified PDF bytes inside its private print-cache directory.
    tauri_plugin::Builder::new(&[])
        .android_path("android")
        .build();
}
