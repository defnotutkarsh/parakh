import assert from "node:assert/strict";
import { describe, it } from "node:test";

type TurnTokenModule = typeof import("../src/lib/turn-token");
const { CALL_TOKEN_TTL_MS, readCallToken, signCallToken, startCallTicket } = (await import(
  new URL("../src/lib/turn-token.ts", import.meta.url).href
)) as TurnTokenModule;

const SECRET = "test-server-key";
const NOW = 1_800_000_000_000;

describe("signed call token", () => {
  it("round-trips the turn count and gives every call its own id", () => {
    const ticket = startCallTicket(NOW);
    assert.equal(ticket.turnCount, 0);
    assert.notEqual(ticket.callId, startCallTicket(NOW).callId);

    const token = signCallToken({ ...ticket, turnCount: 3 }, SECRET);
    assert.deepEqual(readCallToken(token, SECRET, NOW), { ...ticket, turnCount: 3 });
    assert.equal(token.includes(SECRET), false);
  });

  it("rejects a token whose turn count was edited", () => {
    const token = signCallToken({ ...startCallTicket(NOW), turnCount: 7 }, SECRET);
    const [body, signature] = token.split(".");
    const edited = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    edited.turnCount = 0;
    const forged = `${Buffer.from(JSON.stringify(edited)).toString("base64url")}.${signature}`;
    assert.equal(readCallToken(forged, SECRET, NOW), null);
  });

  it("rejects missing, malformed, foreign and expired tokens", () => {
    const token = signCallToken(startCallTicket(NOW), SECRET);
    for (const bad of [undefined, null, 5, "", "abc", "a.b", `${token}x`, `${token}.x`]) {
      assert.equal(readCallToken(bad, SECRET, NOW), null);
    }
    assert.equal(readCallToken(token, "another-key", NOW), null);
    assert.notEqual(readCallToken(token, SECRET, NOW + CALL_TOKEN_TTL_MS - 1), null);
    assert.equal(readCallToken(token, SECRET, NOW + CALL_TOKEN_TTL_MS), null);
  });
});
