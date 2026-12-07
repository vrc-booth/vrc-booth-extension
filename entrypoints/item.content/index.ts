import type { ContentScriptContext } from "#imports";
import { registerReviewBoard } from "@/components/review/reviewBoardFocus";
import { mount, unmount } from "svelte";
import "~/assets/tailwind.css";
import App from "./App.svelte";
import CommentCountApp from "./CommentCountApp.svelte";
import { resolveCommentCountAnchor } from "./commentCountAnchor";
import { createProductUiLifecycle, productLocationIdentity } from "./lifecycle";
import { preloadProductReviews } from "./preload";
import { queryClient } from "./queryClient";

let activeLifecycle: ReturnType<typeof createProductUiLifecycle> | undefined;
let registeredReviewHost: HTMLElement | undefined;

export default defineContentScript({
  matches: ["*://booth.pm/*/items/*", "*://*.booth.pm/items/*"],
  cssInjectionMode: "ui",
  runAt: "document_start",

  async main(ctx: ContentScriptContext) {
    activeLifecycle?.stop();
    const lifecycle = createProductUiLifecycle(ctx);
    activeLifecycle = lifecycle;
    ctx.onInvalidated(() => {
      if (activeLifecycle === lifecycle) activeLifecycle = undefined;
    });
    const warm = () => {
      const pageUrl = window.location.href;
      const identity = productLocationIdentity(new URL(pageUrl));
      if (identity) void preloadProductReviews(queryClient, pageUrl,
        () => !ctx.isInvalid && activeLifecycle === lifecycle && productLocationIdentity() === identity);
    };
    warm();
    ctx.addEventListener(window, "wxt:locationchange", warm);
    const resolveReviewAnchor = () => document.querySelector(".primary-image-thumbnails");

    try {
      await Promise.all([
        createShadowRootUi(ctx, {
          name: "booth-comment-count",
          position: "inline",
          anchor: resolveCommentCountAnchor,
          append: "after",
          onMount: (container, _shadow, shadowHost) => {
            shadowHost.style.display = "inline-flex";
            shadowHost.style.marginLeft = "8px";
            shadowHost.style.alignSelf = "center";
            shadowHost.style.flexShrink = "0";
            const root = mount(CommentCountApp, { target: container });
            return { root };
          },
          onRemove: (elements) => { if (elements) void unmount(elements.root); },
        }).then((ui) => lifecycle.add(ui, resolveCommentCountAnchor, "after")),
        createShadowRootUi(ctx, {
          name: "booth-review",
          position: "inline",
          anchor: resolveReviewAnchor,
          append: "after",
          onMount: (container, _shadow, shadowHost) => {
            const wrapper = document.createElement("div");
            container.append(wrapper);


            registeredReviewHost = shadowHost;
            registerReviewBoard({ host: shadowHost, root: container });

            const root = mount(App, { target: wrapper });
            return { root, wrapper, shadowHost };
          },
          onRemove: (elements) => {
            // WXT can remove an already-removed UI again on invalidation. An old
            // context must not clear the focus refs of a newer mounted board.
            if (elements && elements.shadowHost === registeredReviewHost) {
              registeredReviewHost = undefined;
              registerReviewBoard(null);
            }
            if (elements) void unmount(elements.root);
            elements?.wrapper.remove();
          },
        }).then((ui) => lifecycle.add(ui, resolveReviewAnchor, "after")),
      ]);
    } catch (error) {
      lifecycle.stop();
      throw error;
    }
  },
});
