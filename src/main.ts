import Phaser from "phaser";
import { parseSave } from "./core/save";
import { createPlatform } from "./platform";
import { LevelScene } from "./scenes/LevelScene";
import { PlayState } from "./systems/play";
import { canvasOf } from "./systems/screen";
import { lockZoom, startScreen, watchScreen } from "./view/screen";

/** Platform first (the HTML loader is on screen meanwhile), then the game (docs/features/platform.md §4). */
async function start(): Promise<void> {
  const play = new PlayState();
  const platform = await createPlatform(play);
  play.onPlaying((on) => platform.gameplay(on));
  const save = parseSave(await platform.load());

  /** Physical pixels on the canvas, CSS px everywhere else (docs/features/adaptive-layout.md §2). */
  const first = startScreen();
  const canvas = canvasOf(first.w, first.h, first.dpr);

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    backgroundColor: "#FFF4E6",
    scale: {
      mode: Phaser.Scale.NONE,
      width: canvas.w,
      height: canvas.h,
      zoom: 1 / canvas.dpr,
    },
    input: { activePointers: 3 },
    disableContextMenu: true,
    banner: false,
    scene: [new LevelScene({ platform, play, save })],
  });
  watchScreen(game);
  lockZoom();
  // Requirement 1.3 of Yandex Games: no sound while the tab is hidden or an ad is on.
  play.onPaused((on) => void (game.sound.mute = on));
  game.events.on(Phaser.Core.Events.HIDDEN, () => play.pause("hidden"));
  game.events.on(Phaser.Core.Events.VISIBLE, () => play.resume("hidden"));

  if (__DEV__) Object.assign(window, { game, platform, play });
  console.info(`[vse-vlezet] v${__VERSION__} target=${__TARGET__} platform=${platform.kind} lang=${platform.lang} dpr=${canvas.dpr}`);
}

void start();
