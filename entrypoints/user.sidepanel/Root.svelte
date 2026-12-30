<script lang="ts">
  import { QueryClientProvider } from "@tanstack/svelte-query";
  import { createReviewQueryClient } from "@/components/review/queryClient";
  import App from "./App.svelte";
  const queryClient = createReviewQueryClient();
</script>

<QueryClientProvider client={queryClient}><App /></QueryClientProvider>
