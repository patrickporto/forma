import { z } from "zod";
import { v7 } from "uuid";
import type { Block } from "@blocknote/core";
const name = z.string().trim().min(1).max(300);
const date = z.string().date();
const repeat = z.enum([
  "none",
  "daily",
  "weekdays",
  "weekly",
  "monthly",
  "yearly",
]);
const fields = z.object({
  title: name,
  checkable: z.boolean().optional(),
  properties: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        value: z.string().max(300),
      }),
    )
    .max(20)
    .optional(),
  description: z.string().max(8000),
  priority: z.number().int().min(1).max(4),
  assignee: z.string().max(100),
  labels: z.array(z.string().max(60)).max(30),
  due: date.nullable(),
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
  repeat,
  done: z.boolean(),
});
const row = fields.extend({
  ungrouped: z.literal(true).optional(),
  id: z.string().uuid(),
  section: z.string().uuid().nullable(),
  checks: z.array(z.object({ text: name, done: z.boolean() })).max(100),
  comments: z
    .array(
      z.object({
        text: z.string().trim().min(1).max(2000),
        at: z.number().int(),
      }),
    )
    .max(200),
  completed: z.number().nullable(),
  anchor: z.number().int().min(1).max(31).optional(),
});
export type Task = z.infer<typeof row>;
export const todoSchema = z
  .array(row)
  .min(1)
  .max(3000)
  .refine((rows) => {
    const sections = new Set(rows.filter((x) => !x.section).map((x) => x.id));
    return (
      sections.size > 0 &&
      rows.filter((r) => r.ungrouped).length <= 1 &&
      rows.every(
        (r) =>
          (!r.ungrouped || !r.section) && (r.checkable !== false || !r.done),
      ) &&
      new Set(rows.map((x) => x.id)).size === rows.length &&
      rows.every((x) => !x.section || sections.has(x.section)) &&
      JSON.stringify(rows).length < 1800000
    );
  });
