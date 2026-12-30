<script lang="ts">
  import type { Component } from "svelte";
  import {
    QueryClientProvider,
    type QueryClient,
  } from "@tanstack/svelte-query";
  const { client, Child }: { client: QueryClient; Child: Component } = $props();
</script>

<QueryClientProvider {client}><Child /></QueryClientProvider>
