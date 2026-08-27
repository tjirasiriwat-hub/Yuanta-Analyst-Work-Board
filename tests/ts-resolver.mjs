// Lets `node --test` run the TypeScript sources directly: Node strips types on
// its own, but not the extensionless imports the app uses, so resolve those to
// their .ts file here.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) {
    for (const suffix of [".ts", ".tsx", "/index.ts"]) {
      try {
        const candidate = new URL(specifier + suffix, context.parentURL);
        if (existsSync(fileURLToPath(candidate))) {
          return nextResolve(specifier + suffix, context);
        }
      } catch {
        // Fall through to the default resolver.
      }
    }
  }
  return nextResolve(specifier, context);
}
