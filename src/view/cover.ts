/** The imitation ad's cover, LocalPlatform only: dark, a bobbing box like the loader, no text (docs/features/platform.md §2.6). */
export function coverGame(on: boolean): void {
  coverElement().hidden = !on;
}

function coverElement(): HTMLElement {
  return document.getElementById("fake-ad") ?? addCover();
}

function addCover(): HTMLElement {
  const el = document.createElement("div");
  el.id = "fake-ad";
  el.innerHTML = '<div class="box"></div>';
  document.body.append(el);
  return el;
}
