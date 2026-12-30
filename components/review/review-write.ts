import {
  captureReviewSession, submitComment, fetchUserComment, uploadReviewImage,
  deleteComment, deleteReviewImage,
} from "./api";
import { normalizeReviewImages } from "./images";
import { ApiError } from "@/utils/review-utils";
import type { DraftReviewImage } from "./image-draft.svelte";
import type { MyCommentData, ReviewImage } from "./types";

export type ReviewOperation = {
  kind: "save" | "delete" | "remove-image";
  controller: AbortController;
  sessionGeneration: string | null | undefined;
};

export type SubmitVariables = {
  productId: string;
  method: "POST" | "PUT";
  body: {
    content: string;
    score: number;
    anonymous?: boolean;
  };
  phase?: "upload" | "save";
  images: DraftReviewImage[];
  removedImageIds: string[];
  operation: ReviewOperation;
};

export type DeleteVariables = {
  productId: string;
  operation: ReviewOperation;
  pendingImageIds: string[];
};

type SaveEffects = {
  uploaded: (key: string, image: DraftReviewImage) => void;
  reconciled: (saved: MyCommentData, images: ReviewImage[]) => void;
  committed: (images: ReviewImage[]) => void;
};

/** Session-bound review writes with upload reuse and lost-response reconciliation. */
export async function executeReviewSave(variables: SubmitVariables, effects: SaveEffects) {
  const { productId, method, body, operation } = variables;
  const context = await captureReviewSession(
    operation.controller.signal,
    operation.sessionGeneration,
  );
  const completed: DraftReviewImage[] = [];
  for (const entry of variables.images) {
    operation.controller.signal.throwIfAborted();
    variables.phase = "upload";
    const image =
      entry.image ?? (await uploadReviewImage(entry.file!, context));
    operation.controller.signal.throwIfAborted();
    const uploaded = {
      ...entry,
      image,
      uploadContext: entry.uploadContext ?? context,
    };
    completed.push(uploaded);
    // Successful uploads survive a later upload/save failure, so retrying the
    // draft does not upload the same file twice or consume the pending quota.
    effects.uploaded(entry.key, uploaded);
  }
  variables.phase = "save";
  const imageIds = completed.map((entry) => entry.image!.id);
  try {
    await submitComment(productId, method, { ...body, imageIds }, context);
  } catch (error) {
    operation.controller.signal.throwIfAborted();
    // A lost response may still have committed. Reconcile with a scoped read,
    // never automatically repeat the write or discard the editable draft.
    if (
      !(error instanceof ApiError) ||
      error.status >= 500 ||
      error.status === 409
    ) {
      const saved = await fetchUserComment(productId, context).catch(
        () => undefined,
      );
      operation.controller.signal.throwIfAborted();
      if (saved) {
        const savedImages = normalizeReviewImages(saved.images);
        const matches =
          saved.content === body.content &&
          saved.score === body.score &&
          (body.anonymous === undefined ||
            saved.anonymous === body.anonymous) &&
          JSON.stringify(savedImages.map((image) => image.id)) ===
            JSON.stringify(imageIds);
      effects.reconciled(saved, savedImages);
        if (!matches) throw error;
      } else {
        throw error;
      }
    } else {
      throw error;
    }
  }
  operation.controller.signal.throwIfAborted();
  effects.committed(completed.map((entry) => entry.image!));
  // PUT has detached these images. Never delete an existing attachment first.
  await Promise.all(
    variables.removedImageIds.map((id) =>
      deleteReviewImage(id, context).catch(() => undefined),
    ),
  );
}

export async function executeReviewDelete({ productId, operation, pendingImageIds }: DeleteVariables) {
  const context = await captureReviewSession(operation.controller.signal, operation.sessionGeneration);
  await deleteComment(productId, context);
  await Promise.all(pendingImageIds.map((id) => deleteReviewImage(id, context).catch(() => undefined)));
}
