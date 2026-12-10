import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decryptToken, encryptToken, isCryptoConfigured, makeState, newNonce, readState } from "./crypto";

const original = process.env.TOKEN_ENCRYPTION_KEY;
beforeEach(() => {
  process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
});
afterEach(() => {
  process.env.TOKEN_ENCRYPTION_KEY = original;
});

describe("토큰 암호화", () => {
  it("암호화한 값을 풀면 원래 값이고, 같은 글도 매번 다른 암호문이다", () => {
    const a = encryptToken("1//refresh-token");
    expect(a).not.toContain("refresh-token");
    expect(decryptToken(a)).toBe("1//refresh-token");
    expect(encryptToken("1//refresh-token")).not.toBe(a);
  });
  it("바뀐 암호문·다른 키는 풀리지 않는다", () => {
    const stored = encryptToken("secret");
    const parts = stored.split(".");
    expect(() => decryptToken([parts[0], parts[1], parts[2], Buffer.from("x").toString("base64url")].join("."))).toThrow();
    process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    expect(() => decryptToken(stored)).toThrow();
    expect(() => decryptToken("garbage")).toThrow();
  });
  it("키가 없거나 32바이트가 아니면 오류", () => {
    process.env.TOKEN_ENCRYPTION_KEY = "";
    expect(isCryptoConfigured()).toBe(false);
    expect(() => encryptToken("x")).toThrow();
    process.env.TOKEN_ENCRYPTION_KEY = Buffer.from("short").toString("base64");
    expect(isCryptoConfigured()).toBe(false);
  });
  it("패딩(=)이 없는 base64 키도 쓴다", () => {
    process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64").replace(/=+$/, "");
    expect(decryptToken(encryptToken("ok"))).toBe("ok");
  });
});

describe("OAuth state", () => {
  const now = 1_800_000_000_000;
  it("서명한 사용자와 nonce를 돌려준다", () => {
    const nonce = newNonce();
    expect(readState(makeState("u1", nonce, now), now + 1000)).toEqual({ userId: "u1", nonce });
  });
  it("10분이 지났거나 미래 값이면 거절", () => {
    const state = makeState("u1", "n", now);
    expect(readState(state, now + 11 * 60 * 1000)).toBeNull();
    expect(readState(makeState("u1", "n", now + 5 * 60 * 1000), now)).toBeNull();
  });
  it("내용을 바꾸거나 다른 키로 서명하면 거절", () => {
    const state = makeState("u1", "n", now);
    const [payload, sig] = state.split(".");
    const forged = Buffer.from(JSON.stringify({ u: "victim", n: "n", t: now })).toString("base64url");
    expect(readState(`${forged}.${sig}`, now)).toBeNull();
    expect(readState(`${payload}.x${sig}`, now)).toBeNull();
    process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    expect(readState(state, now)).toBeNull();
    expect(readState(null, now)).toBeNull();
    expect(readState("abc", now)).toBeNull();
  });
});
