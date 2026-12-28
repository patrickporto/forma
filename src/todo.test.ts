import { test, expect } from "bun:test";
import {
  task,
  quick,
  todoBlock,
  readTodo,
  composeList,
  listContext,
  listInput,
  complete,
  nextDue,
  requestsTodo,
  todoSchema,
} from "./todo";
test("quick entry, chat routing and revision preservation", () => {
  const s = task("Review"),
    a = quick("Conferir 2027-02-18 10:30 p1 #docs @Ana", s.id);
  expect(a).toMatchObject({
    title: "Conferir",
    priority: 1,
    due: "2027-02-18",
    time: "10:30",
    labels: ["docs"],
    assignee: "Ana",
  });
  expect(quick("Conferir toda semana 15:00", s.id)).toMatchObject({
    repeat: "weekly",
    title: "Conferir",
    time: "15:00",
  });
  const rows = readTodo([todoBlock([s, a])])!;
  const updated = composeList(
    {
      title: "Demo",
      action: "update",
      items: [{ id: a.id, content: "Checked", section: "Test" }],
    },
    rows,
  );
  expect(updated[1]).toMatchObject({
    id: a.id,
    title: "Checked",
    priority: 1,
    section: updated[2].id,
  });
  expect(todoSchema.safeParse([s, updated[1]]).success).toBe(false);
  expect(requestsTodo("Crie uma lista de tarefas para uma mudança")).toBe(true);
  expect(requestsTodo("Create a website about Kanban")).toBe(false);
});
test("repeating dates retain month-end anchor and skip weekends", () => {
  const a = task("test");
  expect(
    nextDue({ ...a, repeat: "monthly", due: "2027-01-31" }, "2027-02-01"),
  ).toBe("2027-02-28");
  expect(
    nextDue(
      { ...a, anchor: 31, repeat: "monthly", due: "2027-02-28" },
      "2027-03-01",
    ),
  ).toBe("2027-03-31");
  expect(
    nextDue({ ...a, repeat: "weekdays", due: "2027-01-01" }, "2027-01-02"),
  ).toBe("2027-01-04");
});
test("plain lists have no required section or workflow and retain custom properties", () => {
  expect(listContext(readTodo([todoBlock()])!)).toEqual({
    sections: [],
    items: [],
  });
  const original = composeList(
    listInput.parse({
      action: "create",
      title: "Reading",
      items: [
        {
          content: "Tomorrow 10:00",
          checkable: false,
          properties: [{ name: "Author", value: "Alex" }],
        },
        { content: "Read chapter", section: "Books" },
      ],
    }),
  );
  const data = listContext(readTodo([todoBlock(original)])!);
  expect(data.sections.map((x) => x.name)).toEqual(["Books"]);
  expect(data.items[0]).toMatchObject({
    content: "Tomorrow 10:00",
    sectionId: null,
    checkable: false,
  });
  expect(
    complete(
      original.find((r) => r.id === data.items[0].id)!,
      true,
    ).done,
  ).toBe(false);
  const moved = composeList(
    {
      title: "Reading",
      action: "update",
      items: [
        { id: data.items[0].id, sectionId: data.sections[0].id },
        { id: data.items[1].id, sectionId: null },
      ],
    },
    original,
  );
  expect(listContext(moved).items[0]).toMatchObject({
    ...data.items[0],
    sectionId: data.sections[0].id,
  });
  expect(listContext(moved).items[1].sectionId).toBeNull();
  expect(() =>
    composeList({ action: "create", title: "Empty", items: [{}] }),
  ).toThrow();
});
test("recognizes practical lists without hijacking ordinary questions", () => {
  for (const prompt of [
    "Crie uma lista de supermercado",
    "Crie uma lista de livros",
    "Make a packing list",
  ])
    expect(requestsTodo(prompt)).toBe(true);
  for (const prompt of [
    "Quais livros você recomenda?",
    "Crie uma planilha com a lista de compras",
  ])
    expect(requestsTodo(prompt)).toBe(false);
});
