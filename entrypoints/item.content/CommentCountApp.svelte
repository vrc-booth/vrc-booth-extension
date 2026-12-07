<script lang="ts">
  import { QueryClientProvider } from "@tanstack/svelte-query";
  import CommentCountButton from "@/components/review/CommentCountButton.svelte";
  import { queryClient } from "./queryClient";
</script>

<QueryClientProvider client={queryClient}
  ><CommentCountButton /></QueryClientProvider
>
