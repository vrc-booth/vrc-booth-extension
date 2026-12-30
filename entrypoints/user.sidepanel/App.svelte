<script lang="ts">
  import { COMMENTS_PAGE_SIZE } from "@/components/review/constants";
  import { captureReviewSession, updateUsername } from "@/components/review/api";
  import type { AuthToken, UserProfile } from "@/components/review/types";
  import { authTokenStorage } from "@/utils/storage";
  import { onMount, untrack } from "svelte";
  import {
    PRIMARY_BUTTON_CLASS,
    SMALL_PRIMARY_BUTTON_CLASS,
  } from "@/components/ui/buttons";
  import { createMutation, useQueryClient } from "@tanstack/svelte-query";
  import { Alert, Block } from "@vrc-booth/ui";
  import {
    useMyCommentsQuery,
    useUserProfileQuery,
  } from "@/components/review/queries";
  import UserCommentsList from "@/components/review/components/UserCommentsList.svelte";
  import { i18n } from "#i18n";

  type Status = {
    message: string;
    variant: "success" | "error";
  } | null;

  const queryClient = useQueryClient();
  const profileQuery = useUserProfileQuery();

  type UsernameSave = {
    value: string;
    userId: string;
    generation: string;
    controller: AbortController;
  };

  let draft = $state<string | null>(null);
  let page = $state(1);
  let status: Status = $state(null);
  let activeSave = $state.raw<UsernameSave | null>(null);
  let sessionGeneration = $state<string | null | undefined>();
  let sessionUnavailable = $state(false);
  let blockedProfile = $state.raw<UserProfile | null | undefined>();
  let sessionEvents = 0;
  let mounted = false;

  const profile = $derived(
    typeof sessionGeneration === "string" && profileQuery.data !== blockedProfile
      ? profileQuery.data
      : undefined,
  );
  const profileId = $derived(profile?.id);
  const username = $derived(draft ?? profile?.username ?? "");

  const resetAccountState = () => {
    activeSave?.controller.abort();
    activeSave = null;
    draft = null;
    page = 1;
    status = null;
  };

  const updateSession = (tokens: AuthToken | null) => {
    const next = tokens ? (tokens.sessionId ?? "legacy") : null;
    if (sessionGeneration !== undefined && sessionGeneration !== next) {
      // Do not associate a previous account's rendered profile with new tokens
      // while the profile query processes the session-cache reset.
      blockedProfile = profileQuery.data;
      resetAccountState();
    }
    sessionGeneration = next;
    sessionUnavailable = false;
  };

  const readSession = async () => {
    const version = sessionEvents;
    try {
      const tokens = await authTokenStorage.getValue();
      if (mounted && version === sessionEvents) updateSession(tokens);
    } catch {
      if (mounted && version === sessionEvents) sessionUnavailable = true;
    }
  };

  onMount(() => {
    mounted = true;
    const stop = authTokenStorage.watch((tokens) => {
      sessionEvents++;
      updateSession(tokens);
    });
    void readSession();
    return () => {
      mounted = false;
      stop();
      activeSave?.controller.abort();
    };
  });

  let previousProfileId: string | undefined;
  $effect(() => {
    const id = profileId;
    if (previousProfileId !== undefined && previousProfileId !== id) {
      untrack(resetAccountState);
    }
    previousProfileId = id;
  });

  const commentsQuery = useMyCommentsQuery(
    () => page,
    COMMENTS_PAGE_SIZE,
    () => ({ enabled: Boolean(profileId) && page > 0 }),
  );

  const ownsSave = (save: UsernameSave) =>
    activeSave === save &&
    sessionGeneration === save.generation &&
    profileId === save.userId &&
    !save.controller.signal.aborted;

  const usernameMutation = createMutation<void, Error, UsernameSave>(() => ({
    retry: false,
    mutationFn: async ({ value, generation, controller }) => {
      const context = await captureReviewSession(controller.signal, generation);
      await updateUsername(value, context);
    },
    onSuccess: (_, save) => {
      if (!ownsSave(save)) return;
      queryClient.setQueryData<UserProfile | null>(["userProfile"], (current) =>
        current?.id === save.userId ? { ...current, username: save.value } : current,
      );
      if (draft?.trim() === save.value) draft = null;
      void queryClient.invalidateQueries({ queryKey: ["userProfile"] });
      status = {
        variant: "success",
        message: i18n.t("userPanel.statuses.usernameSaved"),
      };
    },
    onError: (_, save) => {
      if (!ownsSave(save)) return;
      status = {
        variant: "error",
        message: i18n.t("userPanel.statuses.usernameError"),
      };
    },
    onSettled: (_, __, save) => {
      if (activeSave === save) activeSave = null;
    },
  }));

  const handleUsernameSave = (event: SubmitEvent) => {
    event.preventDefault();
    if (activeSave || !profileId || typeof sessionGeneration !== "string") return;
    const value = username.trim();
    if (!value) {
      status = {
        variant: "error",
        message: i18n.t("messages.usernameRequired"),
      };
      return;
    }
    const save: UsernameSave = {
      value,
      userId: profileId,
      generation: sessionGeneration,
      controller: new AbortController(),
    };
    activeSave = save;
    status = null;
    usernameMutation.mutate(save);
  };
