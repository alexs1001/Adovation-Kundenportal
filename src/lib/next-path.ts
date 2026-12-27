/** Pages a login may lead back to. Everything else, e.g. downloads, goes to the start page. */
const PAGES =
  /^\/(dashboard|leads|reports|campaigns|website|messages|konto|handy|admin)(\/[\w-]+)*(\?[^#\\]*)?$/;
const NOT_A_PAGE = /^\/leads\/export\b/;

/** Cookie that remembers the page until the login mail is opened in the same browser. */
export const NEXT_COOKIE = "login_next";

/**
 * Where to go after the login. The value comes from the URL, so only known paths of this
 * portal pass; a full address or "//host" never does.
 */
export function safeNextPath(value: unknown): string {
  return typeof value === "string" && value.length <= 500 && PAGES.test(value) && !NOT_A_PAGE.test(value)
    ? value
    : "/";
}
