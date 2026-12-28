import { flushSync } from "react-dom";
import { useRef, useState, type RefObject } from "react";
import {
  DragDropContext,
  Droppable,
  Draggable,
  type DropResult,
} from "@hello-pangea/dnd";
import {
  List,
  SlidersHorizontal,
  ArrowUp,
  ArrowLeft,
  ArrowRight,
  ListChecks,
  Columns3,
  Plus,
  Check,
  ChevronDown,
  GripVertical,
  CalendarDays,
  Repeat2,
  UserRound,
  MessageSquare,
  SquareCheck,
  Trash2,
  X,
  Undo2,
  Search,
  Copy,
  MoreHorizontal,
  Download,
} from "lucide-react";
import { task, quick, complete, iso, todoSchema, type Task } from "./todo";
import { language } from "./i18n";
import "./todo.css";
const br = language === "pt-BR";
const t = (en: string, pt: string) => (br ? pt : en);
const done = "done";
const labels = {
  none: t("No repeat", "Não repetir"),
  daily: t("Daily", "Todo dia"),
  weekdays: t("Weekdays", "Dias úteis"),
  weekly: t("Weekly", "Semanal"),
  monthly: t("Monthly", "Mensal"),
  yearly: t("Yearly", "Anual"),
};
function calendar(a: Task) {
  if (!a.due) return;
  const rec = {
    none: "",
    daily: "DAILY",
    weekdays: "WEEKLY;BYDAY=MO,TU,WE,TH,FR",
    weekly: "WEEKLY",
    monthly: "MONTHLY",
    yearly: "YEARLY",
  }[a.repeat];
  const content = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Forma//Tasks//EN",
    "BEGIN:VEVENT",
    "UID:" + a.id + "@forma",
    "DTSTAMP:" +
      new Date().toISOString().replace(/[-:]/g, "").split(".")[0] +
      "Z",
    "SUMMARY:" + a.title.replace(/[\\,;]/g, "\\$&").replace(/[\r\n]/g, " "),
    (a.time ? "DTSTART:" : "DTSTART;VALUE=DATE:") +
      a.due.replaceAll("-", "") +
      (a.time ? "T" + a.time.replace(":", "") + "00" : ""),
    ...(rec ? ["RRULE:FREQ=" + rec] : []),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-PT15M",
    "DESCRIPTION:Forma",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  const link = document.createElement("a");
  link.download = "task.ics";
  link.href = URL.createObjectURL(
    new Blob([content], { type: "text/calendar" }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
export function TodoEditor({
  rows,
  change,
  title,
  rename,
  heading,
  readOnly = false,
  compact = false,
}: {
  rows: Task[];
  change: (rows: Task[]) => void;
  title: string;
  rename?: (v: string) => void;
  heading?: RefObject<HTMLTextAreaElement | null>;
  readOnly?: boolean;
  compact?: boolean;
}) {
  const [panel, setPanel] = useState<"search" | "filter" | null>(null);
  const [entryMode, mode] = useState(() =>
    rows.some((r) => r.section) &&
    rows.every((r) => !r.section || r.checkable === false)
      ? "text"
      : "check",
  );
  const [adding, compose] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const [bulk, choose] = useState<string[] | null>(null);
  const viewKey = "forma.list.view." + rows[0].id;
  const [board, layout] = useState(
      () => localStorage.getItem(viewKey) === "board",
    ),
    [selected, select] = useState(""),
    [query, search] = useState(""),
    [filter, show] = useState("all"),
    [sort, order] = useState("manual"),
    [menu, options] = useState(""),
    [closed, fold] = useState<string[]>([]),
    [group, groupBy] = useState(""),
    [error, warn] = useState("");
  const [undo, remember] = useState<{ before: Task[]; after: Task[] }>();
  const addRef = useRef<HTMLInputElement>(null);
  const sections = rows.filter((x) => !x.section),
    tasks = rows.filter((x) => x.section),
    active = tasks.find((x) => x.id === selected),
    today = iso(),
    finished = tasks.filter((x) => x.done).length;
  const target = sections.find((s) => s.id === group) ?? sections[0];
  const completed = t("Completed", "Concluídos");
  const count = tasks.filter((x) => x.checkable !== false).length;
  const defaultId = sections.find((s) => s.ungrouped)?.id;
  const sectionTitle = (s: { id: string; title: string }) =>
    s.id === defaultId ? t("Unsectioned", "Sem seção") : s.title;
  function commit(next: Task[]) {
    if (readOnly) return;
    if (!todoSchema.safeParse(next).success) {
      warn(
        t(
          "Check the field length and item limits.",
          "Verifique o tamanho dos campos e os limites da lista.",
        ),
      );
      return;
    }
    warn("");
    remember({ before: rows, after: next });
    change(next);
  }
  function patch(x: Task, p: Partial<Task>) {
    commit(rows.map((r) => (r === x ? { ...x, ...p } : r)));
  }
  function batch(fn: (x: Task) => Task | null) {
    commit(rows.flatMap((x) => (bulk?.includes(x.id) ? (fn(x) ?? []) : x)));
    choose(null);
  }
  function moveSection(id: string, delta: number) {
    const next = sections.slice(),
      i = next.findIndex((s) => s.id === id);
    if (i < 0 || !next[i + delta]) return;
    next.splice(i + delta, 0, ...next.splice(i, 1));
    commit([...next, ...tasks]);
  }
  function toggle(x: Task) {
    patch(x, complete(x, !x.done));
  }
  function visible(s: string) {
    const items = tasks.filter(
      (x) =>
        (x.done ? done : x.section) === s &&
        [
          x.title,
          x.description,
          ...(x.properties ?? []).map((p) => p.name + " " + p.value),
          ...x.labels.map((y) => "#" + y),
          "@" + x.assignee,
          ...x.checks.map((c) => c.text),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()) &&
        (filter === "all" ||
          (filter === "active" && !x.done) ||
          (filter === "today" && !x.done && x.due === today) ||
          (filter === "late" && !x.done && x.due && x.due < today) ||
          (filter === "soon" && !x.done && x.due && x.due > today) ||
          (filter === "high" && x.priority <= 2) ||
          (filter === "done" && x.done)),
    );
    if (sort === "priority") items.sort((a, b) => a.priority - b.priority);
    if (sort === "due")
      items.sort((a, b) =>
        ((a.due ?? "z") + (a.time ?? "")).localeCompare(
          (b.due ?? "z") + (b.time ?? ""),
        ),
      );
    return items;
  }
  function drop({ destination: d, source, draggableId }: DropResult) {
    if (
      !d ||
      (d.index === source.index && d.droppableId === source.droppableId)
    )
      return;
    const x = tasks.find((r) => r.id === draggableId);
    if (!x) return;
    const dest = d.droppableId;
    if (dest === done && x.checkable === false) return;
    if (dest === source.droppableId) order("manual");
    const next = rows.filter((r) => r !== x),
      before = visible(dest).filter((r) => r !== x)[d.index];
    const updated =
      dest === done
        ? x.done
          ? x
          : complete(x, true)
        : { ...(x.done ? complete(x, false) : x), section: dest };
    next.splice(before ? next.indexOf(before) : next.length, 0, updated);
    commit(next);
  }
  function addSection() {
    compose(false);
    setPanel(null);
    const s = task(t("New section", "Nova seção"));
    commit([...rows, s]);
    options(s.id);
    groupBy(s.id);
    requestAnimationFrame(() => {
      const field = document.getElementById(s.id) as HTMLInputElement;
      field?.scrollIntoView({ block: "nearest" });
      field?.select();
    });
  }
  const edit = t("Item details", "Detalhes do item"),
    remove = t("Delete", "Excluir"),
    add = t("Add item", "Adicionar item");
  function checkbox(x: Task) {
    if (x.checkable === false) return null;
    return (
      <button
        type="button"
        className="todoCheck"
        role="checkbox"
        aria-checked={x.done}
        disabled={readOnly}
        aria-label={
          (x.done ? t("Reopen", "Reabrir") : t("Complete", "Concluir")) +
          " · " +
          x.title
        }
        onClick={() => toggle(x)}
      >
        {x.done && <Check />}
      </button>
    );
  }
  return (
    <div
      className="todoRoot"
      data-panel={panel}
      data-adding={adding}
      data-bulk={!!bulk}
      data-read={readOnly}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setPanel(null);
          compose(false);
          choose(null);
          select("");
          options("");
        }
      }}
    >
      <div className="todoTop">
        {rename && !compact && (
          <textarea
            ref={heading}
            rows={1}
            value={title}
            aria-label={t("List title", "Título da lista")}
            placeholder={t("Untitled list", "Lista sem título")}
            onChange={(e) => rename(e.target.value.replace(/\n/g, " "))}
            maxLength={180}
          />
        )}
        <div className="todoBar">
          <div className="todoSwitch">
            {[false, true].map((b) => (
              <button
                aria-label={b ? "Kanban" : t("List", "Lista")}
                key={String(b)}
                aria-pressed={b === board}
                onClick={() => {
                  layout(b);
                  localStorage.setItem(viewKey, b ? "board" : "list");
                }}
              >
                {b ? <Columns3 /> : <List />}
                <span>{b ? "Kanban" : t("List", "Lista")}</span>
              </button>
            ))}
          </div>
          <span className="todoProgress">
            {count > 0 ? (
              <>
                {" "}
                <svg
                  className="todoRing"
                  viewBox="0 0 22 22"
                  aria-hidden="true"
                  fill="none"
                  strokeWidth="3"
                >
                  <circle
                    cx="11"
                    cy="11"
                    r="9"
                    stroke="currentColor"
                    opacity=".14"
                  />
                  <circle
                    cx="11"
                    cy="11"
                    r="9"
                    stroke="currentColor"
                    pathLength="100"
                    strokeDasharray={(100 * finished) / (count || 1) + " 100"}
                  />
                </svg>
                <progress value={finished} max={count || 1} />
                {finished}/{count}
              </>
            ) : (
              <>
                {tasks.length} {tasks.length === 1 ? "item" : t("items", "itens")}
              </>
            )}{" "}
          </span>
          <button
            className="todoMobile"
            title={t("Search", "Buscar")}
            aria-pressed={panel === "search"}
            data-applied={!!query}
            onClick={() => {
              if (panel === "search") {
                setPanel(null);
                search("");
              } else {
                flushSync(() => {
                  setPanel("search");
                  compose(false);
                });
                searchRef.current?.focus();
              }
            }}
          >
            {panel === "search" ? <X /> : <Search />}
          </button>
          <button
            className="todoMobile"
            title={t("Filter and sort", "Filtrar e ordenar")}
            aria-pressed={panel === "filter"}
            data-applied={filter !== "all" || sort !== "manual"}
            onClick={() => {
              compose(false);
              setPanel(panel === "filter" ? null : "filter");
            }}
          >
            <SlidersHorizontal />
          </button>
          <label className="todoSearch">
            <Search />
            <input
              ref={searchRef}
              type="search"
              placeholder={t(
                "Search, #label, @name",
                "Buscar, #etiqueta, @nome",
              )}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select
            aria-label={t("Filter", "Filtro")}
            value={filter}
            onChange={(e) => show(e.target.value)}
          >
            {Object.entries({
              all: t("All items", "Todos"),
              active: t("Open", "Abertos"),
              today: t("Today", "Hoje"),
              late: t("Overdue", "Atrasados"),
              soon: t("Upcoming", "Próximos"),
              high: t("High priority", "Alta prioridade"),
              done: completed,
            }).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            aria-label={t("Sort", "Ordenar")}
            value={sort}
            onChange={(e) => order(e.target.value)}
          >
            <option value="manual">{t("Manual", "Manual")}</option>
            <option value="due">{t("Due date", "Prazo")}</option>
            <option value="priority">{t("Priority", "Prioridade")}</option>
          </select>
          {!readOnly && (
            <button
              className="todoMulti"
              title={t("Select items", "Selecionar itens")}
              aria-pressed={!!bulk}
              onClick={() => {
                select("");
                setPanel(null);
                compose(false);
                choose(bulk ? null : []);
              }}
            >
              <ListChecks />
              <span className="todoSelectLabel">
                {t("Select", "Selecionar")}
              </span>
            </button>
          )}
          {!readOnly && (
            <button
              className="todoUndo"
              title={t("Undo", "Desfazer")}
              disabled={!undo || undo.after !== rows}
              onClick={() => {
                if (undo) {
                  change(undo.before);
                  remember(undefined);
                }
              }}
            >
              <Undo2 />
            </button>
          )}
          <button
            className="todoMobile todoReset"
            onClick={() => {
              search("");
              order("manual");
              show("all");
              setPanel(null);
            }}
          >
            {t("Reset", "Limpar")}
          </button>
        </div>
        {bulk && (
          <div className="todoBatch">
            <button
              onClick={() =>
                choose(
                  [...sections.map((x) => x.id), done].flatMap((s) =>
                    visible(s).map((x) => x.id),
                  ),
                )
              }
            >
              {t("Select all", "Selecionar todos")} ({bulk.length})
            </button>
            <button
              disabled={!bulk.length}
              onClick={() => batch((x) => (x.done ? x : complete(x, true)))}
            >
              <Check />
              {t("Complete", "Concluir")}
            </button>
            <select
              disabled={!bulk.length}
              value=""
              aria-label={t("Move to", "Mover para")}
              onChange={(e) =>
                batch((x) => ({ ...x, section: e.target.value }))
              }
            >
              <option disabled value="">
                {t("Move to", "Mover para")}
              </option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {sectionTitle(s)}
                </option>
              ))}
            </select>
            <input
              type="date"
              disabled={!bulk.length}
              aria-label={t("Reschedule", "Reagendar")}
              onChange={(e) => {
                if (e.target.value)
                  batch((x) => ({
                    ...x,
                    due: e.target.value,
                    anchor: undefined,
                  }));
              }}
            />
            <button
              title={remove}
              disabled={!bulk.length}
              onClick={() => batch(() => null)}
            >
              <Trash2 />
            </button>
            <button title={t("Close", "Fechar")} onClick={() => choose(null)}>
              <X />
            </button>
          </div>
        )}
        {error && <span role="alert">{error}</span>}
      </div>
      {!readOnly && !bulk && (
        <form
          className="todoQuick"
          onSubmit={(e) => {
            e.preventDefault();
            const f = addRef.current!;
            if (!f.value.trim()) return;
            const item =
              entryMode === "smart"
                ? quick(f.value, target.id)
                : task(f.value.trim(), target.id);
            if (entryMode === "text") item.checkable = false;
            const next = [...rows, item];
            commit(next);
            if (todoSchema.safeParse(next).success) {
              f.value = "";
              search("");
              show("all");
              fold(closed.filter((v) => v !== target.id));
              f.focus();
              requestAnimationFrame(() =>
                document
                  .getElementById("task-" + next[next.length - 1].id)
                  ?.scrollIntoView({ block: "nearest", inline: "nearest" }),
              );
            }
          }}
        >
          <button
            className="todoMobile todoDismiss"
            type="button"
            title={t("Close", "Fechar")}
            onClick={() => {
              compose(false);
              addRef.current?.blur();
            }}
          >
            <X />
          </button>
          <Plus />
          <input
            ref={addRef}
            enterKeyHint="done"
            onFocus={() => {
              compose(true);
              setPanel(null);
            }}
            maxLength={300}
            aria-label={add}
            placeholder={
              entryMode === "smart"
                ? t(
                    "Tomorrow 10:00 p1 #work @Alex",
                    "Amanhã 10:00 p1 #trabalho @Alex",
                  )
                : add
            }
          />
          <div className="listEntryOptions">
            <select
              aria-label={t("Entry type", "Tipo de item")}
              value={entryMode}
              onChange={(e) => mode(e.target.value)}
            >
              <option value="check">{t("Checkbox", "Marcável")}</option>
              <option value="text">{t("Text", "Texto")}</option>
              <option value="smart">
                {t("Smart task", "Tarefa inteligente")}
              </option>
            </select>
            {sections.length > 1 && (
              <select
                aria-label={t("Section", "Seção")}
                value={target.id}
                onChange={(e) => groupBy(e.target.value)}
              >
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {sectionTitle(s)}
                  </option>
                ))}
              </select>
            )}
          </div>
          <button
            className="todoSubmit"
            aria-label={add}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              if (!addRef.current?.value) addRef.current?.focus();
            }}
          >
            {adding ? <ArrowUp /> : <Plus />}
          </button>
        </form>
      )}
      <div
        className="todoWork"
        onPointerDown={() => {
          if (adding) compose(false);
        }}
      >
        <DragDropContext onDragEnd={drop}>
          <div className={board ? "todoGroups kanban" : "todoGroups"}>
            {[...sections, { id: done, title: completed }].map((s) => {
              const items = visible(s.id),
                end = s.id === done;
              const flat =
                s.id === defaultId && sections.length === 1 && !board;
              if (
                !items.length &&
                ((end && (!board || !count)) ||
                  (s.id === defaultId && sections.length > 1 && !board))
              )
                return null;
              if (!items.length && (query.trim() || filter !== "all"))
                return null;
              return (
                <div key={s.id} className="todoGroup">
                  {!flat && (
                    <div className="todoGroupTop">
                      <button
                        aria-expanded={!closed.includes(s.id)}
                        onClick={() =>
                          fold(
                            closed.includes(s.id)
                              ? closed.filter((k) => k !== s.id)
                              : [...closed, s.id],
                          )
                        }
                      >
                        <ChevronDown />
                        {sectionTitle(s)}
                        <small>{items.length}</small>
                      </button>
                      {!readOnly && !end && !bulk && (
                        <>
                          <button
                            title={add}
                            onClick={() => {
                              setPanel(null);
                              compose(true);
                              groupBy(s.id);
                              addRef.current?.focus();
                            }}
                          >
                            <Plus />
                          </button>
                          {s.id !== defaultId && (
                            <button
                              title={t("Section options", "Opções da seção")}
                              onClick={() => options(menu === s.id ? "" : s.id)}
                            >
                              <MoreHorizontal />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  {menu === s.id && (
                    <form
                      className="todoRename"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const v = (
                          e.currentTarget.elements.namedItem(
                            "name",
                          ) as HTMLInputElement
                        ).value.trim();
                        if (v) {
                          patch(
                            sections.find((r) => r.id === s.id)!,
                            { title: v },
                          );
                          options("");
                        }
                      }}
                    >
                      <input
                        name="name"
                        id={s.id}
                        defaultValue={sectionTitle(s)}
                        maxLength={300}
                        required
                      />
                      <button
                        type="button"
                        title={t("Move earlier", "Mover antes")}
                        disabled={s.id === sections[0].id}
                        onClick={() => moveSection(s.id, -1)}
                      >
                        <ArrowLeft />
                      </button>
                      <button
                        type="button"
                        title={t("Move later", "Mover depois")}
                        disabled={s.id === sections.at(-1)?.id}
                        onClick={() => moveSection(s.id, 1)}
                      >
                        <ArrowRight />
                      </button>
                      <button aria-label={t("Save", "Salvar")}>
                        <Check />
                      </button>
                      <button
                        type="button"
                        title={t("Delete empty section", "Excluir seção vazia")}
                        disabled={
                          sections.length === 1 ||
                          tasks.some((x) => x.section === s.id)
                        }
                        onClick={() =>
                          commit(rows.filter((x) => x.id !== s.id))
                        }
                      >
                        <Trash2 />
                      </button>
                    </form>
                  )}
                  {(flat || !closed.includes(s.id)) && (
                    <Droppable droppableId={s.id} isDropDisabled={readOnly}>
                      {(provided, state) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.droppableProps}
                          className={
                            "todoDrop" + (state.isDraggingOver ? " over" : "")
                          }
                        >
                          {items.map((x, i) => (
                            <Draggable
                              key={x.id}
                              draggableId={x.id}
                              index={i}
                              isDragDisabled={readOnly}
                            >
                              {(p, snap) => (
                                <div
                                  id={"task-" + x.id}
                                  ref={p.innerRef}
                                  {...p.draggableProps}
                                  data-priority={x.priority}
                                  className={
                                    "todoCard" +
                                    (snap.isDragging ? " dragging" : "") +
                                    (active === x ? " chosen" : "")
                                  }
                                >
                                  {!readOnly && (
                                    <span
                                      {...p.dragHandleProps}
                                      className="todoGrip"
                                    >
                                      <GripVertical />
                                    </span>
                                  )}
                                  {bulk ? (
                                    <input
                                      type="checkbox"
                                      aria-label={x.title}
                                      checked={bulk.includes(x.id)}
                                      onChange={() =>
                                        choose(
                                          bulk.includes(x.id)
                                            ? bulk.filter((k) => k !== x.id)
                                            : [...bulk, x.id],
                                        )
                                      }
                                    />
                                  ) : (
                                    checkbox(x)
                                  )}
                                  <button
                                    className="todoSummary"
                                    title={edit}
                                    onClick={() =>
                                      bulk
                                        ? choose(
                                            bulk.includes(x.id)
                                              ? bulk.filter((k) => k !== x.id)
                                              : [...bulk, x.id],
                                          )
                                        : select(x.id)
                                    }
                                  >
                                    <span>{x.title}</span>
                                    <small>
                                      {x.properties?.map((p, i) => (
                                        <span key={i}>
                                          {p.name} · {p.value}
                                        </span>
                                      ))}
                                      {x.due && (
                                        <span
                                          data-late={!x.done && x.due < today}
                                        >
                                          <CalendarDays />
                                          {x.due === today
                                            ? t("Today", "Hoje")
                                            : new Date(
                                                x.due + "T12:00",
                                              ).toLocaleDateString(language, {
                                                day: "numeric",
                                                month: "short",
                                                year:
                                                  x.due.slice(0, 4) !==
                                                  today.slice(0, 4)
                                                    ? "numeric"
                                                    : undefined,
                                              })}{" "}
                                          {x.time}
                                        </span>
                                      )}
                                      {x.repeat !== "none" && <Repeat2 />}
                                      {x.assignee && (
                                        <span>
                                          <UserRound />
                                          {x.assignee}
                                        </span>
                                      )}
                                      {x.labels.map((k, j) => (
                                        <em key={j}>#{k}</em>
                                      ))}
                                      {!!x.checks.length && (
                                        <span>
                                          <SquareCheck />
                                          {
                                            x.checks.filter((c) => c.done)
                                              .length
                                          }
                                          /{x.checks.length}
                                        </span>
                                      )}
                                      {!!x.comments.length && (
                                        <span>
                                          <MessageSquare />
                                          {x.comments.length}
                                        </span>
                                      )}
                                    </small>
                                  </button>
                                </div>
                              )}
                            </Draggable>
                          ))}
                          {provided.placeholder}
                          {!items.length && !state.isDraggingOver && (
                            <small>{t("No items", "Sem itens")}</small>
                          )}
                        </div>
                      )}
                    </Droppable>
                  )}
                </div>
              );
            })}
            {(query.trim() || filter !== "all") &&
              ![...sections, { id: done }].some(
                (s) => visible(s.id).length > 0,
              ) && (
                <div className="todoNone">
                  <Search />
                  {t("No matching items", "Nenhum item encontrado")}
                  <button
                    onClick={() => {
                      search("");
                      show("all");
                      setPanel(null);
                    }}
                  >
                    {t("Clear filters", "Limpar filtros")}
                  </button>
                </div>
              )}
            {!readOnly && !bulk && !query.trim() && filter === "all" && (
              <button className="todoNew" onClick={addSection}>
                <Plus />
                {t("Add section", "Adicionar seção")}
              </button>
            )}
          </div>
        </DragDropContext>
        {active && (
          <div
            className="todoDetails"
            key={active.id}
            data-priority={active.priority}
          >
            <div>
              {checkbox(active)}
              <b>{edit}</b>
              <button
                aria-label={t("Close", "Fechar")}
                onClick={() => select("")}
              >
                <X />
              </button>
            </div>
            <fieldset disabled={readOnly}>
              <textarea
                aria-label={t("Item", "Item")}
                defaultValue={active.title}
                key={active.title}
                maxLength={300}
                onBlur={(e) => {
                  const title = e.target.value.trim();
                  if (title && title !== active.title) patch(active, { title });
                  else e.target.value = active.title;
                }}
              />
              <textarea
                placeholder={t("Description", "Descrição")}
                maxLength={8000}
                value={active.description}
                onChange={(e) => patch(active, { description: e.target.value })}
              />
              <label>
                {t("Show checkbox", "Mostrar caixa de seleção")}
                <input
                  type="checkbox"
                  checked={active.checkable !== false}
                  onChange={(e) =>
                    patch(active, {
                      checkable: e.target.checked,
                      done: false,
                      completed: null,
                    })
                  }
                />
              </label>
              {sections.length > 1 && (
                <>
                  {" "}
                  <label>
                    {t("Section", "Seção")}
                    <select
                      value={active.section!}
                      onChange={(e) =>
                        patch(active, { section: e.target.value })
                      }
                    >
                      {sections.map((s) => (
                        <option key={s.id} value={s.id}>
                          {sectionTitle(s)}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              {active.properties?.map((field, i) => (
                <div className="itemField" key={i}>
                  <input
                    aria-label={t("Property name", "Nome do campo")}
                    maxLength={60}
                    defaultValue={field.name}
                    key={field.name}
                    onBlur={(e) => {
                      const name = e.target.value.trim();
                      if (!name) e.target.value = field.name;
                      else if (name !== field.name)
                        patch(active, {
                          properties: active.properties!.map((p) =>
                            p === field ? { ...p, name } : p,
                          ),
                        });
                    }}
                  />
                  <input
                    aria-label={field.name}
                    maxLength={300}
                    value={field.value}
                    onChange={(e) =>
                      patch(active, {
                        properties: active.properties!.map((p) =>
                          p === field ? { ...p, value: e.target.value } : p,
                        ),
                      })
                    }
                  />
                  {!readOnly && (
                    <button
                      aria-label={remove}
                      onClick={() =>
                        patch(active, {
                          properties: active.properties!.filter(
                            (p) => p !== field,
                          ),
                        })
                      }
                    >
                      <X />
                    </button>
                  )}
                </div>
              ))}
              {!readOnly && (active.properties?.length ?? 0) < 20 && (
                <form
                  className="itemField"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const data = new FormData(form);
                    const name = String(data.get("property")).trim();
                    if (!name) return;
                    patch(active, {
                      properties: [
                        ...(active.properties ?? []),
                        { name, value: String(data.get("value")) },
                      ],
                    });
                    form.reset();
                  }}
                >
                  <input
                    name="property"
                    required
                    maxLength={60}
                    placeholder={t("Field name", "Campo")}
                    aria-label={t("Field name", "Campo")}
                  />
                  <input
                    name="value"
                    maxLength={300}
                    placeholder={t("Value", "Valor")}
                    aria-label={t("Value", "Valor")}
                  />
                  <button aria-label={t("Add field", "Adicionar campo")}>
                    <Plus />
                  </button>
                </form>
              )}
              <details
                className="itemSchedule"
                open={
                  !!(
                    active.due ||
                    active.assignee ||
                    active.priority !== 4 ||
                    active.time ||
                    active.repeat !== "none"
                  )
                }
              >
                <summary>{t("Planning", "Planejamento")}</summary>
                <label>
                  {t("Priority", "Prioridade")}
                  <select
                    value={active.priority}
                    onChange={(e) =>
                      patch(active, { priority: Number(e.target.value) })
                    }
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        P{n}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Due date", "Prazo")}
                  <input
                    type="date"
                    value={active.due ?? ""}
                    onChange={(e) =>
                      patch(active, {
                        due: e.target.value || null,
                        anchor: undefined,
                      })
                    }
                  />
                </label>
                <label>
                  {t("Time", "Hora")}
                  <input
                    type="time"
                    value={active.time ?? ""}
                    onChange={(e) =>
                      patch(active, { time: e.target.value || null })
                    }
                  />
                </label>
                <label>
                  {t("Repeat", "Repetir")}
                  <select
                    value={active.repeat}
                    onChange={(e) =>
                      patch(active, {
                        repeat: e.target.value as Task["repeat"],
                      })
                    }
                  >
                    {Object.entries(labels).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Assignee", "Responsável")}
                  <input
                    value={active.assignee}
                    maxLength={100}
                    onChange={(e) =>
                      patch(active, { assignee: e.target.value })
                    }
                  />
                </label>
              </details>
              <label>
                {t("Labels", "Etiquetas")}
                <input
                  placeholder="design, ux"
                  key={JSON.stringify(active.labels)}
                  defaultValue={active.labels.join(", ")}
                  onBlur={(e) => {
                    const labels = e.target.value
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean);
                    if (String(labels) !== String(active.labels))
                      patch(active, { labels });
                  }}
                />
              </label>
              <b>{t("Checklist", "Checklist")}</b>
              {active.checks.map((c, i) => (
                <div key={i}>
                  <input
                    type="checkbox"
                    checked={c.done}
                    onChange={() =>
                      patch(active, {
                        checks: active.checks.map((v) =>
                          v === c ? { ...c, done: !c.done } : v,
                        ),
                      })
                    }
                  />
                  <span>{c.text}</span>
                  {!readOnly && (
                    <button
                      onClick={() =>
                        patch(active, {
                          checks: active.checks.filter((v) => v !== c),
                        })
                      }
                    >
                      <X />
                    </button>
                  )}
                </div>
              ))}
              {!readOnly && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = e.currentTarget.querySelector("input")!;
                    if (f.value.trim()) {
                      patch(active, {
                        checks: [
                          ...active.checks,
                          { text: f.value.trim(), done: false },
                        ],
                      });
                      f.value = "";
                    }
                  }}
                >
                  <input
                    maxLength={300}
                    placeholder={t("Add checklist item", "Novo item")}
                  />
                  <button>
                    <Plus />
                  </button>
                </form>
              )}
              <b>{t("Comments", "Comentários")}</b>
              {active.comments.map((c, i) => (
                <p key={i}>
                  {c.text}
                  <br />
                  <small>{new Date(c.at).toLocaleString(language)}</small>
                </p>
              ))}
              {!readOnly && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = e.currentTarget.querySelector("input")!;
                    if (f.value.trim()) {
                      patch(active, {
                        comments: [
                          ...active.comments,
                          { text: f.value.trim(), at: Date.now() },
                        ],
                      });
                      f.value = "";
                    }
                  }}
                >
                  <input
                    maxLength={2000}
                    placeholder={t("Add comment", "Comentar")}
                  />
                  <button>
                    <Plus />
                  </button>
                </form>
              )}
            </fieldset>
            {active.due && (
              <button onClick={() => calendar(active)}>
                <Download />
                {t("Calendar reminder (.ics)", "Lembrete de calendário (.ics)")}
              </button>
            )}
            {!readOnly && (
              <div>
                <button
                  onClick={() => {
                    const copy = {
                      ...active,
                      id: task("copy").id,
                      done: false,
                      completed: null,
                      comments: [],
                    };
                    commit([...rows, copy]);
                    select(copy.id);
                  }}
                >
                  <Copy />
                  {t("Duplicate", "Duplicar")}
                </button>
                <button
                  onClick={() => {
                    commit(rows.filter((x) => x !== active));
                    select("");
                  }}
                >
                  <Trash2 />
                  {remove}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
