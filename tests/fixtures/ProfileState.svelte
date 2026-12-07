<script lang="ts">
  import { useUserProfileQuery } from "@/components/review/queries/useUserProfileQuery";
  const query = useUserProfileQuery();
</script>

<div>
  {query.data
    ? "signed-in:" + query.data.id
    : query.isSuccess
      ? "signed-out"
      : query.isPending
        ? "checking"
        : "unavailable"}
</div>
