<script lang="ts">
  import { useMyCommentQuery } from "@/components/review/queries/useMyCommentQuery";
  import { useUserProfileQuery } from "@/components/review/queries/useUserProfileQuery";
  const profile = useUserProfileQuery();
  const review = useMyCommentQuery(
    () => "42",
    () => ({ enabled: Boolean(profile.data?.id) }),
  );
</script>

<div>
  {!review.isSuccess
    ? "blocked"
    : review.data
      ? "PUT:" + review.data.content
      : "POST"}
</div>
