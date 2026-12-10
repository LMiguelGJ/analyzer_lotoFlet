import { afterEach, describe, expect, it, vi } from "vitest";
import { createSeguimiento, deleteSeguimiento, getSeguimiento, listSeguimientos, renameSeguimiento } from "./seguimientos";

afterEach(() => vi.unstubAllGlobals());
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("seguimientos API", () => {
  it("sends the exact payloads and encodes identifiers", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => response({}));
    vi.stubGlobal("fetch", fetchMock);
    await listSeguimientos({ offset: 20, limit: 10 });
    await createSeguimiento("Mi seguimiento", "lab-1");
    await getSeguimiento("a/b");
    await renameSeguimiento("a/b", "Otro");
    await deleteSeguimiento("a/b");
    const calls = fetchMock.mock.calls;
    expect(calls.map((call) => call[0])).toEqual([
      "/api/v1/seguimientos?offset=20&limit=10",
      "/api/v1/seguimientos",
      "/api/v1/seguimientos/a%2Fb",
      "/api/v1/seguimientos/a%2Fb",
      "/api/v1/seguimientos/a%2Fb",
    ]);
    expect(calls[1][1]).toMatchObject({ method: "POST", body: JSON.stringify({ name: "Mi seguimiento", laboratory_id: "lab-1" }) });
    expect(calls[3][1]).toMatchObject({ method: "PATCH", body: JSON.stringify({ name: "Otro" }) });
    expect(calls[4][1]).toMatchObject({ method: "DELETE" });
  });
});
