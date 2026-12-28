import { z } from "zod";
export const modes = ["autonomous", "balanced", "collaborative"] as const;
export type Autonomy = (typeof modes)[number];
const key = z
  .string()
  .regex(/^[a-zA-Z][\w-]{0,39}$/)
  .refine((k) => !Object.hasOwn(Object.prototype, k));
const label = z.string().trim().min(1).max(180);
export const formSchema = z.object({
  questions: z
    .array(
      z.object({
        id: key,
        type: z.enum([
          "single",
          "multiple",
          "cards",
          "palette",
          "slider",
          "artifact",
          "upload",
          "compare",
          "rank",
          "text",
          "confirm",
        ]),
        title: z.string().trim().min(1).max(350),
        description: z.string().trim().max(350).optional(),
        options: z
          .array(
            z.object({
              label,
              description: z.string().max(220).optional(),
              colors: z
                .array(z.string().regex(/^#[a-f0-9]{6}$/i))
                .max(6)
                .optional(),
              image: z.string().uuid().optional(),
            }),
          )
          .max(8)
          .optional(),
        recommended: label.optional(),
        reason: z.string().max(240).optional(),
        required: z.boolean().optional(),
        min: z.number().int().min(-10000).max(10000).optional(),
        max: z.number().int().min(-10000).max(10000).optional(),
        dependsOn: z.object({ id: key, value: label }).optional(),
      }),
    )
    .min(1)
    .max(6),
});
export type Question = z.infer<typeof formSchema>["questions"][number];
export type Form = {
  questions: Question[];
  source?: string;
  tool?: string;
  legacy?: boolean;
};
export const answersSchema = z
  .record(key, z.array(z.string().trim().min(1).max(1200)).max(8))
  .refine(
    (v) => Object.keys(v).length <= 6 && JSON.stringify(v).length < 12000,
  );
export const responseSchema = z.object({
  id: z.uuid(),
  answers: answersSchema,
  scope: z.enum(["once", "chat", "project", "always"]),
  delegate: z.boolean().optional(),
});
export type Decision = z.infer<typeof responseSchema>;
export type Answers = Decision["answers"];
export function normalizeForm(raw: unknown): Form {
  const { questions } = formSchema.parse(raw);
  const seen = new Map<string, Question>();
  for (const q of questions) {
    if (seen.has(q.id)) throw Error("Duplicate question");
    if (
      q.dependsOn &&
      !seen
        .get(q.dependsOn.id)
        ?.options?.some((o) => o.label === q.dependsOn!.value)
    )
      throw Error("Invalid question branch");
    seen.set(q.id, q);
    if (q.options)
      q.options = [
        ...new Map(q.options.map((o) => [o.label.toLowerCase(), o])).values(),
      ];
    if (q.type === "confirm" && q.options?.length !== 2)
      q.options = [{ label: "Yes" }, { label: "No" }];
    if (
      ["single", "multiple", "cards", "rank", "palette", "compare"].includes(
        q.type,
      ) &&
      (q.options?.length ?? 0) < 2
    )
      q.type = "text";
    if (q.type === "slider" && (q.min ?? 0) >= (q.max ?? 100)) {
      q.min = 0;
      q.max = 100;
    }
    if (!q.options?.some((o) => o.label === q.recommended)) {
      delete q.recommended;
      delete q.reason;
    }
  }
  return { questions };
}
export function readForm(body: string): Form {
  const form = JSON.parse(body);
  return form.questions
    ? form
    : {
        legacy: true,
        questions: [
          {
            id: "choice",
            title: form.question,
            type: form.multiple ? "multiple" : "single",
            options: form.options.map((label: string) => ({ label })),
          },
        ],
      };
}
export function visibleQuestions(form: Form, answers: Answers) {
  const visible = new Set<string>();
  return form.questions.filter((q) => {
    const condition = q.dependsOn;
    if (
      condition &&
      (!visible.has(condition.id) ||
        !answers[condition.id]?.includes(condition.value))
    )
      return false;
    visible.add(q.id);
    return true;
  });
}
export function activeAnswers(form: Form, answers: Answers): Answers {
  return Object.fromEntries(
    visibleQuestions(form, answers)
      .filter((q) => answers[q.id]?.length)
      .map((q) => [q.id, answers[q.id]]),
  );
}
export function validAnswers(form: Form, answers: Answers) {
  return visibleQuestions(form, answers).every((q) => {
    const a = answers[q.id] ?? [];
    if (!a.length) return q.required === false;
    if (new Set(a).size !== a.length) return false;
    if (q.type === "rank")
      return (
        a.length === q.options?.length &&
        a.every((v) => q.options?.some((o) => o.label === v))
      );
    if (q.type === "slider")
      return (
        a.length === 1 &&
        Number.isInteger(+a[0]) &&
        +a[0] >= (q.min ?? 0) &&
        +a[0] <= (q.max ?? 100)
      );
    if (q.type === "upload" || q.type === "artifact")
      return a.length === 1 && z.uuid().safeParse(a[0]).success;
    return q.type === "multiple" || a.length === 1;
  });
}
export function describeAnswers(
  form: Form,
  answers: Answers,
  names: Record<string, string> = {},
) {
  return visibleQuestions(form, answers)
    .filter((q) => answers[q.id]?.length)
    .map(
      (q) =>
        q.title +
        " — " +
        answers[q.id]
          .map((v) => (Object.hasOwn(names, v) ? names[v] : v))
          .join(q.type === "rank" ? " → " : ", "),
    )
    .join("\n");
}
export function questionPolicy(mode: Autonomy) {
  return (
    "Autonomy: " +
    mode +
    ". Check the brief, memories, project, linked artifacts and previous answers first. Never repeat resolved questions. " +
    (mode === "autonomous"
      ? "Infer missing details and proceed unless essential input is unavailable."
      : mode === "balanced"
        ? "Only interrupt for material ambiguity that changes the result. Infer minor details and proceed for clear requests."
        : "Invite collaboration for consequential creative decisions and explain tradeoffs. Proceed directly for simple or fully specified tasks.") +
    " When needed call ask_user once, grouping related decisions. Do not repeat the form in prose. If asked to decide, use your best judgment."
  );
}
