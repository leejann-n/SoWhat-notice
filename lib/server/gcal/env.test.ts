import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { googleCreds, missingGoogleConfig } from "./env";

const saved = { ...process.env };
beforeEach(() => {
  process.env.GOOGLE_CLIENT_ID = "cid";
  process.env.GOOGLE_CLIENT_SECRET = "csecret";
  process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
});
afterEach(() => {
  process.env = { ...saved };
});

describe("missingGoogleConfig (구글 캘린더 서버 설정)", () => {
  it("모두 있으면 빈 배열이고 googleCreds도 값이 있다", () => {
    expect(missingGoogleConfig()).toEqual([]);
    expect(googleCreds()).toEqual({ clientId: "cid", clientSecret: "csecret" });
  });
  it("없는 설정의 이름만 돌려준다", () => {
    delete process.env.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_SECRET = "  ";
    delete process.env.TOKEN_ENCRYPTION_KEY;
    expect(missingGoogleConfig()).toEqual(["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "TOKEN_ENCRYPTION_KEY"]);
    expect(googleCreds()).toBeNull();
  });
  it("암호화 키가 있어도 32바이트가 아니면 형식 오류로 따로 알려 준다", () => {
    process.env.TOKEN_ENCRYPTION_KEY = Buffer.from("too-short").toString("base64");
    expect(missingGoogleConfig()).toEqual(["TOKEN_ENCRYPTION_KEY(형식 오류)"]);
    expect(googleCreds()).toBeNull();
  });
  it("이름만 돌려주고 값은 포함하지 않는다", () => {
    process.env.TOKEN_ENCRYPTION_KEY = "secret-value-not-a-key";
    expect(JSON.stringify(missingGoogleConfig())).not.toContain("secret-value");
  });
});
