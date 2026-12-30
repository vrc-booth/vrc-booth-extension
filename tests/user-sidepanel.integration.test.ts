// @vitest-environment happy-dom
import { focusManager, type QueryClient } from "@tanstack/svelte-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AuthToken, UserProfile } from "@/components/review/types";
import { COMMENTS_PAGE_SIZE } from "@/components/review/constants";
import { createReviewQueryClient } from "@/components/review/queryClient";
import App from "@/entrypoints/user.sidepanel/App.svelte";
import QueryHarness from "./fixtures/QueryHarness.svelte";
import { act, createRoot, type Root } from "./fixtures/svelte-runtime";

const storage = vi.hoisted(() => ({
  getValue: vi.fn(),
  watch: vi.fn(),
}));
vi.mock("@/utils/storage", () => ({ authTokenStorage: storage }));
vi.mock("@/components/review/messaging", () => ({ sendMessage: vi.fn() }));
vi.mock("#i18n", () => ({
  i18n: { t: (key: string) => key },
}));

type SessionChange = (value: AuthToken | null, previous: AuthToken | null) => void;
const listeners = new Set<SessionChange>();
const tokensFor = (id: string): AuthToken => ({
  sessionId: id,
  accessToken: id,
  refreshToken: `refresh-${id}`,
});
const profileFor = (id: string): UserProfile => ({
  id,
  username: `Username ${id}`,
  discord: `Discord ${id}`,
  adult: false,
  autoCollapse: false,
  admin: false,
  bio: "",
});
const response = (json: unknown) => Response.json(json);
const reviewFor = (id: string, page: number) => ({
  id: `${id}-${page}`,
  content: `Review ${id} page ${page}`,
  score: 8,
  user: { id, username: `Username ${id}` },
  updatedAt: "2026-01-01T12:00:00.000Z",
});

let tokens: AuthToken | null;
let profiles: Record<string, UserProfile>;
let failReviews: boolean;
let pendingPut: Promise<Response> | undefined;
let client: QueryClient;
let container: HTMLDivElement;
let root: Root;
const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input));
  const id = new Headers(init?.headers).get("Authorization")?.replace("Bearer ", "");
  if (!id || !profiles[id]) return new Response(null, { status: 401 });

  if (url.pathname === "/api/user/me") return response(profiles[id]);
  if (url.pathname === "/api/v2/review/my") {
    if (failReviews) return new Response("temporary error", { status: 503 });
    return response({
      count: COMMENTS_PAGE_SIZE + 1,
      reviews: [reviewFor(id, Number(url.searchParams.get("page")))],
    });
  }
  if (url.pathname === "/api/user/username" && init?.method === "PUT") {
    if (pendingPut) return pendingPut;
    profiles[id] = { ...profiles[id], username: JSON.parse(String(init.body)).username };
    return new Response(null, { status: 204 });
  }
  throw new Error(`Unexpected synthetic fetch: ${url.pathname}`);
});

const switchSession = (next: AuthToken | null) => {
  const previous = tokens;
  tokens = next;
  for (const listener of listeners) listener(next, previous);
};
const input = () => container.querySelector<HTMLInputElement>("#username")!;
const saveButton = () => container.querySelector<HTMLButtonElement>("form button[type=submit]")!;
const changeUsername = (value: string) => act(() => {
  input().value = value;
  input().dispatchEvent(new Event("input", { bubbles: true }));
});
const submit = () => act(() => {
  saveButton().form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
});
const tap = (label: string) => act(() => {
  const button = Array.from(container.querySelectorAll("button")).find(
    (candidate) => candidate.getAttribute("aria-label") === label || candidate.textContent?.trim() === label,
  );
  expect(button).toBeDefined();
  button!.click();
});
const waitFor = (check: () => void) =>
  vi.waitFor(async () => { await act(() => {}); check(); });
const mount = async () => {
  await act(() => root.render(QueryHarness, { client, Child: App }));
  await waitFor(() => expect(input()?.value).toBe("Username A"));
};
const usernameWrites = () => fetchMock.mock.calls.filter(
  ([url, init]) => String(url).endsWith("/api/user/username") && init?.method === "PUT",
);

