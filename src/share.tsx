import { l, livePost } from "./live";
import { Users } from "lucide-react";
import { dismissDialog } from "./dialog-motion";
import { tr } from "./i18n";
import { address, preview, type WorkspacePage } from "./routes";
import { useEffect, useRef, useState } from "react";
import {
  Download,
  FileText,
  Copy,
  Check,
  Globe,
  Lock,
  ExternalLink,
  X,
} from "lucide-react";
import "./share.css";
type Info = {
  domains?: string[];
  domain?: string;
  rollback?: number;
  publicOrigin?: string;
  versions: number[];
  path: string | null;
  version: number | null;
};
export type Target = { id: string; version?: number; file?: string };
function LinkRow({ path, close }: { path: string; close: () => void }) {
  const [status, set] = useState<"idle" | "copied" | "manual">("idle");
  const copied = status === "copied";
  useEffect(() => set("idle"), [path]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => set("idle"), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const ref = useRef<HTMLInputElement>(null);
  const url = new URL(path, location.origin).href;
  return (
    <>
      {" "}
      <div className="linkRow">
        <input
          ref={ref}
          readOnly
          aria-label={tr("Address")}
          value={url}
          onFocus={(e) => e.target.select()}
        />
        <button
          aria-label={tr("Copy link")}
          onClick={async () => {
            const input = ref.current;
            if (!input) return;
            let success = false;
            if (window.isSecureContext && navigator.clipboard?.writeText) {
              try {
                await navigator.clipboard.writeText(url);
                success = true;
              } catch {}
            }
            if (!input.isConnected || input.value !== url) return;
            if (!success) {
              // Keep selection inside the active modal for iOS and HTTP origins.
              input.focus({ preventScroll: true });
              input.select();
              input.setSelectionRange(0, url.length);
              try {
                success = document.execCommand("copy");
              } catch {}
              if (success) {
                input.setSelectionRange(0, 0);
                input.blur();
              }
            }
            set(success ? "copied" : "manual");
          }}
        >
          {copied ? <Check /> : <Copy />}
        </button>
        <a
          aria-label={tr("Open link")}
          href={url}
          target={
            matchMedia("(pointer:coarse), (max-width:760px)").matches
              ? "_self"
              : "_blank"
          }
          onClick={(e) => {
            if (
              e.currentTarget.target === "_self" &&
              url === location.href &&
              !e.metaKey &&
              !e.ctrlKey
            ) {
              e.preventDefault();
              close();
            }
          }}
          rel="noopener noreferrer"
        >
          <ExternalLink />
        </a>
      </div>
      <div role="status" className="copyStatus">
        {copied
          ? tr("Copied")
          : status === "manual"
            ? tr("Link selected. Touch and hold it, then choose Copy.")
            : ""}
      </div>
    </>
  );
}
export function Share({
  page,
  target,
  close: onDismiss,
  changed,
}: {
  page: WorkspacePage;
  target: Target;
  close: () => void;
  changed: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => dismissDialog(ref.current, onDismiss);
  const [info, set] = useState<Info>(),
    [version, choose] = useState(target.version),
    [busy, wait] = useState(false),
    [error, report] = useState("");
  const [domain, setDomain] = useState("");
  async function request(publish?: boolean, rollback = false) {
    wait(true);
    report("");
    try {
      const res = await fetch(
        "/sharing/" + target.id,
        publish === undefined
          ? {}
          : {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                publish,
                version,
                rollback,
                domain: !rollback && info?.domains?.length ? domain : undefined,
              }),
            },
      );
      if (!res.ok)
        throw Error((await res.text()) || tr("Artifact unavailable."));
      const data: Info = await res.json();
      set(data);
      setDomain(data.domain ?? "");
      if (rollback) choose(data.version ?? undefined);
      if (publish !== undefined) changed();
      choose((v) => v ?? data.versions[0]);
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    ref.current?.showModal();
    void request();
  }, []);
  return (
    <dialog
      className="shareDialog"
      ref={ref}
      aria-label={tr("Share artifact")}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="shareLine">
        <h2>{tr("Share artifact")}</h2>
        <button aria-label={tr("Close sharing")} onClick={close}>
          <X />
        </button>
      </div>
      {target.file && (
        <a
          className="sharedFile"
          aria-label={tr("Download") + " " + target.file}
          href={"/files/" + target.id}
          download={target.file}
        >
          <FileText />
          <span>{target.file}</span>
          <Download />
        </a>
      )}
      <strong>
        <Lock /> {tr("Private link")}
      </strong>
      <p>{tr("Only you, in this workspace.")}</p>
      <LinkRow
        close={close}
        path={address({
          type: "artifact",
          id: target.id,
          version,
          ...(page.type === "artifact" && page.id === target.id
            ? { expanded: page.expanded, web: page.web }
            : { expanded: false, web: preview }),
        })}
      />
      {info && !target.file && (
        <SharingLinks
          key={target.id}
          id={target.id}
          origin={info.publicOrigin || location.origin}
          close={close}
        />
      )}
      {info && (
        <>
          <hr />
          <strong>
            <Globe />{" "}
            {info.path
              ? tr("Published") +
                (info.version ? " " + tr("· Version") + " " + info.version : "")
              : info.versions.length
                ? l("No published version", "Nenhuma versão publicada")
                : tr("Public access disabled")}
          </strong>
          <p>
            {tr(
              "Anyone with the link can access the content without signing in. Future changes appear only when you publish another version.",
            )}
          </p>
          {info.path && (
            <>
              <LinkRow
                close={close}
                path={(info.publicOrigin || location.origin) + info.path}
              />
              {["localhost", "127.0.0.1", "[::1]"].includes(
                new URL(info.publicOrigin || location.origin).hostname,
              ) && (
                <p>
                  {tr(
                    "This address only works on this machine. For external access, set the instance HTTPS domain in PUBLIC_URL.",
                  )}
                </p>
              )}
            </>
          )}
          {info.versions.length > 0 && (
            <label>
              {tr("Version to publish")}
              <select
                disabled={busy}
                value={version}
                onChange={(e) => choose(Number(e.target.value))}
              >
                {info.versions.map((v, i) => (
                  <option key={v} value={v}>
                    {tr("Version")} {v}
                    {!i ? " " + tr("· Current") : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!!info.domains?.length && (
            <label>
              {tr("Custom domain")}
              <select
                disabled={busy}
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
              >
                <option value="">{tr("Public link only")}</option>
                {info.domains.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
          )}
          {info.domain && (
            <a href={"https://" + info.domain} target="_blank" rel="noreferrer">
              {info.domain}
            </a>
          )}
          {info.rollback && (
            <button disabled={busy} onClick={() => request(true, true)}>
              {tr("Roll back to version")} {info.rollback}
            </button>
          )}
          <div className="shareLine">
            {info.path && (
              <button
                className="revoke"
                disabled={busy}
                onClick={() => request(false)}
              >
                {tr("Unpublish")}
              </button>
            )}
            {(!info.path ||
              domain !== (info.domain ?? "") ||
              (version && version !== info.version)) && (
              <button
                className="dark"
                disabled={busy}
                onClick={() => request(true)}
              >
                {info.path ? tr("Update publication") : tr("Publish")}
                {version ? " · v" + version : ""}
              </button>
            )}
          </div>
        </>
      )}
      {busy && <p role="status">{tr("Please wait…")}</p>}
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}

type LiveLink = {
  token: string;
  audience: string;
  permission: string;
  expires: number | null;
};
function SharingLinks({
  id,
  close,
  origin,
}: {
  id: string;
  close: () => void;
  origin: string;
}) {
  const [data, set] = useState<{
      kind: string;
      guests: boolean;
      links: LiveLink[];
    }>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(false);
  const [audience, who] = useState("members"),
    [permission, what] = useState("view"),
    [days, when] = useState(7);
  const audienceLabel = (v: string) =>
    v === "members"
      ? l("Instance members", "Membros da instância")
      : l("Anyone with link", "Qualquer pessoa com o link");
  const role = (v: string) =>
    v === "view"
      ? l("Can view", "Pode visualizar")
      : l("Can edit", "Pode editar");
  async function update(action: string, token?: string) {
    wait(true);
    fail(false);
    try {
      const payload = { action, token, audience, permission, days, doc: id };
      if (action === "create")
        window.dispatchEvent(
          new CustomEvent("live-initial", { detail: payload }),
        );
      const result = await livePost(id + "/links", payload);
      set(result);
      if (action !== "list") {
        window.dispatchEvent(new Event("live-links"));
        if ("BroadcastChannel" in window) {
          const channel = new BroadcastChannel("live-links");
          channel.postMessage(id);
          channel.close();
        }
      }
    } catch (e) {
      if (e !== 404 || action !== "list") fail(true);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void update("list");
  }, [id]);
  const warning = error && (
    <p role="alert">
      {l(
        "Unable to manage links. Try again.",
        "Erro ao gerenciar links. Tente novamente.",
      )}
    </p>
  );
  if (!data) return warning;
  const exists = data.links.some(
    (x) => x.audience === audience && x.permission === permission,
  );
  return (
    <>
      <hr />
      <strong>
        <Users />
        {l("Live collaboration", "Colaboração ao vivo")}
      </strong>
      <p>
        {l(
          "Links follow the shared draft. Only you can save versions or publish.",
          "Os links acompanham o rascunho compartilhado. Só você pode salvar versões ou publicar.",
        )}{" "}
        {data.kind === "slides" &&
          l(
            "Editors also see notes and hidden slides.",
            "Editores também veem notas e slides ocultos.",
          )}
      </p>
      {!data.guests && (
        <p>
          {l(
            "Guest access is disabled for this instance.",
            "O acesso de visitantes está desativado nesta instância.",
          )}
        </p>
      )}
      <div className="liveControls">
        <div>
          <select
            aria-label={l("Audience", "Público")}
            value={audience}
            onChange={(e) => who(e.target.value)}
          >
            {["members", "anyone"].map((v) => (
              <option
                key={v}
                value={v}
                disabled={v === "anyone" && !data.guests}
              >
                {audienceLabel(v)}
              </option>
            ))}
          </select>
          <select
            aria-label={l("Permission", "Permissão")}
            value={permission}
            onChange={(e) => what(e.target.value)}
          >
            {["view", "edit"].map((v) => (
              <option key={v} value={v}>
                {role(v)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <select
            aria-label={l("Expires", "Validade")}
            value={days}
            onChange={(e) => when(Number(e.target.value))}
          >
            {[1, 7, 30, 0].map((n) => (
              <option key={n} value={n}>
                {n === 1
                  ? "24 h"
                  : n
                    ? n + l(" days", " dias")
                    : l("No expiry", "Sem prazo")}
              </option>
            ))}
          </select>
          <button disabled={busy || exists} onClick={() => update("create")}>
            {exists
              ? l("Link active", "Link ativo")
              : l("Create link", "Criar link")}
          </button>
        </div>
      </div>
      {warning}
      {data.links.map((x) => (
        <div className="liveAccess" key={x.token}>
          <div>
            <b>
              {audienceLabel(x.audience)} · {role(x.permission)}
            </b>
            <button disabled={busy} onClick={() => update("revoke", x.token)}>
              {l("Revoke", "Revogar")}
            </button>
          </div>
          <p>
            {x.expires
              ? l("Expires ", "Expira em ") +
                new Date(x.expires).toLocaleString()
              : l("No expiry", "Sem prazo")}
          </p>
          <LinkRow path={origin + "/collaborate#" + x.token} close={close} />
        </div>
      ))}
    </>
  );
}
