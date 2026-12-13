import { toJpeg, toPng } from "html-to-image";

/**
 * Forces a direct file download to the user's device (gallery/downloads folder)
 * across desktop browsers, mobile browsers, and Android Capacitor WebView.
 */
export async function downloadToDevice(url: string, fileName: string): Promise<void> {
  const attachUrl = url.includes("/upload/")
    ? url.replace("/upload/", "/upload/fl_attachment/")
    : url;

  const isMobileOrWebView =
    typeof navigator !== "undefined" &&
    /Android|iPhone|iPad|wv/i.test(navigator.userAgent);

  // On Android Capacitor WebView / mobile, blob: URLs are often ignored by DownloadManager.
  // Direct HTTPS attachment links (or Web Share API) save reliably to Downloads / Gallery.
  if (isMobileOrWebView) {
    if (url.includes("/upload/")) {
      const a = document.createElement("a");
      a.href = attachUrl;
      a.download = fileName;
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    try {
      const res = await fetch(url);
      if (res.ok) {
        const blob = await res.blob();
        const file = new File([blob], fileName, {
          type: blob.type || "video/mp4",
        });
        if (
          typeof navigator.share === "function" &&
          navigator.canShare?.({ files: [file] })
        ) {
          await navigator.share({ files: [file], title: fileName });
          return;
        }
      }
    } catch {
      // fall through to direct link open
    }

    const a = document.createElement("a");
    a.href = attachUrl;
    a.download = fileName;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Fetch failed");
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  } catch {
    const a = document.createElement("a");
    a.href = attachUrl;
    a.download = fileName;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}

/**
 * Renders a DOM preview node (e.g. Remotion Flyer Player) directly to PNG/JPG
 * and saves it straight to the user's device gallery/downloads without server timeouts.
 */
export async function captureElementToDevice(
  node: HTMLElement,
  fileName: string,
  format: "png" | "jpg" = "png"
): Promise<void> {
  const options = {
    pixelRatio: 3,
    cacheBust: true,
    skipFonts: false,
  };
  const dataUrl =
    format === "jpg"
      ? await toJpeg(node, { ...options, quality: 0.95 })
      : await toPng(node, options);

  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
