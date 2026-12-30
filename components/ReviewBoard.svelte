<script lang="ts">
  import { i18n } from "#i18n";
  import { deleteReviewImage } from "@/components/review/api";
  import { refreshPublicReviewHead, refreshReviewData } from "@/components/review/review-cache";
  import {
    executeReviewSave, executeReviewDelete, type ReviewOperation, type SubmitVariables, type DeleteVariables,
  } from "@/components/review/review-write";
  import { sendMessage } from "@/components/review/messaging";
  import {
    useMyCommentQuery,
    useProductCommentsQuery,
    useProductQuery,
    useUserProfileQuery,
  } from "@/components/review/queries";
  import { ApiError } from "@/utils/review-utils";
  import { loginWithDiscord } from "@/components/review/auth";
  import { COMMENTS_PAGE_SIZE, MAX_COMMENT_LENGTH } from "@/components/review/constants";
  import { showErrorToast } from "@/utils/toast";
  import { createMutation, useQueryClient } from "@tanstack/svelte-query";
  import { onMount, untrack } from "svelte";
  import { Block } from "@vrc-booth/ui";
  import { authTokenStorage } from "@/utils/storage";
  import {
    normalizeReviewImages,
    validateReviewFiles,
  } from "@/components/review/images";
  import {
    createReviewImageDraft,
    type DraftReviewImage,
  } from "@/components/review/image-draft.svelte";
  import ReviewFeed from "@/components/review/components/ReviewFeed.svelte";
  import ReviewComposer from "@/components/review/components/ReviewComposer.svelte";

  import {
    ACCENT_PILL_BUTTON_CLASS,
    LOGIN_BUTTON_CLASS,
    PILL_BUTTON_CLASS,
    SECONDARY_BUTTON_CLASS,
  } from "@/components/ui/buttons";

  const DEFAULT_SCORE = 8;

  const isForbiddenWriteError = (error: Error) => {
    if (!(error instanceof ApiError) || error.status !== 403) {
      return false;
    }

    try {
      return JSON.parse(error.message)?.message === "forbidden";
    } catch {
      return false;
    }
  };

  const queryClient = useQueryClient();

  const productQuery = useProductQuery();
  const userQuery = useUserProfileQuery();

  const product = $derived(productQuery.data ?? null);
  const user = $derived(userQuery.data);
  const productId = $derived(product?.id ?? null);

  const commentsQuery = useProductCommentsQuery(
    () => productId,
    COMMENTS_PAGE_SIZE,
  );
  const myCommentQuery = useMyCommentQuery(
    () => productId,
    () => ({
      enabled: Boolean(productId && user?.id),
    }),
  );

  const comments = $derived.by(() => {
    // Offset shifts can repeat a review at a page boundary.
    const seen = new Set<string>();
    return (commentsQuery.data?.pages ?? []).flatMap((page) =>
      page.comments.filter(({ id }) => {
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      }),
    );
  });
  const commentCount = $derived(commentsQuery.data?.pages?.[0]?.count ?? 0);
  const hasMoreComments = $derived(Boolean(commentsQuery.hasNextPage));
  const isFetchingNextPage = $derived(commentsQuery.isFetchingNextPage);
  const myComment = $derived(myCommentQuery.data ?? null);
  const showEmptyComments = $derived(
    Boolean(product) && commentsQuery.isSuccess && comments.length === 0,
  );
  const commentsLoading = $derived(commentsQuery.isLoading);
  const commentsFailed = $derived(commentsQuery.isError && !commentsQuery.isFetchNextPageError);

  const imageDraft = createReviewImageDraft();
  const skipHydration = { current: null as string | null };
  // The operation guard closes the gap before query pending state updates.
  let activeOperation = $state.raw<ReviewOperation | null>(null);
  const observedGeneration = $state({
    current: undefined as string | null | undefined,
  });
  let sessionReady = $state(false);
  let sessionRevision = $state(0);
  const invalidateOperation = () => {
    activeOperation?.controller.abort();
    activeOperation = null;
  };
  onMount(() => {
    let stopped = false;
    let events = 0;
    const stop = authTokenStorage.watch((next, previous) => {
      events++;
      observedGeneration.current = next ? (next.sessionId ?? "legacy") : null;
      sessionReady = true;
      if (
        (next ? (next.sessionId ?? "legacy") : null) !==
        (previous ? (previous.sessionId ?? "legacy") : null)
      ) {
        invalidateOperation();
        skipHydration.current = null;
        sessionRevision += 1;
        imageDraft.reset();
        formState = { content: "", score: DEFAULT_SCORE };
        showUsernameHint = false;
      }
    });
    void authTokenStorage
      .getValue()
      .then((tokens) => {
        if (!stopped && events === 0) {
          observedGeneration.current = tokens
            ? (tokens.sessionId ?? "legacy")
            : null;
          sessionReady = true;
        }
      })
      .catch(() => undefined);
    return () => {
      stopped = true;
      stop();
      invalidateOperation();
    };
  });
  $effect(() => {
    void productId;
    untrack(() => {
      imageDraft.reset();
      formState = { content: "", score: DEFAULT_SCORE };
    });
    return invalidateOperation;
  });

  let isAuthPending = $state(false);
  let showUsernameHint = $state(false);
  let formState = $state({
    content: "",
    score: DEFAULT_SCORE,
  });
  const userId = $derived(user?.id);
  const myCommentId = $derived(myComment?.id);
  let lastUserId: string | undefined;
  $effect(() => {
    const id = userId;
    untrack(() => {
      if (lastUserId && lastUserId !== id) {
        invalidateOperation();
        imageDraft.reset();
        formState = { content: "", score: DEFAULT_SCORE };
        showUsernameHint = false;
      }
      lastUserId = id;
    });
  });

  $effect(() => {
    void myCommentId;
    void sessionRevision;
    void productId;
    untrack(() => {
      if (!myComment) {
        return;
      }

      if (skipHydration.current === myComment.id) {
        skipHydration.current = null;
        return;
      }
      imageDraft.reset(normalizeReviewImages(myComment.images));
      formState = {
        content: myComment.content,
        score:
          typeof myComment.score === "number"
            ? myComment.score
            : formState.score,
      };
    });
  });

  const loadMore = () => {
    if (!commentsQuery.hasNextPage || commentsQuery.isFetching) return;
    // Multiple callbacks in the same event loop still share one request.
    void commentsQuery.fetchNextPage({ cancelRefetch: false });
  };

  const retryReads = () => {
    if (productQuery.isError) void productQuery.refetch();
    if (productId && isAuthenticated && myCommentQuery.isError) void myCommentQuery.refetch();
    if (productId && commentsFailed) void refreshPublicReviewHead(queryClient, productId);
  };

  const submitMutation = createMutation<void, Error, SubmitVariables>(() => ({
    retry: false,
    mutationFn: async (variables) => {
      await executeReviewSave(variables, {
        uploaded: (key, image) => {
          imageDraft.replace(imageDraft.current.current.map((entry) => entry.key === key ? image : entry));
        },
        reconciled: (saved, images) => {
          imageDraft.baseline.current = images;
          if (saved.id !== myComment?.id) skipHydration.current = saved.id;
          queryClient.setQueryData(["myComment", variables.productId], saved);
        },
        committed: (images) => imageDraft.reset(images),
      });
    },
    async onSuccess(_, variables) {
      if (activeOperation !== variables.operation) return;
      showUsernameHint = false;
      await refreshReviewData(queryClient, variables.productId);
    },
    onError: (error, variables) => {
      if (
        activeOperation !== variables.operation ||
        variables.operation.controller.signal.aborted
      )
        return;
      if (isForbiddenWriteError(error)) {
        showUsernameHint = true;
      } else if (variables.phase === "upload" && error instanceof ApiError) {
        showErrorToast(
          i18n.t(
            error.status === 429
              ? "reviewImages.pendingError"
              : error.status === 422
                ? "reviewImages.moderationError"
                : [400, 413, 415].includes(error.status)
                  ? "reviewImages.invalidError"
                  : "reviewImages.uploadError",
          ),
        );
      } else if (error instanceof ApiError && error.status === 400) {
        showErrorToast(i18n.t("messages.checkContent"));
      } else {
        showErrorToast(i18n.t("messages.reviewSaveError"));
      }
    },
    onSettled: (_, __, variables) => {
      if (activeOperation === variables.operation)
        activeOperation = null;
    },
  }));

  const deleteMutation = createMutation<void, Error, DeleteVariables>(() => ({
    retry: false,
    mutationFn: executeReviewDelete,
    async onSuccess(_, variables) {
      if (activeOperation !== variables.operation) return;
      showUsernameHint = false;
      imageDraft.reset();
      formState = { content: "", score: DEFAULT_SCORE };
      await refreshReviewData(queryClient, variables.productId);
    },
    onError(_, variables) {
      if (
        activeOperation === variables.operation &&
        !variables.operation.controller.signal.aborted
      ) {
        showErrorToast(i18n.t("messages.reviewDeleteError"));
      }
    },
    onSettled: (_, __, variables) => {
      if (activeOperation === variables.operation)
        activeOperation = null;
    },
  }));

  const refreshAuthDependentData = async () => {
    await Promise.all([
      userQuery.refetch(),
      productId ? refreshPublicReviewHead(queryClient, productId) : undefined,
      myCommentQuery.refetch(),
    ]);
  };

  const handleLogin = async () => {
    if (isAuthPending) return;
    isAuthPending = true;
    try {
      await loginWithDiscord();
      await refreshAuthDependentData();
    } catch {
      showErrorToast(i18n.t("messages.loginError"));
    } finally {
      isAuthPending = false;
    }
  };

  const handleOpenAccountSettings = async () => {
    try {
      await sendMessage("openAccountSettings", undefined);
    } catch {
      showErrorToast(i18n.t("messages.accountSettingsError"));
    }
  };

  const handleLogout = async () => {
    if (isAuthPending) return;
    isAuthPending = true;
    try {
      await sendMessage("setAuthTokens", null);
      // Storage/user transitions own draft resets. A newer login can complete
      // while these reads are pending; never clear its draft on this return.
      await refreshAuthDependentData();
    } catch {
      showErrorToast(i18n.t("messages.logoutError"));
    } finally {
      isAuthPending = false;
    }
  };

  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!product) {
      return;
    }

    if (!user) {
      showErrorToast(i18n.t("messages.loginRequired"));
      return;
    }

    if (!canEdit || activeOperation || isSubmitting) return;

    const trimmed = formState.content.trim();
    if (!trimmed) {
      showErrorToast(i18n.t("messages.emptyContent"));
      return;
    }

    if (trimmed.length > MAX_COMMENT_LENGTH) {
      showErrorToast(i18n.t("messages.contentTooLong", [MAX_COMMENT_LENGTH]));
      return;
    }

    const method: "POST" | "PUT" = myComment ? "PUT" : "POST";
    const operation: ReviewOperation = {
      kind: "save",
      controller: new AbortController(),
      sessionGeneration: observedGeneration.current,
    };
    activeOperation = operation;
    submitMutation.mutate({
      productId: product.id,
      method,
      body: {
        content: trimmed,
        score: formState.score,
        ...(typeof myComment?.anonymous === "boolean"
          ? { anonymous: myComment.anonymous }
          : {}),
      },
      images: [...imageDraft.current.current],
      removedImageIds: imageDraft.baseline.current
        .filter(
          (saved) =>
            !imageDraft.current.current.some(
              (entry) => entry.image?.id === saved.id,
            ),
        )
        .map((image) => image.id),
      operation,
    });
  };

  const handleDelete = () => {
    if (
      !product ||
      !myComment ||
      !canEdit ||
      isSubmitting ||
      activeOperation
    )
      return;
    const operation: ReviewOperation = {
      kind: "delete",
      controller: new AbortController(),
      sessionGeneration: observedGeneration.current,
    };
    activeOperation = operation;
    deleteMutation.mutate({
      productId: product.id,
      operation,
      pendingImageIds: imageDraft.current.current
        .filter(
          (entry) =>
            entry.image &&
            entry.uploadContext &&
            !imageDraft.baseline.current.some(
              (image) => image.id === entry.image!.id,
            ),
        )
        .map((entry) => entry.image!.id),
    });
  };

  const isSubmitting = $derived(activeOperation !== null);
  const isAuthenticated = $derived(Boolean(user));
  const canEdit = $derived(
    isAuthenticated &&
      sessionReady &&
      observedGeneration.current !== null &&
      Boolean(product) &&
      !isAuthPending &&
      myCommentQuery.isSuccess,
  );
  const isBusy = $derived(
    isSubmitting || isAuthPending || productQuery.isFetching,
  );

  const handleAddImages = (files: File[]) => {
    if (!canEdit || isSubmitting || activeOperation || !files.length)
      return;
    const invalid = validateReviewFiles(
      files,
      imageDraft.current.current.length,
    );
    if (invalid) {
      showErrorToast(
        i18n.t(
          invalid === "count"
            ? "reviewImages.countError"
            : invalid === "type"
              ? "reviewImages.typeError"
              : "reviewImages.sizeError",
        ),
      );
      return;
    }
    imageDraft.replace([
      ...imageDraft.current.current,
      ...files.map((file) => ({
        key: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
      })),
    ]);
  };

  const handleRemoveImage = async (key: string) => {
    if (!canEdit || isSubmitting || activeOperation) return;
    const entry = imageDraft.current.current.find((image) => image.key === key);
    if (!entry) return;
    const isPendingUpload =
      entry.image &&
      entry.uploadContext &&
      !imageDraft.baseline.current.some(
        (image) => image.id === entry.image!.id,
      );
    const operation: ReviewOperation = {
      kind: "remove-image",
      controller: new AbortController(),
      sessionGeneration: observedGeneration.current,
    };
    activeOperation = operation;
    try {
      if (isPendingUpload) {
        await deleteReviewImage(entry.image!.id, {
          ...entry.uploadContext!,
          signal: operation.controller.signal,
        }).catch((error) => {
          // Already absent/expired is an idempotent local removal, including a
          // retry after the first successful DELETE response was lost.
          if (!(error instanceof ApiError) || error.status !== 404) throw error;
        });
      }
      if (activeOperation === operation)
        imageDraft.replace(
          imageDraft.current.current.filter((image) => image.key !== key),
        );
    } catch {
      if (!operation.controller.signal.aborted)
        showErrorToast(i18n.t("reviewImages.removeError"));
    } finally {
      if (activeOperation === operation) activeOperation = null;
    }
  };

  const hasError = $derived(
    productQuery.isError ||
      commentsFailed ||
      (isAuthenticated && myCommentQuery.isError),
  );
  const isSessionPending = $derived(
    !user && (userQuery.isPending || userQuery.isError),
  );
  const canWrite = $derived(Boolean(product));