</script>

{#if !sessionUnavailable && (sessionGeneration === undefined || profileQuery.isPending)}
  <div class="p-6 text-sm text-booth-muted">{i18n.t("userPanel.loading")}</div>
{:else if !profile || sessionUnavailable}
  <div class="p-6 text-sm text-booth-muted">
    {i18n.t(
      sessionUnavailable || profileQuery.isError
        ? "reviewBoard.sessionUnavailable"
        : "userPanel.notLoggedIn",
    )}
    <div class="mt-3">
      <button
        type="button"
        class={SMALL_PRIMARY_BUTTON_CLASS}
        onclick={async () => { await readSession(); await profileQuery.refetch(); }}
        disabled={profileQuery.isFetching}
        >{i18n.t("userPanel.checkLogin")}</button
      >
    </div>
  </div>
{:else}
  <div class="booth-panel min-h-screen p-4">
    <div class="mx-auto max-w-lg space-y-5">
      <Block variant="outline" padding="md" class="bg-booth-paper"
        ><h1 class="text-lg font-semibold text-booth-ink">
          {i18n.t("userPanel.title")}{#if profile.admin}<span
              class="ml-2 rounded-full bg-booth-action/10 px-2 py-0.5 align-middle text-[11px] font-semibold text-booth-action"
              >{i18n.t("userPanel.labels.admin")}</span
            >{/if}
        </h1>
        <dl class="mt-4 space-y-2 text-[13px]">
          <div class="flex justify-between">
            <dt class="text-booth-muted">
              {i18n.t("userPanel.labels.userId")}
            </dt>
            <dd class="font-semibold text-booth-ink">{profile.id}</dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-booth-muted">
              {i18n.t("userPanel.labels.discord")}
            </dt>
            <dd class="font-semibold text-booth-ink">{profile.discord}</dd>
          </div>
        </dl></Block
      >
      <form
        class="space-y-2 rounded-2xl bg-booth-paper p-4 shadow-sm"
        onsubmit={handleUsernameSave}
      >
        <label class="text-[11px] font-semibold text-booth-muted" for="username"
          >{i18n.t("userPanel.profileFields.username")}</label
        >
        <div class="flex gap-2">
          <input
            id="username"
            class="flex-1 rounded-2xl border border-booth-edge bg-booth-wash px-3 py-2 text-sm text-booth-ink focus:border-booth-action/70 focus:outline-none"
            value={username}
            oninput={(event) => (draft = event.currentTarget.value)}
          /><button
            type="submit"
            class={`${PRIMARY_BUTTON_CLASS} px-3 text-xs`}
            disabled={activeSave !== null}
            >{i18n.t("userPanel.profileFields.save")}</button
          >
        </div>
        {#if status}<Alert tone={status.variant} role="status"
            >{status.message}</Alert
          >{/if}
      </form>
      <UserCommentsList
        comments={commentsQuery.data?.comments ?? []}
        count={commentsQuery.data?.count}
        {page}
        pageSize={COMMENTS_PAGE_SIZE}
        isLoading={commentsQuery.isLoading}
        isFetching={commentsQuery.isFetching}
        isError={commentsQuery.isError}
        onPageChange={(next) => (page = next)}
        onRefresh={() => commentsQuery.refetch()}
      ></UserCommentsList>
    </div>
  </div>
{/if}
