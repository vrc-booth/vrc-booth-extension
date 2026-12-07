<script lang="ts">
  import { onMount } from "svelte";
  import { useProductQuery } from "@/components/review/queries/useProductQuery";
  const {
    onMountFixture,
    onUnmountFixture,
  }: { onMountFixture: (path: string) => void; onUnmountFixture: () => void } =
    $props();
  const product = useProductQuery();
  let draft = $state("");
  onMount(() => {
    onMountFixture(window.location.pathname);
    return () => onUnmountFixture();
  });
</script>

<section data-fixture="review" data-product={product.data?.id}>
  <p>Synthetic review application</p>
  <button
    type="button"
    data-action="draft"
    onclick={() => (draft = "Unsaved review")}>Write fixture draft</button
  >
  <textarea id="review-content" aria-label="Review" bind:value={draft}
  ></textarea>
</section>
