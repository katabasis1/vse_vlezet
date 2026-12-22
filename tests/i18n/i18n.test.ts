import { describe, expect, test } from "bun:test";
import en from "../../src/i18n/en.json";
import ru from "../../src/i18n/ru.json";
import { pickLang, t } from "../../src/i18n";

describe("i18n (PLAN §4.3)", () => {
  test("ru and en have the same keys and no empty text", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ru).sort());
    for (const v of [...Object.values(ru), ...Object.values(en)]) expect(v.trim().length).toBeGreaterThan(0);
  });

  test("Russian for a browser that prefers it first, English otherwise (the Yandex SDK language goes through the same rule: tests/platform/yandex.test.ts)", () => {
    expect(pickLang(["ru-RU", "en"])).toBe("ru");
    expect(pickLang(["RU"])).toBe("ru");
    expect(pickLang(["en-US", "ru"])).toBe("en");
    expect(pickLang([])).toBe("en");
  });

  test("a text by its key in the chosen language", () => {
    expect(t("ru", "result.title")).toBe(ru["result.title"]);
    expect(t("en", "result.title")).toBe(en["result.title"]);
  });
});
