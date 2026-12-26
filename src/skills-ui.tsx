import { useEffect, useRef, useState } from "react";
import {
  Archive,
  ArrowDownToLine,
  Trash2,
  ChevronRight,
  LoaderCircle,
} from "lucide-react";
import { tr } from "./i18n";
import { modal } from "./dialog";
import type { Skill } from "./skills";
import "./skills.css";
async function request(path: string, body?: FormData | object) {
  const form = body instanceof FormData;
  const res = await fetch(
    "/skills" + path,
    body
      ? {
          method: "POST",
          headers: form ? {} : { "Content-Type": "application/json" },
          body: form ? body : JSON.stringify(body),
        }
      : {},
  );
  if (!res.ok) throw Error((await res.text()).slice(0, 240));
  return res.json();
}
function Info({ item }: { item: Skill }) {
  return (
    <details>
      <summary>
        <ChevronRight />
        {item.name}
      </summary>
      <small>{item.source}</small>
      <pre>{item.instructions}</pre>
      {item.instructions.length > 16000 && (
        <small>
          {tr("Only the first 16,000 characters enter the model context.")}
        </small>
      )}
    </details>
  );
}
export function Skills() {
  const [items, set] = useState<Skill[]>([]),
    [preview, review] = useState<Skill[]>([]),
    [chosen, choose] = useState<number[]>([]),
    [url, update] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [notice, notify] = useState("");
  const input = useRef<HTMLInputElement>(null);
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail("");
    notify("");
    try {
      await fn();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run(async () => set(await request("")));
  }, []);
  function inspect(source: File | string) {
    void run(async () => {
      review([]);
      const form = new FormData();
      form.append("source", source);
      const data: { skills: Skill[]; skipped: number } = await request(
        "/inspect",
        form,
      );
      review(data.skills);
      choose(data.skills.length === 1 ? [0] : []);
      if (data.skipped)
        notify(tr("Skipped invalid skills") + " · " + data.skipped);
    });
  }
  function save(items: Skill[], remove?: string) {
    void run(async () => {
      set(await request("", { items, remove }));
      review([]);
      update("");
      notify(remove ? tr("Skill removed") : tr("Library updated"));
    });
  }
  const selected = chosen.map((i) => preview[i]);
  return (
    <fieldset className="skillPanel" disabled={busy}>
      <h3>{tr("Install skills")}</h3>
      <p>
        {tr(
          "Import a public GitHub repository, folder or SKILL.md link, or upload a ZIP. Review instructions before installing. Scripts never run.",
        )}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          inspect(url.trim());
        }}
      >
        <input
          aria-label="GitHub URL"
          required
          type="url"
          value={url}
          placeholder="https://github.com/owner/repo"
          onChange={(e) => update(e.target.value)}
        />
        <button className="dark" type="submit">
          {tr("Inspect")}
        </button>
      </form>
      <input
        hidden
        type="file"
        ref={input}
        accept=".zip,application/zip"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) inspect(file);
          e.target.value = "";
        }}
      />
      <button
        className="skillUpload"
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!busy && e.dataTransfer.files[0])
            inspect(e.dataTransfer.files[0]);
        }}
      >
        <Archive />
        {tr("Choose or drop a ZIP")} · 20 MB
      </button>
      {busy && (
        <div role="status">
          <LoaderCircle />
          {tr("Loading…")}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {preview.length > 0 ? (
        <>
          <h3>
            {tr("Review skills")} · {preview.length}
          </h3>
          {preview.map((item, i) => (
            <article key={i}>
              <input
                type="checkbox"
                aria-label={item.name}
                checked={chosen.includes(i)}
                onChange={(e) =>
                  choose(
                    e.target.checked
                      ? [
                          ...chosen.filter(
                            (k) => preview[k].name !== item.name,
                          ),
                          i,
                        ]
                      : chosen.filter((k) => k !== i),
                  )
                }
              />
              <div>
                <Info item={item} />
                <p>{item.description}</p>
                {items.some((s) => s.name === item.name) && (
                  <strong>{tr("Replaces installed version")}</strong>
                )}
              </div>
            </article>
          ))}
          <footer>
            <button onClick={() => review([])}>{tr("Cancel")}</button>
            <button
              className="dark"
              disabled={!chosen.length}
              onClick={() => save(selected)}
            >
              <ArrowDownToLine />
              {tr("Install")} · {chosen.length}
            </button>
          </footer>
        </>
      ) : (
        <>
          <h3>
            {tr("My skills")} · {items.length}
          </h3>
          <p>
            {tr(
              "Use /skill name or $name in chat. Auto matches the request against the name and description. Only one skill is used per message.",
            )}
          </p>
          {items.map((item) => (
            <article key={item.name}>
              <div>
                <Info item={item} />
                <p>{item.description}</p>
                <code>/skill {item.name}</code>
              </div>
              <div className="skillActions">
                <select
                  aria-label={item.name}
                  value={item.mode}
                  onChange={(e) =>
                    save([{ ...item, mode: e.target.value as Skill["mode"] }])
                  }
                >
                  <option value="manual">{tr("Manual")}</option>
                  <option value="auto">{tr("Auto")}</option>
                  <option value="off">{tr("Off")}</option>
                </select>
                <button
                  aria-label={tr("Delete") + " " + item.name}
                  onClick={async () => {
                    if (
                      await modal({
                        title: tr("Remove skill?"),
                        message: item.name,
                        action: tr("Delete"),
                        danger: true,
                      })
                    )
                      save([], item.name);
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            </article>
          ))}
        </>
      )}
    </fieldset>
  );
}

export function SkillMenu({
  draft,
  choose,
  manage,
}: {
  draft: string;
  choose: (name: string) => void;
  manage: () => void;
}) {
  const [items, set] = useState<Pick<Skill, "name" | "description">[]>([]);
  useEffect(() => {
    void request("/enabled")
      .then(set)
      .catch(() => set([]));
  }, []);
  const query = draft.replace(/^(?:\/skill|\$)\s*/i, "").toLowerCase();
  return (
    <div className="mcpMenu skillMenu">
      {items
        .filter((item) => item.name.includes(query))
        .map((item) => (
          <button
            key={item.name}
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(item.name)}
          >
            <strong>{item.name}</strong>
            <small>{item.description}</small>
          </button>
        ))}
      <button type="button" onClick={manage}>
        {tr("Manage skills")}
      </button>
    </div>
  );
}
