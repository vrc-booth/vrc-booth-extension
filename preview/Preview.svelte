<script lang="ts">
  import { onMount } from "svelte";
  import { QueryClientProvider } from "@tanstack/svelte-query";
  import { Toaster } from "@vrc-booth/ui";
  import { IconHeart } from "@tabler/icons-svelte";
  import ReviewBoard from "@/components/ReviewBoard.svelte";
  import { createReviewQueryClient } from "@/components/review/queryClient";
  import CommentCountButton from "@/components/review/CommentCountButton.svelte";
  import { registerReviewBoard } from "@/components/review/reviewBoardFocus";
  import AccountPanel from "@/entrypoints/user.sidepanel/App.svelte";
  import {
    ACCOUNT_EVENT,
    PREVIEW_EVENT,
    resetScenario,
    state as mockState,
    type PreviewScenario,
  } from "./mocks/state";
  import { setLocale, type PreviewLocale } from "./mocks/i18n";

  const queryClient = createReviewQueryClient({ retry: false });
  const scenarios = [
    {
      id: "signed-out",
      title: "로그아웃 · Reviews",
      description: "로그인 안내와 상품 리뷰",
    },
    {
      id: "signed-in",
      title: "로그인 · Write",
      description: "평점 선택과 리뷰 작성·수정·삭제",
    },
    {
      id: "account",
      title: "계정 · Account",
      description: "사용자명 저장과 내 리뷰",
    },
    { id: "empty", title: "빈 상태 · Empty", description: "리뷰가 없는 상품" },
  ] as const;
  const requested = new URLSearchParams(location.search).get("state");
  const initialScenario =
    scenarios.find((s) => s.id === requested)?.id ?? "signed-out";
  let scenario = $state<PreviewScenario>(initialScenario);
  let locale = $state<PreviewLocale>("ko");
  let revision = $state(0);
  let signedIn = $state(false);
  let accountVisible = $state(false);
  resetScenario(initialScenario);
  signedIn = mockState.signedIn;
  accountVisible = initialScenario === "account";

  onMount(() => {
    const update = () => {
      signedIn = mockState.signedIn;
    };
    const openAccount = () => {
      accountVisible = true;
    };
    window.addEventListener(PREVIEW_EVENT, update);
    window.addEventListener(ACCOUNT_EVENT, openAccount);
    return () => {
      window.removeEventListener(PREVIEW_EVENT, update);
      window.removeEventListener(ACCOUNT_EVENT, openAccount);
    };
  });

  function chooseScenario(next: PreviewScenario) {
    resetScenario(next);
    queryClient.clear();
    scenario = next;
    signedIn = mockState.signedIn;
    accountVisible = next === "account";
    revision++;
    const url = new URL(location.href);
    url.searchParams.set("state", next);
    history.replaceState({}, "", url);
  }

  function reviewHost(host: HTMLElement) {
    registerReviewBoard({ host, root: host });
    return { destroy: () => registerReviewBoard(null) };
  }
</script>

<div class="preview-shell">
  <header class="preview-header">
    <div class="preview-wordmark">
      <span aria-hidden="true" class="preview-logo">B<span>+</span></span>
      <div>
        BoothPlus
        <p>LOCAL DESIGN PREVIEW</p>
      </div>
    </div>
    <span class="preview-local-badge">합성 데이터 · SIMULATED</span>
  </header>
  <main class="preview-main">
    <section class="preview-intro">
      <p class="preview-eyebrow">EXTENSION WORKSPACE / 01</p>
      <h1>리뷰를 더 편하게,<br /><span>계정 관리는 더 명확하게.</span></h1>
      <p class="preview-subtitle">
        실제 Svelte 화면을 예시 데이터로 살펴보세요. 외부 서비스에 연결하지
        않습니다.
      </p>
    </section>
    <section class="preview-controls" aria-label="Preview controls">
      <div class="preview-tabs" role="group" aria-label="Preview scenario">
        {#each scenarios as item (item.id)}
          <button
            id={"tab-" + item.id}
            aria-pressed={scenario === item.id}
            onclick={() => chooseScenario(item.id)}>{item.title}</button
          >
        {/each}
      </div>
      <label class="preview-language"
        >언어
        <select
          aria-label="UI language"
          bind:value={locale}
          onchange={(event) => {
            setLocale(event.currentTarget.value as PreviewLocale);
            revision++;
          }}
        >
          <option value="ko">한국어</option><option value="en">English</option
          ><option value="ja">日本語</option>
        </select>
      </label>
    </section>
    <div class="preview-stage-top">
      <p>{scenarios.find((item) => item.id === scenario)?.description}</p>
      <button onclick={() => chooseScenario(scenario)}>예시 초기화 ↺</button>
    </div>
    <section
      id="preview-content"
      aria-labelledby={"tab-" + scenario}
      class:is-account={accountVisible}
      class="preview-stage"
    >
      <div class="preview-surface-label">
        <span
          >{accountVisible
            ? "실제 사이드 패널 · Account settings"
            : "실제 콘텐츠 화면 · Review board"}</span
        ><span>{signedIn ? "● Simulated signed in" : "○ Signed out"}</span>
      </div>
      <QueryClientProvider client={queryClient}>
        {#key revision}
          {#if accountVisible}
            <div class="preview-account"><AccountPanel /></div>
          {:else}
            <div class="preview-board booth-content">
              <div
                class="mb-6 flex items-center gap-2"
                aria-label="하트 옆 리뷰 수 미리보기"
              >
                <div
                  class="inline-flex h-12 items-center gap-1 rounded-lg border-2 border-booth-edge-strong bg-booth-paper px-3 text-sm text-booth-subtle"
                  aria-label="하트 버튼 모양 예시"
                >
                  <IconHeart size={24} stroke={1.5} />
                </div>
                <CommentCountButton />
              </div>
              <div use:reviewHost><ReviewBoard /></div>
            </div>
          {/if}
        {/key}
        <Toaster dark={false} />
      </QueryClientProvider>
      {#if accountVisible && scenario !== "account"}<button
          class="preview-back"
          onclick={() => (accountVisible = false)}
          >← 리뷰로 돌아가기 · Back to reviews</button
        >{/if}
    </section>
  </main>
</div>
