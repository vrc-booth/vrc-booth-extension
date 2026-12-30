<script lang="ts">
  import { i18n } from "#i18n";
  import { normalizeReviewImages } from "@/components/review/images";
  import type { ReviewImage } from "../types";
  import { REVIEW_THUMBNAIL_CLASS } from "./thumbnail";
  let { images, blinded }: { images?: ReviewImage[]; blinded?: boolean } =
    $props();
  const safeImages = $derived(normalizeReviewImages(images));
</script>

{#if !blinded && safeImages.length}
  <div class="mt-3 flex flex-wrap gap-2">
    {#each safeImages as image, index (image.id)}<a
        href={image.url}
        target="_blank"
        rel="noopener noreferrer"
        referrerpolicy="no-referrer"
        ><img
          src={image.url}
          width={image.width}
          height={image.height}
          loading="lazy"
          referrerpolicy="no-referrer"
          alt={i18n.t("reviewImages.imageAlt", [index + 1])}
          class={REVIEW_THUMBNAIL_CLASS}
        /></a
      >{/each}
  </div>
{/if}
