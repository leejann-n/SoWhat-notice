// @vitest-environment node
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

describe("웹 앱 manifest", () => {
  it("이름·시작 주소·192/512 아이콘이 있다", () => {
    const m = manifest();
    expect(m.name).toBe("SoWhat? 그래서 뭐 해?");
    expect(m.short_name).toBe("그래서 뭐 해?");
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
    expect(m.icons?.map((i) => [i.src, i.sizes])).toEqual([
      ["/brand/icon-192.png", "192x192"],
      ["/brand/icon-512.png", "512x512"],
    ]);
  });
});
