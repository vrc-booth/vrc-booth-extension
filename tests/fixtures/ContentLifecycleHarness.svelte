<script lang="ts">
  import {
    QueryClientProvider,
    type QueryClient,
  } from "@tanstack/svelte-query";
  import ProductFixture from "./ProductFixture.svelte";
  const {
    client,
    onMountFixture,
    onUnmountFixture,
  }: {
    client: QueryClient;
    onMountFixture: (path: string) => void;
    onUnmountFixture: () => void;
  } = $props();
</script>

<QueryClientProvider {client}
  ><ProductFixture {onMountFixture} {onUnmountFixture} /></QueryClientProvider
>
