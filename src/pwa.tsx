import { tr } from "./i18n";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, RefreshCw, WifiOff } from "lucide-react";
import { modal } from "./dialog";
type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
let install: InstallPrompt | undefined;
let registration: ServiceWorkerRegistration | undefined;
let installed =
  matchMedia("(display-mode: standalone)").matches ||
  !!(navigator as Navigator & { standalone?: boolean }).standalone;
let revision = 0;
const listeners = new Set<() => void>();
function notify() {
  revision++;
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  install = e as InstallPrompt;
  notify();
});
window.addEventListener("appinstalled", () => {
  installed = true;
  install = undefined;
  notify();
});
if ("serviceWorker" in navigator && isSecureContext) {
  navigator.serviceWorker
    .register("/sw.js", { updateViaCache: "none" })
    .then((reg) => {
      registration = reg;
      const watch = () =>
        reg.installing?.addEventListener("statechange", notify);
      watch();
      reg.addEventListener("updatefound", watch);
      notify();
      let checked = Date.now();
      document.addEventListener("visibilitychange", () => {
        if (
          !document.hidden &&
          navigator.onLine &&
          Date.now() - checked > 3600000
        ) {
          checked = Date.now();
          reg.update().catch(() => {});
        }
      });
    })
    .catch(() => {});
}
export function useNetwork() {
  const [online, set] = useState(navigator.onLine);
  useEffect(() => {
    const sync = () => set(navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  return online;
}
async function installApp() {
  const event = install;
  if (event) {
    install = undefined;
    notify();
    await event.prompt();
    await event.userChoice;
    return;
  }
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  await modal({
    title: tr("Install Forma"),
    message: !isSecureContext
      ? tr("Open Forma over HTTPS or localhost to install.")
      : ios
        ? tr("In Safari, tap Share, choose Add to Home Screen and tap Add.")
        : tr(
            "Open the browser menu and select Install Forma or Add to Home Screen. If missing, check whether the app is installed or use a supported browser.",
          ),
    action: tr("Got it"),
  });
}
export function AppControls({ sidebar = false }: { sidebar?: boolean }) {
  useSyncExternalStore(subscribe, () => revision);
  const waiting = registration?.waiting;
  async function update() {
    if (
      !waiting ||
      !(await modal({
        title: tr("Update Forma?"),
        message: tr(
          "The page will reload. Save your documents and send or copy drafts first.",
        ),
        action: tr("Update now"),
      }))
    )
      return;
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => location.reload(),
      { once: true },
    );
    waiting.postMessage("activate");
  }
  if (sidebar)
    return waiting ? (
      <button onClick={update}>
        <RefreshCw />
        {tr("Update Forma")}
      </button>
    ) : install && !installed ? (
      <button onClick={installApp}>
        <Download />
        {tr("Install Forma")}
      </button>
    ) : null;
  return (
    <>
      <h3>{tr("App")}</h3>
      <div className="settingsLine">
        <span>
          {installed ? tr("Forma installed") : tr("Forma on this device")}
        </span>
        {!installed && (
          <button onClick={installApp}>
            <Download />
            {tr("Install")}
          </button>
        )}
      </div>
      {waiting && (
        <button onClick={update}>
          <RefreshCw />
          {tr("Update Forma")}
        </button>
      )}
    </>
  );
}
export function Offline() {
  return (
    <div role="status" className="offlineNote">
      <WifiOff />
      {tr("Offline. You can keep writing.")}
    </div>
  );
}
