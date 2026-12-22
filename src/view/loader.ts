/** Fade out the HTML "loading" splash once the first scene is on screen. */
export function hideHtmlLoader(): void {
  const el = document.getElementById("loader");
  if (!el) return;
  el.classList.add("hidden");
  setTimeout(() => el.remove(), 300);
}
