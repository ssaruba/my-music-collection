// Start preview.mjs first. Requires Playwright with WebKit. No audio playback.
const { webkit, devices } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage({ ...devices["iPhone 13"], reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route(/\.(mp3|wav|flac|m4a)$/i, request => request.abort());
    await page.goto("http://127.0.0.1:8765/my-music-collection/");
    await page.waitForSelector(".sleeve");
    const swipe = (events, selector = ".sleeve img") => page.evaluate(([events, selector]) => {
      const target = document.querySelector(selector);
      for (const [type, x, y = 180, fingers = 1] of events) {
        const point = { clientX: x, clientY: y };
        const options = { bubbles: true, cancelable: true };
        // Desktop WebKit doesn't expose a constructible Touch.
        const e = type.startsWith("pointer")
          ? new PointerEvent(type, { ...options, ...point, pointerId: 7, pointerType: "touch", isPrimary: true })
          : Object.assign(new Event(type, options), {
              touches: /end|cancel/.test(type) ? [] : Array(fingers).fill(point), changedTouches: [point],
            });
        target.dispatchEvent(e);
      }
      return document.querySelector("main").dataset.release;
    }, [events, selector]);

    assert.equal(await swipe([["pointerdown", 210], ["pointerup", 100]]), "destroy-create");
    assert.equal(await swipe([["touchstart", 80], ["touchend", 180]]), "gpr");
    assert.equal(await swipe([
      ["pointerdown", 205], ["touchstart", 205], ["pointercancel", 180],
      ["touchmove", 146], ["touchend", 91],
    ]), "destroy-create");
    assert.equal(await swipe([
      ["touchstart", 95], ["pointerdown", 95], ["pointermove", 132],
      ["touchmove", 132], ["pointerup", 202], ["touchend", 202],
    ], ".disc"), "gpr");
    for (const tail of [
      [["touchmove", 190], ["touchend", 185]],
      [["touchmove", 180, 90], ["touchend", 100, 50]],
      [["touchmove", 105], ["touchcancel", 87]],
      [["touchstart", 200, 190, 2], ["touchend", 96]],
    ]) {
      assert.equal(await swipe([["touchstart", 210], ...tail]), "gpr");
    }
    assert.equal(await swipe([["touchstart", 210], ["touchend", 80]], ".actions a"), "gpr");
    assert.equal(await page.locator(".feature").evaluate(el => el.style.getPropertyValue("--drag")), "");
    await page.locator(".pager [data-action=forward]").tap();
    await page.waitForSelector("main[data-release=destroy-create]");
    await page.locator(".sleeve").tap();
    await page.waitForURL("**/#destroy-create");
    assert.deepEqual(errors, []);
    console.log("WebKit swipe sequences, cancellation, scroll direction, multitouch and taps passed.");
  } finally {
    await browser.close();
  }
})();
