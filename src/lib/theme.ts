/** localStorage key for the theme chosen on this device ("light" is the default). */
export const THEME_KEY = "theme";

/** Inline script that runs before first paint, so the saved theme never flashes. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch{}`;
