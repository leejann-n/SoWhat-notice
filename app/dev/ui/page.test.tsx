// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import UiShowcasePage from "./page";

afterEach(() => vi.unstubAllEnvs());

describe("/dev/ui", () => {
  it.each(["production", "test"])("%s에서는 404", async (env) => {
    vi.stubEnv("NODE_ENV", env);
    expect(() => UiShowcasePage()).toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });

  it("development에서만 열린다", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(() => UiShowcasePage()).not.toThrow();
  });
});