</script>

{#if productQuery.isLoading}
  <div class="rounded-3xl bg-booth-paper p-5 shadow">
    <p class="text-sm text-booth-muted">{i18n.t("reviewBoard.loading")}</p>
  </div>
{:else}
  <Block variant="outline" padding="lg" class="booth-review-surface"
    ><div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-xs font-semibold text-booth-action"
        >{i18n.t("reviewBoard.commentsCount", [commentCount])}</span
      >{#if isAuthenticated}<div class="flex flex-wrap items-center gap-2">
          {#if !showUsernameHint}<button
              type="button"
              class={PILL_BUTTON_CLASS}
              onclick={handleOpenAccountSettings}
              >{i18n.t("reviewBoard.button.accountSettings")}</button
            >{/if}<button
            type="button"
            class={ACCENT_PILL_BUTTON_CLASS}
            onclick={handleLogout}
            disabled={isBusy}>{i18n.t("reviewBoard.button.logout")}</button
          >
        </div>{/if}
    </div>
    {#key productId}
      <ReviewFeed
        productAvailable={Boolean(product)}
        userId={user?.id}
        {comments}
        loading={commentsLoading}
        empty={showEmptyComments}
        error={hasError}
        hasNext={hasMoreComments}
        fetching={commentsQuery.isFetching}
        loadingMore={isFetchingNextPage}
        nextPageFailed={commentsQuery.isFetchNextPageError}
        onRetry={retryReads}
        onLoadMore={loadMore}
      />
    {/key}
    {#if isSessionPending}<section
        role="status"
        class="mt-5 rounded-2xl border border-booth-edge bg-booth-wash px-5 py-5 text-center"
      >
        <p class="text-sm text-booth-muted">
          {i18n.t(
            userQuery.isFetching || userQuery.isPending
              ? "reviewBoard.sessionChecking"
              : "reviewBoard.sessionUnavailable",
          )}
        </p>
        {#if userQuery.isError}<button
            type="button"
            onclick={() => void userQuery.refetch()}
            disabled={userQuery.isFetching}
            class={`mt-3 ${SECONDARY_BUTTON_CLASS}`}
            >{i18n.t("userPanel.checkLogin")}</button
          >{/if}
      </section>{/if}{#if !isAuthenticated && userQuery.isSuccess && canWrite}<section
        class="mt-5 rounded-2xl border border-booth-edge bg-booth-wash px-5 py-5 text-center"
        aria-labelledby="review-login-title"
      >
        <h3
          id="review-login-title"
          class="text-sm font-semibold text-booth-ink"
        >
          {i18n.t("reviewBoard.loginTitle")}
        </h3>
        <p class="mt-1.5 text-xs leading-relaxed text-booth-muted">
          {i18n.t("reviewBoard.loginDescription")}
        </p>
        <button
          id="review-login-button"
          type="button"
          disabled={isAuthPending}
          onclick={handleLogin}
          class={`mt-4 ${LOGIN_BUTTON_CLASS}`}
          >{i18n.t(
            isAuthPending
              ? "reviewBoard.loginPending"
              : "reviewBoard.loginAction",
          )}</button
        >
      </section>{/if}
    <ReviewComposer
      hidden={!isAuthenticated || !canWrite}
      disabled={!canEdit || isSubmitting}
      {showUsernameHint}
      bind:content={formState.content}
      bind:score={formState.score}
      images={imageDraft.images}
      hasReview={Boolean(myComment)}
      operation={activeOperation?.kind}
      onsubmit={handleSubmit}
      onOpenAccountSettings={handleOpenAccountSettings}
      onAdd={handleAddImages}
      onRemove={handleRemoveImage}
      onDelete={handleDelete}
    />
  </Block>
{/if}
