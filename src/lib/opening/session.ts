/** sessionStorage key: this tab has already shown the portal. Survives reloads, not a new tab. */
export const OPENED_KEY = "opened";

/** Pages the opening plays on. A link to a lead leads there without a detour. */
export const OPENING_PATHS = ["/dashboard", "/admin"];

/** Inline script that runs before first paint: a new tab starts dark instead of flashing the finished page. */
export const OPENING_SCRIPT = `try{if(${JSON.stringify(OPENING_PATHS)}.includes(location.pathname)&&!sessionStorage.getItem("${OPENED_KEY}"))document.documentElement.dataset.opening=""}catch{}`;

/** True the first time in a tab, and never again in it. Without storage always false, so nobody sees it all day. */
export function firstOpening(): boolean {
  try {
    if (sessionStorage.getItem(OPENED_KEY)) return false;
    sessionStorage.setItem(OPENED_KEY, "1");
    return true;
  } catch {
    return false;
  }
}
