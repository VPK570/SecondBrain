import { describe, expect, it } from "vitest";
import { urlBase64ToUint8Array } from "./client";

describe("urlBase64ToUint8Array", () => {
  it("decodes base64url without padding", () => {
    // "hello?>" → base64 "aGVsbG8/Pg==" → base64url "aGVsbG8_Pg"
    expect(Array.from(urlBase64ToUint8Array("aGVsbG8_Pg"))).toEqual([104, 101, 108, 108, 111, 63, 62]);
  });
});
