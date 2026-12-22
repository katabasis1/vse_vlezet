import { describe, expect, test } from "bun:test";
import { type PauseReason, PlayState } from "../../src/systems/play";

function rig() {
  const log: string[] = [];
  const play = new PlayState();
  play.onPaused((on: boolean, reason: PauseReason) => log.push(`${on ? "pause" : "resume"}:${reason}`));
  play.onPlaying((on: boolean) => log.push(on ? "play" : "stop"));
  return { play, log };
}

describe("pause and 'the player is playing' (docs/features/platform.md §2.3)", () => {
  test("a level that starts is played; a packed level is not", () => {
    const { play, log } = rig();
    expect(play.playing).toBe(false);
    play.levelOn();
    expect(play.playing).toBe(true);
    play.levelOff();
    expect(play.playing).toBe(false);
    expect(log).toEqual(["play", "stop"]);
  });

  test("only changes go out: a second levelOn or levelOff says nothing", () => {
    const { play, log } = rig();
    play.levelOn();
    play.levelOn();
    play.levelOff();
    play.levelOff();
    expect(log).toEqual(["play", "stop"]);
  });

  test("a hidden tab pauses the level and stops play; coming back resumes both", () => {
    const { play, log } = rig();
    play.levelOn();
    play.pause("hidden");
    expect(play.paused).toBe(true);
    expect(play.playing).toBe(false);
    play.resume("hidden");
    expect(play.paused).toBe(false);
    expect(log).toEqual(["play", "pause:hidden", "stop", "resume:hidden", "play"]);
  });

  test("two reasons: the pause holds until the last one is gone; a repeated reason is one reason", () => {
    const { play, log } = rig();
    play.levelOn();
    play.pause("hidden");
    play.pause("ad");
    play.pause("ad");
    play.resume("ad");
    expect(play.paused).toBe(true);
    expect(play.playing).toBe(false);
    play.resume("hidden");
    expect(play.paused).toBe(false);
    expect(log).toEqual(["play", "pause:hidden", "stop", "resume:hidden", "play"]);
  });

  test("a resume with nothing paused, or for another reason, changes nothing", () => {
    const { play, log } = rig();
    play.levelOn();
    play.resume("platform");
    play.pause("ad");
    play.resume("platform");
    expect(play.paused).toBe(true);
    expect(log).toEqual(["play", "pause:ad", "stop"]);
  });

  test("a pause before the level (Yandex start-up ad): the level loads but play starts only after the resume", () => {
    const { play, log } = rig();
    play.pause("platform");
    play.levelOn();
    expect(play.playing).toBe(false);
    play.resume("platform");
    expect(play.playing).toBe(true);
    expect(log).toEqual(["pause:platform", "resume:platform", "play"]);
  });

  test("a level packed during a pause stays packed after the resume", () => {
    const { play, log } = rig();
    play.levelOn();
    play.pause("hidden");
    play.levelOff();
    play.resume("hidden");
    expect(play.playing).toBe(false);
    expect(log).toEqual(["play", "pause:hidden", "stop", "resume:hidden"]);
  });

  test("listeners come and go: the scene subscribes on create and unsubscribes on shutdown", () => {
    const { play } = rig();
    const seen: string[] = [];
    const off = play.onPaused((on, reason) => seen.push(`${on}:${reason}`));
    const offPlay = play.onPlaying((on) => seen.push(`play ${on}`));
    play.levelOn();
    play.pause("ad");
    off();
    offPlay();
    play.resume("ad");
    expect(seen).toEqual(["play true", "true:ad", "play false"]);
  });

  test("a listener that unsubscribes while it is told does not stop the others", () => {
    const play = new PlayState();
    const seen: string[] = [];
    const off = play.onPaused(() => {
      seen.push("first");
      off();
    });
    play.onPaused(() => seen.push("second"));
    play.pause("ad");
    play.resume("ad");
    expect(seen).toEqual(["first", "second", "second"]);
  });
});
