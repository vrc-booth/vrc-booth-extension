<script lang="ts">
  import { i18n } from "#i18n";
  import {
    MAX_REVIEW_IMAGES,
    REVIEW_IMAGE_TYPES,
    safeReviewImageUrl,
  } from "@/components/review/images";
  import { IconPhotoPlus } from "@tabler/icons-svelte";

  import type { DraftReviewImage } from "../image-draft.svelte";
  import { REVIEW_THUMBNAIL_CLASS } from "./thumbnail";

  let {
    images,
    disabled,
    onAdd,
    onRemove,
  }: {
    images: DraftReviewImage[];
    disabled: boolean;
    onAdd: (files: File[]) => void;
    onRemove: (key: string) => void;
  } = $props();
  let inputRef: HTMLInputElement | undefined = $state();
  const cannotAdd = $derived(disabled || images.length >= MAX_REVIEW_IMAGES);
</script>

<fieldset {disabled} class="space-y-2">
  <legend class="text-xs font-semibold text-booth-muted" aria-live="polite"
    >{i18n.t("reviewImages.label", [images.length, MAX_REVIEW_IMAGES])}</legend
  >
  <div
    class="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-booth-edge-strong bg-booth-wash p-4"
  >
    <button
      type="button"
      disabled={cannotAdd}
      onclick={() => inputRef?.click()}
      aria-describedby="review-image-help"
      class="inline-flex min-h-10 items-center gap-2 rounded-lg border border-booth-edge-strong bg-booth-paper px-4 py-2 text-sm font-semibold text-booth-muted shadow-sm transition hover:border-booth-action hover:text-booth-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-booth-action disabled:cursor-not-allowed disabled:opacity-50"
      ><IconPhotoPlus size={20} aria-hidden="true"></IconPhotoPlus>{i18n.t(
        "reviewImages.add",
      )}</button
    >
    <p id="review-image-help" class="text-xs text-booth-muted">
      {i18n.t("reviewImages.help")}
    </p>
  </div>
  <input
    bind:this={inputRef}
    hidden
    type="file"
    multiple
    accept={REVIEW_IMAGE_TYPES.join(",")}
    disabled={cannotAdd}
    onchange={(event) => {
      const files = Array.from(event.currentTarget.files ?? []);
      event.currentTarget.value = "";
      onAdd(files);
    }}
  />{#if images.length > 0}<div class="flex flex-wrap gap-2">
      {#each images as entry, index (entry.key)}<div class="relative space-y-1">
          <img
            src={entry.previewUrl ??
              safeReviewImageUrl(entry.image?.url) ??
              undefined}
            alt={i18n.t("reviewImages.imageAlt", [index + 1])}
            referrerpolicy="no-referrer"
            class={REVIEW_THUMBNAIL_CLASS}
          />{#if entry.file}<p
              class="w-24 truncate text-xs text-booth-muted"
              title={entry.file.name}
            >
              {entry.file.name}
            </p>{/if}<button
            type="button"
            {disabled}
            onclick={() => onRemove(entry.key)}
            aria-label={i18n.t("reviewImages.remove", [index + 1])}
            class="w-full text-xs text-red-600 underline"
            >{i18n.t("reviewImages.remove", [index + 1])}</button
          >
        </div>{/each}
    </div>{/if}
</fieldset>
