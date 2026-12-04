package com.pdfcraft.print;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import app.tauri.annotation.Command;
import app.tauri.annotation.TauriPlugin;
import app.tauri.plugin.Invoke;
import app.tauri.plugin.Plugin;

@TauriPlugin
public final class PdfPrintPlugin extends Plugin {
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    private final Activity host;

    public PdfPrintPlugin(Activity activity) {
        super(activity);
        this.host = activity;
    }

    @Command
    public void openWebUrl(Invoke invoke) {
        String url = invoke.getArgs().optString("url");
        Uri parsed = Uri.parse(url);
        if (!"https".equals(parsed.getScheme()) && !"http".equals(parsed.getScheme())) {
            invoke.reject("Unsupported URL scheme.");
            return;
        }
        host.runOnUiThread(() -> {
            try {
                host.startActivity(new Intent(Intent.ACTION_VIEW, parsed)
                        .addCategory(Intent.CATEGORY_BROWSABLE));
                invoke.resolve();
            } catch (RuntimeException error) {
                invoke.reject("Could not open the external browser.");
            }
        });
    }

    @Command
    public void print(Invoke invoke) {
        String filename = invoke.getArgs().optString("file");
        if (!filename.matches("job-[0-9]+-[0-9]+\\.pdf")) {
            invoke.reject("Invalid print document.");
            return;
        }
        File source = new File(new File(host.getCacheDir(), "pdf-print"), filename);
        host.runOnUiThread(() -> {
            try {
                PrintManager manager = (PrintManager) host.getSystemService(Context.PRINT_SERVICE);
                if (manager == null || !source.isFile() || source.length() == 0) {
                    invoke.reject("Android printing is unavailable.");
                    return;
                }
                manager.print("90 PDF", new Adapter(source), null);
                // Only opening the system dialog is confirmed here.
                invoke.resolve();
            } catch (RuntimeException error) {
                invoke.reject("Could not open the Android print dialog.");
            }
        });
    }

    private final class Adapter extends PrintDocumentAdapter {
        private final File source;

        Adapter(File file) {
            source = file;
        }

        @Override
        public void onLayout(PrintAttributes oldAttributes, PrintAttributes newAttributes,
                CancellationSignal signal, LayoutResultCallback callback, Bundle extras) {
            IO.execute(() -> {
                try {
                    if (signal.isCanceled()) {
                        host.runOnUiThread(callback::onLayoutCancelled);
                        return;
                    }
                    int pages;
                    ParcelFileDescriptor descriptor =
                            ParcelFileDescriptor.open(source, ParcelFileDescriptor.MODE_READ_ONLY);
                    // PdfRenderer takes ownership on success; close the descriptor
                    // ourselves if malformed or encrypted data rejects creation.
                    PdfRenderer renderer;
                    try {
                        renderer = new PdfRenderer(descriptor);
                    } catch (Exception error) {
                        descriptor.close();
                        throw error;
                    }
                    try (PdfRenderer ownedRenderer = renderer) {
                        pages = ownedRenderer.getPageCount();
                    }
                    if (pages <= 0) {
                        throw new IOException("Empty PDF");
                    }
                    PrintDocumentInfo info = new PrintDocumentInfo.Builder("90 PDF.pdf")
                            .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                            .setPageCount(pages)
                            .build();
                    host.runOnUiThread(() -> {
                        if (signal.isCanceled()) callback.onLayoutCancelled();
                        else callback.onLayoutFinished(info, !newAttributes.equals(oldAttributes));
                    });
                } catch (Exception error) {
                    host.runOnUiThread(() -> {
                        if (signal.isCanceled()) callback.onLayoutCancelled();
                        else callback.onLayoutFailed("Android could not read this PDF.");
                    });
                }
            });
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor destination,
                CancellationSignal signal, WriteResultCallback callback) {
            IO.execute(() -> {
                try (OutputStream output = new ParcelFileDescriptor.AutoCloseOutputStream(destination);
                     FileInputStream input = new FileInputStream(source)) {
                    byte[] buffer = new byte[64 * 1024];
                    for (int n; !signal.isCanceled() && (n = input.read(buffer)) != -1;) {
                        output.write(buffer, 0, n);
                    }
                } catch (IOException error) {
                    host.runOnUiThread(() -> {
                        if (signal.isCanceled()) callback.onWriteCancelled();
                        else callback.onWriteFailed("Android could not prepare this PDF for printing.");
                    });
                    return;
                }
                // Give Android the original, vector-quality PDF. The print
                // spooler applies the requested ranges, like AOSP's file adapter.
                host.runOnUiThread(() -> {
                    if (signal.isCanceled()) callback.onWriteCancelled();
                    else callback.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
                });
            });
        }

        @Override
        public void onFinish() {
            IO.execute(source::delete);
        }
    }
}
