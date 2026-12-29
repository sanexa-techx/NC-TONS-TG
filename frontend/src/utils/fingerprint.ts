// src/utils/fingerprint.ts

export interface DeviceFingerprint {
  deviceHash: string;
  installId: string;
  canvasHash: string;
  webglRenderer: string;
  isAutomation: boolean;
}

let cachedFingerprint: DeviceFingerprint | null = null;

const EMULATOR_GPU_RE =
  /swiftshader|llvmpipe|mesa offscreen|basic render driver|bluestacks|nox|ldplayer|genymotion|android sdk built for x86|goldfish|ranchu|vmware|qemu|vbox/i;

function getOrCreateInstallId(): string {
  try {
    const existing = localStorage.getItem("nc_install_id") || sessionStorage.getItem("nc_install_id");
    if (existing && existing.length >= 12) {
      try { localStorage.setItem("nc_install_id", existing); } catch (_) {}
      try { sessionStorage.setItem("nc_install_id", existing); } catch (_) {}
      return existing;
    }
    const bytes = new Uint8Array(12);
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    const id = "inst_" + Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
    try { localStorage.setItem("nc_install_id", id); } catch (_) {}
    try { sessionStorage.setItem("nc_install_id", id); } catch (_) {}
    return id;
  } catch (_) {
    return "inst_ephemeral";
  }
}

export function getCanvasHash(): string {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 50;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "no_canvas";

    ctx.textBaseline = "top";
    ctx.font = "14px 'Arial'";
    ctx.fillStyle = "#f60";
    ctx.fillRect(125, 1, 62, 20);
    ctx.fillStyle = "#069";
    ctx.fillText("NCTONs,⚡#1!", 2, 15);
    ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
    ctx.fillText("NCTONs,⚡#1!", 4, 17);

    const dataUrl = canvas.toDataURL();
    let hash = 0;
    for (let i = 0; i < dataUrl.length; i++) {
      hash = (hash << 5) - hash + dataUrl.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash).toString(16);
  } catch (_) {
    return "canvas_error";
  }
}

export function getWebGLInfo(): { vendor: string; renderer: string } {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || (canvas.getContext("experimental-webgl") as any);
    if (!gl) return { vendor: "unknown", renderer: "unknown" };

    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    if (!debugInfo) return { vendor: "unknown", renderer: "unknown" };

    return {
      vendor: gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || "unknown",
      renderer: gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || "unknown",
    };
  } catch (_) {
    return { vendor: "error", renderer: "error" };
  }
}

export function checkAutomation(webglRenderer = ""): boolean {
  try {
    const nav = navigator as any;
    const win = window as any;
    const ua = String(nav?.userAgent || "");
    const isHeadlessUa = /headlesschrome|playwright|puppeteer|selenium|phantomjs/i.test(ua);
    const isEmulatorGpu = EMULATOR_GPU_RE.test(webglRenderer);
    return Boolean(
      nav.webdriver ||
      isHeadlessUa ||
      isEmulatorGpu ||
      window.document.documentElement.getAttribute("webdriver") ||
      (nav.__proto__ && Object.prototype.hasOwnProperty.call(nav.__proto__, "webdriver")) ||
      win._phantom ||
      win.callPhantom ||
      win.__nightmare ||
      win.domAutomation ||
      win.domAutomationController ||
      (nav.plugins && nav.plugins.length === 0 && !/mobile|android|iphone|ipad/i.test(ua))
    );
  } catch (_) {
    return false;
  }
}

function syncHash32(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

function buildComponents(canvasHash: string, vendor: string, renderer: string): string {
  return [
    canvasHash,
    vendor,
    renderer,
    typeof screen !== "undefined" ? `${screen.width}x${screen.height}x${screen.colorDepth}` : "0x0x0",
    typeof navigator !== "undefined" ? (navigator.hardwareConcurrency || "0") : "0",
    typeof navigator !== "undefined" ? (navigator.language || "") : "",
    new Date().getTimezoneOffset().toString(),
  ].join("###");
}

function computeSyncFingerprint(): DeviceFingerprint {
  const installId = getOrCreateInstallId();
  const canvasHash = getCanvasHash();
  const { vendor, renderer } = getWebGLInfo();
  const webglRenderer = `${vendor} ~ ${renderer}`;
  const isAutomation = checkAutomation(webglRenderer);
  const components = buildComponents(canvasHash, vendor, renderer);
  const deviceHash = syncHash32(components) + syncHash32(components.split("").reverse().join(""));

  const fp: DeviceFingerprint = {
    deviceHash,
    installId,
    canvasHash,
    webglRenderer,
    isAutomation,
  };
  cachedFingerprint = fp;
  try {
    localStorage.setItem("nc_device_hash", deviceHash);
    sessionStorage.setItem("nc_device_hash", deviceHash);
    sessionStorage.setItem("nc_canvas_hash", canvasHash);
    sessionStorage.setItem("nc_webgl_renderer", webglRenderer);
    sessionStorage.setItem("nc_is_automation", String(isAutomation));
  } catch (_) {}
  return fp;
}

export async function getDeviceFingerprint(): Promise<DeviceFingerprint> {
  if (typeof window === "undefined") {
    return { deviceHash: "ssr", installId: "ssr", canvasHash: "ssr", webglRenderer: "ssr", isAutomation: false };
  }
  const base = cachedFingerprint || computeSyncFingerprint();
  const { vendor, renderer } = getWebGLInfo();
  const components = buildComponents(base.canvasHash, vendor, renderer);

  let deviceHash = base.deviceHash;
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const msgBuffer = new TextEncoder().encode(components);
      const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      deviceHash = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch (_) {}

  cachedFingerprint = {
    ...base,
    deviceHash,
  };

  try {
    localStorage.setItem("nc_device_hash", deviceHash);
    sessionStorage.setItem("nc_device_hash", deviceHash);
    sessionStorage.setItem("nc_canvas_hash", cachedFingerprint.canvasHash);
    sessionStorage.setItem("nc_webgl_renderer", cachedFingerprint.webglRenderer);
    sessionStorage.setItem("nc_is_automation", String(cachedFingerprint.isAutomation));
  } catch (_) {}

  return cachedFingerprint;
}

export function getCachedFingerprint(): DeviceFingerprint | null {
  if (typeof window === "undefined") return null;
  if (cachedFingerprint) return cachedFingerprint;
  try {
    const deviceHash = localStorage.getItem("nc_device_hash") || sessionStorage.getItem("nc_device_hash");
    const installId = getOrCreateInstallId();
    if (deviceHash) {
      const webglRenderer = sessionStorage.getItem("nc_webgl_renderer") || "unknown";
      cachedFingerprint = {
        deviceHash,
        installId,
        canvasHash: sessionStorage.getItem("nc_canvas_hash") || "unknown",
        webglRenderer,
        isAutomation: sessionStorage.getItem("nc_is_automation") === "true" || checkAutomation(webglRenderer),
      };
      return cachedFingerprint;
    }
  } catch (_) {}
  return computeSyncFingerprint();
}
