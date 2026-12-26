import type { Persona } from "./personas";
export const traits = [
  "creativity",
  "formality",
  "initiative",
  "detail",
] as const;
export const fields = {
  expert: ["skills", "knowledge", "tools", "constraints"],
  character: ["appearance", "mannerisms", "relationships", "world"],
} as const;
export function importCard(input: any): Persona {
  const data = input?.data ?? input;
  const own = data?.extensions?.forma ?? data;
  if (
    typeof data?.name !== "string" ||
    typeof (own.identity ?? data.description) !== "string"
  )
    throw Error("Invalid persona card");
  const out: any = {
    name: data.name.slice(0, 80),
    mode: own.mode === "expert" ? "expert" : "character",
    identity: (own.identity ?? data.description).slice(0, 2000),
    behavior: String(own.behavior ?? data.personality ?? "").slice(0, 3000),
    greeting: String(own.greeting ?? data.first_mes ?? "").slice(0, 500),
    example: String(own.example ?? data.mes_example ?? "").slice(0, 1500),
    world: String(own.world ?? data.scenario ?? "").slice(0, 1000),
  };
  for (const key of [...fields.expert, ...fields.character, "summary"])
    if (typeof own[key] === "string")
      out[key] = own[key].slice(0, key === "summary" ? 160 : 1000);
  for (const key of traits)
    if (Number.isInteger(own[key]) && own[key] >= 0 && own[key] <= 100)
      out[key] = own[key];
  for (const key of ["portrait", "cover"])
    if (
      /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(own[key]) &&
      own[key].length <= 500000
    )
      out[key] = own[key];
  return out;
}
export function exportCard(profile: Persona, format: string) {
  const p = importCard(profile);
  if (format === "JSON") return p;
  return {
    spec: format === "V3" ? "chara_card_v3" : "chara_card_v2",
    spec_version: format === "V3" ? "3.0" : "2.0",
    data: {
      name: p.name,
      description: p.identity,
      personality: p.behavior,
      scenario: p.world ?? "",
      first_mes: p.greeting,
      mes_example: p.example,
      creator_notes: "",
      system_prompt: "",
      post_history_instructions: "",
      alternate_greetings: [],
      tags: [],
      creator: "Forma",
      character_version: "1",
      extensions: { forma: p },
    },
  };
}
