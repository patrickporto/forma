import { AsyncLocalStorage } from "node:async_hooks";
import { readLanguage, setLanguageResolver, type Language } from "./i18n";
const languages = new AsyncLocalStorage<Language>();
export const requestLanguage = () => languages.getStore() ?? "en";
setLanguageResolver(requestLanguage);
export function localized<T>(request: Request, handle: () => T) {
  return languages.run(
    readLanguage(request.headers.get("cookie") ?? ""),
    handle,
  );
}
// Never send a heartbeat before the route has performed its HTTP status checks.
export async function* localizedStream<T, R>(
  request: Request,
  stream: AsyncGenerator<T, R, unknown>,
  heartbeatMs = 15000,
) {
  const next = () => localized(request, () => stream.next());
  let step = await next();
  let pending: ReturnType<typeof next> | undefined;
  try {
    while (!step.done) {
      yield step.value;
      pending = next();
      for (;;) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const result = await Promise.race([
          pending,
          new Promise<null>((resolve) => {
            timer = setTimeout(() => resolve(null), heartbeatMs);
          }),
        ]).finally(() => clearTimeout(timer));
        if (result) {
          step = result;
          pending = undefined;
          break;
        }
        yield '{"heartbeat":true}\n';
      }
    }
    return step.value;
  } finally {
    // Resume the one outstanding pull, even if a browser left during a heartbeat.
    if (!step.done)
      void localized(request, async () => {
        if (pending && (await pending).done) return;
        while (!(await stream.next()).done) {}
      }).catch(() => console.warn("Disconnected response could not finish"));
  }
}