beforeEach(() => {
  tokens = tokensFor("A");
  profiles = { A: profileFor("A"), B: profileFor("B") };
  failReviews = false;
  pendingPut = undefined;
  fetchMock.mockClear();
  listeners.clear();
  storage.getValue.mockImplementation(async () => tokens);
  storage.watch.mockImplementation((listener: SessionChange) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  });
  vi.stubGlobal("fetch", fetchMock);
  focusManager.setFocused(true);
  client = createReviewQueryClient({ retry: false });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(() => root.unmount());
  client.clear();
  container.remove();
  focusManager.setFocused(undefined);
  vi.unstubAllGlobals();
});

it("preserves a dirty username and the review page after the same account refetches on focus", async () => {
  await mount();
  await waitFor(() => expect(container.textContent).toContain("Review A page 1"));
  await tap("userComments.next");
  await waitFor(() => expect(container.textContent).toContain("Review A page 2"));
  await changeUsername("In-progress edit");
  profiles.A = { ...profiles.A, username: "Changed on server" };
  await act(async () => {
    await client.invalidateQueries({ queryKey: ["userProfile"], refetchType: "none" });
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await waitFor(() => expect(client.getQueryData<UserProfile>(["userProfile"])?.username).toBe("Changed on server"));
  expect(input().value).toBe("In-progress edit");
  expect(container.textContent).toContain("Review A page 2");
  await submit();
  await waitFor(() => expect(container.textContent).toContain("userPanel.statuses.usernameSaved"));
  expect(profiles.A.username).toBe("In-progress edit");
  expect(input().value).toBe("In-progress edit");
  expect(container.textContent).toContain("Review A page 2");
});

it("shows a review load failure instead of an empty-result message and retries that page", async () => {
  failReviews = true;
  await mount();
  await waitFor(() => {
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("messages.fetchReviewFailed");
  });
  expect(container.textContent).not.toContain("userComments.empty");
  expect(container.textContent).not.toContain("userComments.total");
  failReviews = false;
  await tap("reviewBoard.retry");
  await waitFor(() => expect(container.textContent).toContain("Review A page 1"));
  expect(container.querySelector('[role="alert"]')).toBeNull();
});

it("does not send an old account's draft with a new account's token, even before the storage event arrives", async () => {
  await mount();
  await changeUsername("A private edit");
  const previous = tokens;
  tokens = tokensFor("B");
  await submit();
  await waitFor(() => expect(container.textContent).toContain("userPanel.statuses.usernameError"));
  expect(usernameWrites()).toHaveLength(0);
  await act(() => { for (const listener of listeners) listener(tokens, previous); });
  await waitFor(() => expect(input()?.value).toBe("Username B"));
  expect(container.textContent).not.toContain("userPanel.statuses.usernameError");
});

it("aborts a pending save on account switch and never gives the next account the old success notice", async () => {
  let release!: (result: Response) => void;
  pendingPut = new Promise((resolve) => { release = resolve; });
  await mount();
  await waitFor(() => expect(container.textContent).toContain("Review A page 1"));
  await tap("userComments.next");
  await waitFor(() => expect(container.textContent).toContain("Review A page 2"));
  await changeUsername("A private edit");
  await submit();
  await waitFor(() => expect(usernameWrites()).toHaveLength(1));
  const sent = usernameWrites()[0][1];
  expect(new Headers(sent?.headers).get("Authorization")).toBe("Bearer A");
  await act(() => switchSession(tokensFor("B")));
  await waitFor(() => expect(input()?.value).toBe("Username B"));
  await waitFor(() => expect(container.textContent).toContain("Review B page 1"));
  expect(saveButton().disabled).toBe(false);
  expect(sent?.signal?.aborted).toBe(true);

  const oldMutation = client.getMutationCache().getAll()[0];
  await act(() => release(new Response(null, { status: 204 })));
  await waitFor(() => expect(oldMutation.state.status).toBe("error"));
  expect(container.textContent).not.toMatch(/userPanel\.statuses\.(usernameError|usernameSaved)/);
  expect(profiles.B.username).toBe("Username B");
});
