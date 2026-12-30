import { onDestroy } from "svelte";
import type { ReviewRequestContext } from "./api";
import type { ReviewImage } from "./types";

export type DraftReviewImage = {
  key: string;
  image?: ReviewImage;
  file?: File;
  previewUrl?: string;
  uploadContext?: ReviewRequestContext;
};

export function createReviewImageDraft() {
  let images: DraftReviewImage[] = $state.raw([]);
  const current = { current: [] as DraftReviewImage[] };
  const baseline = { current: [] as ReviewImage[] };
  const replace = (next: DraftReviewImage[]) => {
    for (const previous of current.current) {
      if (previous.previewUrl && !next.some((entry) => entry.previewUrl === previous.previewUrl)) {
        URL.revokeObjectURL(previous.previewUrl);
      }
    }
    current.current = next;
    images = next;
  };
  const reset = (saved: ReviewImage[] = []) => {
    baseline.current = saved;
    replace(saved.map((image) => ({ key: image.id, image })));
  };
  onDestroy(() => {
    for (const image of current.current) if (image.previewUrl) URL.revokeObjectURL(image.previewUrl);
    current.current = [];
  });
  return { get images() { return images; }, current, baseline, replace, reset };
}
