import legacyPolyfills from "rollup-plugin-node-polyfills";
import type { Plugin } from "vite";
import { isArray, isRecord, InvalidInputError } from "../src/utils/guards.ts";

function isStringArray(value: unknown): value is string[] {
  return isArray(value) && value.every((item) => typeof item === "string");
}

interface LegacySourceMap {
  mappings: string;
  version: number;
  names: string[];
  sources: (string | null)[];
}

function isNullableStringArray(value: unknown): value is (string | null)[] {
  return (
    isArray(value) &&
    value.every((item) => item === null || typeof item === "string")
  );
}

function isSourceMap(value: unknown): value is LegacySourceMap | string | null {
  if (value === null || typeof value === "string") return true;
  if (!isRecord(value)) return false;
  return (
    typeof value.mappings === "string" &&
    typeof value.version === "number" &&
    isStringArray(value.names) &&
    isNullableStringArray(value.sources) &&
    (value.file === undefined ||
      value.file === null ||
      typeof value.file === "string") &&
    (value.sourceRoot === undefined || typeof value.sourceRoot === "string") &&
    (value.sourcesContent === undefined ||
      isNullableStringArray(value.sourcesContent)) &&
    (value.x_google_ignoreList === undefined ||
      (isArray(value.x_google_ignoreList) &&
        value.x_google_ignoreList.every((item) => typeof item === "number")))
  );
}

function isTransformResult(value: unknown): value is {
  code: string;
  map?: LegacySourceMap | string | null | undefined;
} {
  return (
    isRecord(value) &&
    typeof value.code === "string" &&
    (value.map === undefined || isSourceMap(value.map))
  );
}

// `process.env.NODE_ENV` reads, not assignments.
const NODE_ENV_READ = /\bprocess\.env\.NODE_ENV\b(?!\s*=[^=])/g;

/**
 * Adapt the legacy hook signatures and validate their untyped results.
 *
 * The polyfill injects a module-local `process` into dependency code. Vite 8
 * applies `define` after plugin transforms, so it can no longer fold
 * `process.env.NODE_ENV` once that binding exists, and React would ship its
 * development build next to the production one. The mode is therefore
 * substituted before the injection, as Vite 7's define plugin did.
 */
export function nodePolyfills(mode: string): Plugin {
  const plugin = legacyPolyfills();
  const nodeEnv = JSON.stringify(
    mode === "production" ? "production" : "development",
  );
  return {
    name: plugin.name,
    resolveId(source, importer) {
      const result: unknown = plugin.resolveId(source, importer ?? "");
      if (result === null) return null;
      if (
        !isRecord(result) ||
        typeof result.id !== "string" ||
        typeof result.moduleSideEffects !== "boolean"
      )
        throw new InvalidInputError("Invalid polyfill resolution");
      return { id: result.id, moduleSideEffects: result.moduleSideEffects };
    },
    load(id) {
      return plugin.load(id);
    },
    transform(code, id) {
      // The injection hook uses Rollup's context for parsing and sourcemaps.
      const result: unknown = plugin.transform.call(
        this,
        code.replace(NODE_ENV_READ, nodeEnv),
        id,
      );
      if (result === null || result === undefined || typeof result === "string")
        return result;
      if (!isTransformResult(result))
        throw new InvalidInputError("Invalid polyfill transform");
      // Legacy sourcemaps contain null entries. The bundler accepts their
      // JSON form.
      if (result.map === undefined) return { code: result.code };
      return {
        code: result.code,
        map:
          typeof result.map === "object" && result.map !== null
            ? JSON.stringify(result.map)
            : result.map,
      };
    },
  };
}
