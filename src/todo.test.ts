import { test, expect } from "bun:test";
import {
  task,
  quick,
  todoBlock,
  readTodo,
  composeTasks,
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
  const updated = composeTasks(
    {
      title: "Demo",
      action: "update",
      tasks: [{ id: a.id, title: "Checked", section: "Test" }],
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
