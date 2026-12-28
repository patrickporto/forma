import { z } from "zod";
export const azurePackage = "@azure-devops/mcp@2.11.1";
export const packageId = z
  .string()
  .max(160)
  .regex(/^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*@\d+\.\d+\.\d+$/);
const spec = z
  .object({
    pkg: packageId,
    args: z
      .array(
        z
          .string()
          .max(300)
          .regex(/^[^\0]*$/),
      )
      .max(24),
    variable: z
      .string()
      .regex(/^[A-Z][A-Z0-9_]*(TOKEN|KEY|SECRET)$/)
      .optional(),
    project: z
      .string()
      .max(100)
      .regex(/^[^\0]*$/)
      .optional(),
    cli: z.boolean().optional(),
  })
  .strict()
  .refine((s) =>
    s.pkg === azurePackage
      ? s.args.length === 1 && /^[a-z0-9][a-z0-9-]{0,49}$/i.test(s.args[0])
      : !s.cli && !s.project,
  );
export function localSpec(url: string) {
  if (!url.startsWith("stdio:")) return;
  try {
    return spec.parse(JSON.parse(decodeURIComponent(url.slice(6))));
  } catch {
    return;
  }
}
export function stdioUrl(value: z.infer<typeof spec>) {
  return "stdio:" + encodeURIComponent(JSON.stringify(value));
}
