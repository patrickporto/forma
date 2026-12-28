import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  MessageCircleQuestion,
  Paperclip,
} from "lucide-react";
import { tr } from "./i18n";
import {
  activeAnswers,
  describeAnswers,
  readForm,
  validAnswers,
  visibleQuestions,
  type Answers,
  type Decision,
} from "./questions";
import { showError } from "./dialog";
import "./choices.css";

type Item = {
  id: string;
  name: string;
  kind: string;
  imageVersions?: string[];
  version?: number;
  preview?: string;
};
type Saved = {
  summary?: string;
  draft?: Answers;
  decision?: Decision;
  canLearn?: boolean;
  project?: boolean;
};
export function Choices({
  body,
  id,
  saved,
  active,
  disabled,
  submit,
  upload,
}: {
  body: string;
  id: string;
  saved?: string;
  active: boolean;
  disabled: boolean;
  submit: (text: string, decision?: Decision) => void;
  upload: (file: File) => Promise<string>;
}) {
  const form = readForm(body);
  const initial: Saved = JSON.parse(saved || "{}");
  const [editing, edit] = useState(false),
    [step, go] = useState(0),
    [state, set] = useState<Saved>(initial);
  const [answers, change] = useState<Answers>(
    initial.draft ?? initial.decision?.answers ?? {},
  );
  const [scope, scopeTo] = useState<Decision["scope"]>(
    initial.decision?.scope ?? "once",
  );
  const [items, list] = useState<Item[]>([]),
    [query, search] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [review, reviewing] = useState(false);
  const [collapsed, collapse] = useState(false);
  const open = !collapsed && (editing || (active && !initial.decision));
  const pendingDraft = useRef<Answers | null>(null);
  const dirty = useRef(false),
    writes = useRef(Promise.resolve());
  const visible = visibleQuestions(form, answers);
  const index = Math.min(step, visible.length - 1),
    q = visible[index];
  const selected = answers[q.id] ?? [],
    options = q.options ?? [];
  const names = Object.fromEntries(
    items.flatMap((item) =>
      (item.imageVersions ?? [item.id]).map((v) => [v, item.name]),
    ),
  );
  for (const question of form.questions)
    if (question.type === "upload" && answers[question.id]?.[0])
      names[answers[question.id][0]] = tr("Image");
  useEffect(() => {
    if (!open || form.legacy) return;
    let stale = false;
    fetch("/questions/" + id)
      .then(async (r) => {
        if (!r.ok) throw Error(tr("Unavailable"));
        const data = await r.json();
        if (stale) return;
        set(data);
        if (!data.canLearn)
          scopeTo((value) =>
            value === "project" || value === "always" ? "once" : value,
          );
        if (!dirty.current) change(data.draft ?? data.decision?.answers ?? {});
      })
      .catch((e) => {
        if (!stale) fail(e.message);
      });
    return () => {
      stale = true;
    };
  }, [open, id]);
  useEffect(() => {
    if (!open || !form.questions.some((v) => v.type === "artifact")) return;
    const controller = new AbortController();
    fetch("/question-artifacts", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error(tr("Unavailable"));
        list((await r.json()).filter((item: Item) => item.kind !== "folder"));
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => controller.abort();
  }, [open, id]);
  function update(values: string[]) {
    dirty.current = true;
    fail("");
    const next = activeAnswers(form, {
      ...answers,
      [q.id]: values.filter((x) => x.trim()),
    });
    change(next);
    if (form.legacy) return;
    pendingDraft.current = next;
    writes.current = writes.current
      .then(async () => {
        if (pendingDraft.current !== next) return;
        const res = await fetch("/questions/" + id, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
        if (!res.ok) throw Error();
      })
      .catch(() => fail(tr("Draft could not be saved.")));
  }
  function choose(label: string) {
    update(
      q.type === "multiple"
        ? selected.includes(label)
          ? selected.filter((v) => v !== label)
          : [...selected, label]
        : [label],
    );
  }
  function move(n: number) {
    go(n);
    reviewing(false);
    search("");
  }
  async function finish(delegate = false) {
    if (busy || disabled) return;
    const summary = delegate
      ? tr("Decide for me")
      : describeAnswers(form, answers, names) || tr("Skip");
    if (form.legacy) {
      submit(delegate ? summary : chosenText(selected));
      return;
    }
    wait(true);
    await writes.current;
    submit(summary, {
      id,
      answers: delegate ? {} : activeAnswers(form, answers),
      scope: delegate ? "once" : scope,
      delegate,
    });
    wait(false);
    edit(false);
  }
  function chosenText(values: string[]) {
    const s = values.join("; ");
    return s.startsWith("/") ? tr("My choice is") + " " + s : s;
  }
  if (collapsed)
    return (
      <div className="choiceHistory">
        <button onClick={() => collapse(false)}>
          {tr("Resume questions")}
        </button>
      </div>
    );
  if (!open)
    return (
      <div className="choiceHistory">
        <strong>{form.questions[0].title}</strong>
        <small>
          {initial.summary ||
            form.questions
              .map((v) => v.title)
              .slice(1)
              .join(" · ") ||
            options.map((o) => o.label).join(" · ")}
        </small>
        {!form.legacy && (
          <button
            disabled={disabled}
            onClick={() => {
              move(0);
              edit(true);
            }}
          >
            {tr("Revise answers")}
          </button>
        )}
      </div>
    );
  const ranked = selected.length ? selected : options.map((o) => o.label);
  const custom =
    selected.find((v) => !options.some((o) => o.label === v)) ?? "";
  const ready = validAnswers(
    { questions: [{ ...q, dependsOn: undefined }] },
    answers,
  );
  const final = index === visible.length - 1;
  const next = () => {
    if (!ready && !review) return;
    if (review || (final && visible.length === 1)) void finish();
    else if (final) reviewing(true);
    else move(index + 1);
  };
  return (
    <form
      tabIndex={0}
      className="choiceCard"
      onSubmit={(e) => {
        e.preventDefault();
        next();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          if (review || index) move(review ? index : index - 1);
          else if (editing) edit(false);
          else collapse(true);
          return;
        }
        if (
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement ||
          review
        )
          return;
        if (/^[1-8]$/.test(e.key) && options[+e.key - 1] && q.type !== "rank") {
          e.preventDefault();
          choose(options[+e.key - 1].label);
        }
      }}
    >
      <fieldset disabled={busy || disabled}>
        <div className="questionTop" aria-live="polite">
          <MessageCircleQuestion size={16} />
          {tr("Awaiting your input")}
          <small>
            {review ? tr("Review") : index + 1 + " / " + visible.length}
          </small>
        </div>
        <motion.section
          key={review ? "review" : q.id}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
        >
          {review ? (
            visible.map((v, i) => (
              <button
                className="reviewRow"
                type="button"
                key={v.id}
                onClick={() => move(i)}
              >
                <b>{v.title}</b>
                <small>
                  {answers[v.id]?.map((x) => names[x] ?? x).join(" · ") ||
                    tr("Skip")}
                </small>
              </button>
            ))
          ) : (
            <>
              <h3>{q.title}</h3>
              {q.description && <p>{q.description}</p>}
              {q.type === "multiple" && (
                <small>{tr("Select one or more options")}</small>
              )}
              {q.type === "slider" ? (
                <label className="rangeChoice">
                  <input
                    type="range"
                    min={q.min ?? 0}
                    max={q.max ?? 100}
                    value={selected[0] ?? q.min ?? 0}
                    onChange={(e) => update([e.target.value])}
                    onClick={(e) => update([e.currentTarget.value])}
                  />
                  <output>{selected[0] ?? "—"}</output>
                </label>
              ) : q.type === "rank" ? (
                <>
                  <ol>
                    {ranked.map((v, i) => (
                      <li key={v}>
                        {v}
                        {[-1, 1].map((d) => (
                          <button
                            key={d}
                            title={d < 0 ? tr("Move up") : tr("Move down")}
                            type="button"
                            disabled={!ranked[i + d]}
                            onClick={() => {
                              const order = [...ranked];
                              order[i] = ranked[i + d];
                              order[i + d] = v;
                              update(order);
                            }}
                          >
                            {d < 0 ? (
                              <ArrowUp size={15} />
                            ) : (
                              <ArrowDown size={15} />
                            )}
                          </button>
                        ))}
                      </li>
                    ))}
                  </ol>
                  {!selected.length && (
                    <button type="button" onClick={() => update(ranked)}>
                      {tr("Keep this order")}
                    </button>
                  )}
                </>
              ) : q.type === "upload" ? (
                <label className="choiceUpload">
                  {selected[0] && <img src={"/image/" + selected[0]} alt="" />}
                  <Paperclip size={16} />
                  {tr("Upload image")}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      wait(true);
                      try {
                        update([await upload(file)]);
                      } catch (e) {
                        void showError(e);
                      } finally {
                        wait(false);
                      }
                    }}
                  />
                </label>
              ) : q.type === "artifact" ? (
                <>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                    placeholder={tr("Search artifacts")}
                  />
                  <div className="choiceLibrary">
                    {items
                      .filter((i) =>
                        i.name.toLowerCase().includes(query.toLowerCase()),
                      )
                      .map((i) => {
                        const versions = i.imageVersions ?? [i.id],
                          value =
                            versions.find((v) => selected.includes(v)) ?? i.id;
                        return (
                          <div key={i.id}>
                            <button
                              type="button"
                              aria-pressed={selected.includes(value)}
                              onClick={() => update([value])}
                            >
                              {i.kind === "image" && (
                                <img
                                  loading="lazy"
                                  src={"/image/" + value}
                                  alt=""
                                />
                              )}
                              <b>{i.name}</b>
                            </button>
                            {selected.includes(value) && i.kind === "music" && (
                              <audio controls src={"/music/" + value} />
                            )}
                            {selected.includes(value) && i.kind === "video" && (
                              <video
                                playsInline
                                controls
                                src={"/videos/" + value}
                              />
                            )}
                            {versions.length > 1 &&
                              selected.includes(value) && (
                                <select
                                  aria-label={tr("Version")}
                                  value={value}
                                  onChange={(e) => update([e.target.value])}
                                >
                                  {versions.map((v, n) => (
                                    <option key={v} value={v}>
                                      v{n + 1}
                                    </option>
                                  ))}
                                </select>
                              )}
                          </div>
                        );
                      })}
                  </div>
                </>
              ) : (
                <>
                  <div
                    className={
                      ["palette", "cards", "compare"].includes(q.type)
                        ? "choiceGrid"
                        : ""
                    }
                  >
                    {options.map((o, i) => (
                      <button
                        className="choiceOption"
                        type="button"
                        key={o.label}
                        aria-pressed={selected.includes(o.label)}
                        onClick={() => choose(o.label)}
                      >
                        {o.image && <img src={"/image/" + o.image} alt="" />}
                        {o.colors && (
                          <div className="choiceColors">
                            {o.colors.map((c, j) => (
                              <i key={j} style={{ background: c }} title={c} />
                            ))}
                          </div>
                        )}
                        <div>
                          <span>
                            {selected.includes(o.label) ? (
                              <Check size={14} />
                            ) : (
                              i + 1
                            )}
                          </span>
                          <b>{o.label}</b>
                        </div>
                        {o.description && <small>{o.description}</small>}
                        {o.label === q.recommended && (
                          <em>
                            {tr("Recommended")}
                            {q.reason && " · " + q.reason}
                          </em>
                        )}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    aria-label={tr("Custom answer")}
                    maxLength={1200}
                    placeholder={
                      q.type === "text"
                        ? tr("Your answer")
                        : tr("Another answer…")
                    }
                    value={custom}
                    onChange={(e) =>
                      update([
                        ...(q.type === "multiple"
                          ? selected.filter((v) => v !== custom)
                          : []),
                        e.target.value,
                      ])
                    }
                  />
                </>
              )}
            </>
          )}
        </motion.section>
        {!form.legacy && (review || visible.length === 1) && (
          <select
            aria-label={tr("Remember answers")}
            value={scope}
            onChange={(e) => scopeTo(e.target.value as Decision["scope"])}
          >
            <option value="once">{tr("Only this request")}</option>
            <option value="chat">{tr("This chat")}</option>
            {state.canLearn && state.project && (
              <option value="project">{tr("This project")}</option>
            )}
            {state.canLearn && (
              <option value="always">{tr("Always remember")}</option>
            )}
          </select>
        )}
        {error && <small role="alert">{error}</small>}
        <div className="choiceActions">
          {(review || index > 0) && (
            <button
              type="button"
              aria-label={tr("Back")}
              onClick={() => move(review ? index : index - 1)}
            >
              <ChevronLeft size={16} />
            </button>
          )}
          {editing && (
            <button type="button" onClick={() => edit(false)}>
              {tr("Cancel")}
            </button>
          )}
          {!review && (
            <button type="button" onClick={() => void finish(true)}>
              {tr("Decide for me")}
            </button>
          )}
          <button
            type="submit"
            className="dark"
            disabled={review ? !validAnswers(form, answers) : !ready}
          >
            {!review && q.required === false && !selected.length
              ? tr("Skip")
              : review || visible.length === 1
                ? tr("Send")
                : final
                  ? tr("Review")
                  : tr("Next")}
            <ChevronRight size={15} />
          </button>
        </div>
      </fieldset>
    </form>
  );
}