export function task(title: string, section: string | null = null): Task {
  return {
    title,
    section,
    id: v7(),
    description: "",
    priority: 4,
    labels: [],
    assignee: "",
    due: null,
    time: null,
    repeat: "none",
    done: false,
    checks: [],
    comments: [],
    completed: null,
  };
}
function rootSection(): Task {
  return { ...task("Ungrouped"), ungrouped: true };
}
export function listContext(rows: Task[]) {
  const root = rows.find((r) => r.ungrouped)?.id;
  return {
    sections: rows
      .filter((r) => !r.section && !r.ungrouped)
      .map(({ id, title }) => ({ id, name: title })),
    items: rows
      .filter((r) => r.section)
      .map(
        ({
          id,
          title,
          section,
          description,
          checkable,
          done,
          properties,
          labels,
          checks,
          due,
          priority,
          time,
          assignee,
          repeat,
        }) => ({
          id,
          content: title,
          sectionId: section === root ? null : section,
          description: description || undefined,
          checkable: checkable !== false,
          done,
          properties,
          labels: labels.length ? labels : undefined,
          checks: checks.length ? checks : undefined,
          due: due ?? undefined,
          time: time ?? undefined,
          priority: priority === 4 ? undefined : priority,
          assignee: assignee || undefined,
          repeat: repeat === "none" ? undefined : repeat,
        }),
      ),
  };
}
export function todoBlock(
  rows: Task[] = [rootSection()],
  id: string = v7(),
): Block {
  return {
    id,
    type: "codeBlock",
    props: { language: "forma-todo" },
    content: [
      {
        type: "text",
        text: JSON.stringify(todoSchema.parse(rows)),
        styles: {},
      },
    ],
    children: [],
  };
}
export function readTodo(blocks?: Block[]) {
  const b = blocks?.[0];
  if (b?.type !== "codeBlock" || b.props.language !== "forma-todo") return;
  if (blocks?.length !== 1) throw Error("Invalid list");
  return todoSchema.parse(
    JSON.parse(
      b.content.map((s) => (s.type === "text" ? s.text : "")).join(""),
    ),
  );
}
export function iso(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function nextDue(t: Task, today = iso()) {
  const d = new Date((t.due || today) + "T12:00:00");
  const day = t.anchor ?? d.getDate();
  do {
    if (t.repeat === "monthly" || t.repeat === "yearly") {
      d.setMonth(d.getMonth() + (t.repeat === "monthly" ? 1 : 12), 1);
      d.setDate(
        Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()),
      );
    } else {
      d.setDate(d.getDate() + (t.repeat === "weekly" ? 7 : 1));
      if (t.repeat === "weekdays")
        while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1);
    }
  } while (iso(d) < today);
  return iso(d);
}
export function complete(t: Task, done: boolean): Task {
  if (t.checkable === false) return t;
  if (done && t.repeat !== "none")
    return {
      ...t,
      anchor: t.anchor ?? Number((t.due || iso()).slice(-2)),
      due: nextDue(t),
      checks: t.checks.map((c) => ({ ...c, done: false })),
      completed: Date.now(),
      done: false,
    };
  return { ...t, done, completed: done ? Date.now() : null };
}
export function quick(text: string, section: string) {
  const t = task("", section);
  const rest: string[] = [];
  const rules: [RegExp, Task["repeat"]][] = [
    [/\b(every day|daily|todo dia|todos os dias)\b/i, "daily"],
    [/\b(every week|weekly|toda semana|semanalmente)\b/i, "weekly"],
    [/\b(every month|monthly|todo m[eê]s|mensalmente)\b/i, "monthly"],
    [/\b(every year|yearly|todo ano|anualmente)\b/i, "yearly"],
    [/\b(weekdays|dias úteis)\b/i, "weekdays"],
  ];
  let cleaned = text;
  for (const [pattern, repeat] of rules)
    if (pattern.test(text)) {
      t.repeat = repeat;
      cleaned = text.replace(pattern, "");
      break;
    }
  for (const token of cleaned.trim().split(/\s+/)) {
    const s = token.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    if (/^p[1-4]$/.test(s)) t.priority = Number(s[1]);
    else if (/^#.+/.test(token)) t.labels.push(token.slice(1));
    else if (/^@.+/.test(token)) t.assignee = token.slice(1);
    else if (["today", "hoje", "tomorrow", "amanha"].includes(s)) {
      const d = new Date();
      if (["tomorrow", "amanha"].includes(s)) d.setDate(d.getDate() + 1);
      t.due = iso(d);
    } else if (date.safeParse(s).success) t.due = s;
    else if (/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) t.time = s;
    else rest.push(token);
  }
  t.title = rest.join(" ") || text.trim();
  if ((t.time || t.repeat !== "none") && !t.due) t.due = iso();
  return t;
}
export const listInput = z.object({
  title: name,
  action: z.enum(["create", "update"]),
  sections: z.array(name).max(500).optional(),
  items: z
    .array(
      fields
        .omit({ title: true })
        .partial()
        .extend({
          content: name.optional(),
          id: z.string().uuid().optional(),
          section: name.optional(),
          sectionId: z.string().uuid().nullable().optional(),
          checklist: z.array(name).max(100).optional(),
        }),
    )
    .max(500),
});
export function composeList(
  input: z.infer<typeof listInput>,
  previous: Task[] = [],
) {
  const rows = previous.slice();
  function section(label: string) {
    const found = rows.find(
      (t) => !t.section && !t.ungrouped && t.title === label,
    );
    if (found) return found;
    const s = task(label);
    rows.push(s);
    return s;
  }
  input.sections?.forEach(section);
  function root() {
    const found = rows.find((r) => r.ungrouped);
    if (found) return found;
    const r = rootSection();
    rows.unshift(r);
    return r;
  }
  if (!rows.length && !input.items.length) root();
  for (const spec of input.items) {
    const {
      id,
      section: group,
      sectionId,
      content,
      checklist,
      ...patch
    } = spec;
    const old = rows.find((t) => t.id === id && t.section);
    if (id && !old) throw Error("Unknown item");
    const title = content ?? old?.title;
    if (!title) throw Error("Missing item content");
    const destination =
      sectionId === null
        ? root().id
        : (sectionId ??
          (group ? section(group).id : (old?.section ?? root().id)));
    if (!rows.some((r) => !r.section && r.id === destination))
      throw Error("Unknown section");
    const item = {
      ...(old ?? task(title, destination)),
      ...patch,
      title,
      section: destination,
    };
    if (item.checkable === false) {
      item.done = false;
      item.completed = null;
    }
    if (checklist)
      item.checks = checklist.map(
        (text) =>
          old?.checks.find((c) => c.text === text) ?? { text, done: false },
      );
    if (patch.due !== undefined) delete item.anchor;
    const updated =
      patch.done !== undefined && patch.done !== old?.done
        ? complete(item, patch.done)
        : item;
    if (old) rows[rows.indexOf(old)] = updated;
    else rows.push(updated);
  }
  return todoSchema.parse(rows);
}
export function requestsTodo(text: string) {
  const s = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  return (
    /^(?:(?:please|por favor|pode|can you|voce pode)\s+)*(?:crie|criar|cria|monte|faca|organize|gere|atualize|quero|create|make|build|update|prepare|add|adicione)\b[^.!?\n]{0,120}\b(?:lista de (?:tarefas|afazeres|pendencias|compras|supermercado|mercado|convidados|viagem|leituras?|livros|filmes|desejos|itens|ideias|materiais|presentes|referencias|contatos)|tarefas|to[ -]?do(?: list)?|(?:shopping|grocery|guest|packing|reading|book|wish|bucket|editable|interactive|task) list|wishlist|lista (?:editavel|interativa)|kanban|checklist)\b/.test(
      s,
    ) &&
    !/(?:site|website|app|aplicativo|documento|planilha|spreadsheet|tutorial|whiteboard|quadro branco)\b/.test(
      s,
    )
  );
}
