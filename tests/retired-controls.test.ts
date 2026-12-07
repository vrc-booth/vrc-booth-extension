import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const readSource = (path: string) =>
  readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), "utf8").replace(/\r\n/g, "\n");

const reviewBoard = readSource("components/ReviewBoard.svelte");
const composer = readSource("components/review/components/ReviewComposer.svelte");
const writeService = readSource("components/review/review-write.ts");
const reviewCache = readSource("components/review/review-cache.ts");
const userPanel = readSource("entrypoints/user.sidepanel/App.svelte");
const userComments = readSource("components/review/components/UserCommentsList.svelte");

// Source-level contract checks complement the mocked API tests. They do not
// replace interactive extension QA or make requests to the live service.
describe("legacy-compatible review UI", () => {
  it("does not expose the retired voting or avatar endpoints", () => {
    expect(reviewBoard).not.toMatch(/upvoteComment|downvoteComment|voteMutation|handleVote/);
    expect(reviewBoard).not.toMatch(/comment\.(upvotes|downvotes)|reviewBoard\.vote|\/user\/avatar\//);
    expect(reviewBoard).not.toContain('h-10 w-10');
    expect(readSource("components/review/types.ts")).not.toContain("hideAvatar");
    expect(existsSync(fileURLToPath(new URL("../public/no_profile.png", import.meta.url)))).toBe(false);
    expect(writeService).toContain("submitComment");
    expect(writeService).toContain("deleteComment");
    expect(reviewBoard).toContain("handleLogin");
  });

  it("keeps username editing without showing nonpersistent profile controls", () => {
    expect(userPanel).toContain("updateUsername");
    expect(userPanel).toContain('id="username"');
    expect(userPanel).toContain("handleUsernameSave");
    expect(userPanel).toContain("<UserCommentsList");
    expect(userPanel).not.toMatch(/updateBio|updateUserAdult|updateUserAutoCollapse|updateUserHideAvatar/);
    expect(userPanel).not.toMatch(/type="checkbox"|id="bio"|bioSaved|adultSaved/);
  });

  it("shows and enforces the 500-character review limit before writing", () => {
    expect(readSource("components/review/constants.ts")).toContain("const MAX_COMMENT_LENGTH = 500;");
    expect(composer).toContain("maxlength={MAX_COMMENT_LENGTH}");
    expect(composer).toContain('aria-describedby="review-content-count"');
    expect(composer).toMatch(/i18n\.t\("reviewBoard\.characterCount",\s*\[\s*content\.length,\s*MAX_COMMENT_LENGTH,?\s*\]\)/);
    const validation = reviewBoard.indexOf("if (trimmed.length > MAX_COMMENT_LENGTH)");
    expect(validation).toBeGreaterThan(-1);
    expect(validation).toBeLessThan(reviewBoard.indexOf("submitMutation.mutate({"));
    expect(reviewBoard.slice(validation, reviewBoard.indexOf("submitMutation.mutate({")))
      .toMatch(/showErrorToast\(\s*i18n\.t\("messages\.contentTooLong",\s*\[MAX_COMMENT_LENGTH\]\),?\s*\);\s*return;/);
  });

  it("refreshes shared product, public and private review caches after writes", () => {
    expect(reviewCache).toContain('client.invalidateQueries({ queryKey: ["product"] })');
    expect(reviewCache).toContain('client.invalidateQueries({ queryKey: ["myComments"] })');
    expect(reviewBoard.match(/await refreshReviewData\(queryClient, variables.productId\)/g)).toHaveLength(2);
  });

  it("offers account settings for the verified forbidden response", () => {
    expect(reviewBoard).toContain("error.status !== 403");
    expect(reviewBoard).toContain('JSON.parse(error.message)?.message === "forbidden"');
    expect(reviewBoard).toContain('sendMessage("openAccountSettings", undefined)');
    expect(composer).toContain('i18n.t("messages.usernameSetupHint")');
    expect(reviewBoard).toContain('role="status"');
  });

  it("passes count placeholders as substitution arrays", () => {
    expect(reviewBoard).toMatch(/i18n\.t\("reviewBoard\.commentsCount",\s*\[commentCount\]\)/);
    expect(userComments).toContain('i18n.t("userComments.total", [count])');
  });

  it.each(["en", "ko", "ja"])("localizes the supported state in %s", (locale) => {
    const source = readSource(`locales/${locale}.yml`);
    expect(source).toMatch(/^  usernameSetupHint: .+$/m);
    expect(source).toMatch(/^  accountSettingsError: .+$/m);
    expect(source).toMatch(/^  contentTooLong: .*\$1.*$/m);
    expect(source).toMatch(/^  characterCount: .*\$1.*\$2.*$/m);
    expect(source).toMatch(/^    usernameSaved: .+$/m);
    expect(source).not.toMatch(/^  vote:|^  toggles:|^    (bioSaved|adultSaved|hideAvatarSaved|autoCollapseSaved):/m);
  });
});
