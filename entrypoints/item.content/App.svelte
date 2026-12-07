<script lang="ts">
  import ReviewBoard from "@/components/ReviewBoard.svelte";
  import { Toaster } from "@vrc-booth/ui";
  import { QueryClientProvider } from "@tanstack/svelte-query";
  import { i18n } from "#i18n";
  import { queryClient } from "./queryClient";
</script>

<QueryClientProvider client={queryClient}>
  <div class="booth-content booth-light">
    <Toaster dark={false} position="top-center" />
    <h1 class="mb-4 text-xl font-bold">{i18n.t("reviewBoard.header")}</h1>
    <ReviewBoard />
  </div>
</QueryClientProvider>
