import { QueryClient } from "@tanstack/svelte-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findProductForCurrentPage } from "./api";
import { productQueryOptionsForUrl } from "./queries/useProductQuery";
import { publicReviewOptions } from "./queries/useProductCommentsQuery";

vi.mock("@/utils/storage", () => ({ authTokenStorage: { getValue: async () => null } }));
vi.mock("./messaging", () => ({ sendMessage: vi.fn() }));

const fetchMock = vi.fn<typeof fetch>();
const apiOrigin = "https://vrc-booth.com/api";
const oldPage = "https://booth.pm/ko/items/123";
const newPage = "https://booth.pm/ko/items/1234";
const missing = () => new Response("not found", { status: 404 });
const item = (id: string, url = `https://booth.pm/ja/items/${id}`) => ({ id, url });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); });

it("forwards public review cancellation to the HTTP request", async () => {
  const client = new QueryClient();
  const options = publicReviewOptions("123");
  fetchMock.mockImplementationOnce((_url, init) => new Promise<Response>((_, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
  }));
  const pending = client.prefetchInfiniteQuery(options);
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
  const signal = fetchMock.mock.calls[0][1]?.signal;
  expect(signal?.aborted).toBe(false);
  await client.cancelQueries({ queryKey: options.queryKey, exact: true });
  expect(signal?.aborted).toBe(true);
  await pending;
  client.clear();
});

describe("exact BOOTH product resolution", () => {
  it.each(["zh-TW", "JA"])("accepts the %s locale on item routes", async (locale) => {
    const product = item("123");
    fetchMock.mockResolvedValueOnce(Response.json({ product }));
    await expect(findProductForCurrentPage(`https://booth.pm/${locale}/items/123`)).resolves.toEqual(product);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("accepts the same item on the main domain, shop and localized routes", async () => {
    const product = item("123", "https://maker-2.booth.pm/ja/items/123");
    fetchMock.mockResolvedValueOnce(Response.json({ product }));
    await expect(findProductForCurrentPage("https://booth.pm/zh-tw/items/123/?ref=secret#photo")).resolves.toEqual(product);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe(`${apiOrigin}/product/123`);
  });

  it("checks the entire ID and valid URL rather than a matching path prefix", async () => {
    fetchMock.mockResolvedValueOnce(missing()).mockResolvedValueOnce(Response.json({
      products: [
        item("1234"),
        item("123", "https://booth.pm/ja/items/1234"),
        item("1234", "https://booth.pm/ja/items/123"),
        item("123", "https://booth.pm.example.test/ja/items/123"),
        item("123", "https://booth.pm/ja/items/123/reviews"),
      ],
    }));
    await expect(findProductForCurrentPage(oldPage)).resolves.toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${apiOrigin}/product/123`, `${apiOrigin}/product/search?limit=1&query=123`,
    ]);
  });

  it("allows a validated exact numeric fallback after a missing direct record", async () => {
    const exact = item("123", "https://www.booth.pm/en/items/123/#images");
    fetchMock.mockResolvedValueOnce(missing()).mockResolvedValueOnce(Response.json({ products: [exact] }));
    await expect(findProductForCurrentPage("https://maker.booth.pm/items/123")).resolves.toEqual(exact);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects a contradictory direct product and fallback from another explicit shop", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ product: item("1234") }))
      .mockResolvedValueOnce(Response.json({ products: [item("123", "https://other.booth.pm/items/123")] }));
    await expect(findProductForCurrentPage("https://maker.booth.pm/items/123")).resolves.toBeNull();
  });

  it.each([
    "https://example.test/items/123",
    "https://booth.pm.example.test/items/123",
    "https://booth.pm@elsewhere.test/items/123",
    "https://other.booth.pm:8443/items/123",
    "https://booth.pm/account/items/123",
    "https://booth.pm/JA/ITEMS/123",
    "https://booth.pm/zh-TW/123",
    "https://booth.pm/items/123/reviews",
    "https://booth.pm/ja/items/123abc",
    "https://booth.pm/ja/items/0",
  ])("does not request an unverified product route: %s", async (url) => {
    await expect(findProductForCurrentPage(url)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("pins old and new navigation to their own query keys through delayed fallback", async () => {
    const client = new QueryClient();
    let finishOld!: (response: Response) => void;
    const delayed = new Promise<Response>((resolve) => { finishOld = resolve; });
    const oldResult = item("123");
    const newResult = item("1234");
    fetchMock.mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith("/123")) return delayed;
      if (path.endsWith("/1234")) return Response.json({ product: newResult });
      if (String(url).endsWith("limit=1&query=123")) return Response.json({ products: [oldResult] });
      throw new Error(`Unexpected product lookup ${String(url)}`);
    });
    vi.stubGlobal("window", { location: new URL(oldPage) });
    const oldOptions = productQueryOptionsForUrl(window.location.href);
    const previous = client.fetchQuery(oldOptions);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());

    vi.stubGlobal("window", { location: new URL(newPage) });
    const newOptions = productQueryOptionsForUrl(window.location.href);
    await expect(client.fetchQuery(newOptions)).resolves.toEqual(newResult);
    finishOld(missing());
    await expect(previous).resolves.toEqual(oldResult);
    expect(client.getQueryData(oldOptions.queryKey)).toEqual(oldResult);
    expect(client.getQueryData(newOptions.queryKey)).toEqual(newResult);
    client.clear();
  });

  it("forwards abort and does not run a fallback for an abandoned lookup", async () => {
    const controller = new AbortController();
    let finish!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => { finish = resolve; }));
    const pending = findProductForCurrentPage(oldPage, controller.signal);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(fetchMock.mock.calls[0][1]?.signal).toBe(controller.signal);
    controller.abort();
    finish(missing());
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
