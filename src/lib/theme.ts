/** localStorage key for the theme chosen on this device ("light" is the default). */
export const THEME_KEY = "theme";
/** localStorage key for the sidebar width: "rail" shows icons only. */
export const SIDEBAR_KEY = "sidebar";

/** Inline script that runs before first paint, so neither the theme nor the sidebar flashes. */
export const THEME_SCRIPT = `try{var d=document.documentElement.dataset;if(localStorage.getItem("${THEME_KEY}")==="dark")d.theme="dark";if(localStorage.getItem("${SIDEBAR_KEY}")==="rail")d.sidebar="rail"}catch{}`;
