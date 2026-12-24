// Optional browser regression checks. Start preview.mjs first.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({channel: "chrome", args: ["--mute-audio"]});
  const page = await browser.newPage();
  const base = "http://127.0.0.1:8765/my-music-collection/";
  page.setDefaultTimeout(5000);
  const errors = [];
  const requests = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => { if (r.resourceType() === "media") requests.push(r.url()); });
  const click = selector => page.locator(selector).first().click();
  const control = key => click(".dock [data-action=" + key + "]");
  const jump = i => click(`main .row[data-index="${i}"]`);
  const visit = async id => {
    await page.evaluate(id => location.hash = id, id);
    await page.waitForSelector(`.tracks [data-album="${id}"]`);
  };
  const playing = (time = 0, src) => page.waitForFunction(([t, expected]) =>
    (!expected || sound.getAttribute("src") === expected) &&
    !sound.paused && !sound.seeking && sound.readyState >= 2 &&
    sound.currentTime > t + .02 && sound.currentTime < t + 3, [time, src]);
  const scrub = (seconds, kind = "track") => page.evaluate(([seconds, kind]) => {
    const input = document.querySelector("[data-range=" + kind + "]");
    input.value = seconds;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, [seconds, kind]);
  try {
    await page.goto(base);
    await page.waitForSelector("article");
    await page.evaluate(() => { window.sound = document.querySelector("audio"); });
    assert.equal(requests.length, 0);
    assert.equal(await page.locator("audio").count(), 1);
    const catalog = await page.evaluate(async () => (await import("./catalog.js")).albums);
    const continuous = catalog.find(a => a.master);
    const longestTitle = continuous.tracks.reduce((best, track, i) =>
      track.title.length > continuous.tracks[best].title.length ? i : best, 0);
    const lastStart = continuous.tracks.at(-1).start;
    for (const a of catalog) {
      await visit(a.id);
      if (a.master) continue;
      for (let i = 0; i < a.tracks.length; i++) {
        await jump(i);
        await playing(0, a.tracks[i].src);
        const [src, duration] = await page.evaluate(() => [sound.getAttribute("src"),sound.duration]);
        assert.equal(src, a.tracks[i].src);
        if (Math.abs(duration - a.tracks[i].duration) > .3) console.warn("Check duration", src, duration);
      }
      console.log("Decoded", a.id, a.tracks.length);
    }
    await visit("gpr");
    await click(".primary");
    await playing(0, catalog[0].tracks[0].src);
    await scrub(207.75);
    await page.waitForFunction(() => sound.src.includes("Overworld"));
    await playing();
    await control("prev");
    await playing(0, catalog[0].tracks[0].src);
    await control("toggle");
    await page.waitForFunction(() => sound.paused);
    await scrub(22);
    await control("toggle");
    await playing(22);
    await visit("destroy-create");
    await click(".mini");
    await click("[data-action=collapse]");
    assert(await page.evaluate(() => sound.currentTime > 22 && !sound.paused));
    await control("shuffle");
    await control("queue");
    const order = await page.locator("#queue .row").evaluateAll(rows => rows.map(r => +r.dataset.index));
    assert.equal(new Set(order).size,10);
    assert.equal(order[0],0);
    await click("[data-action=close]");
    await control("next");
    await playing(0, catalog[0].tracks[order[1]].src);
    assert.equal(await page.evaluate(() => sound.getAttribute("src")), catalog[0].tracks[order[1]].src);
    await control("shuffle");
    await page.locator(".dock [data-range=volume]").evaluate(el => {
      el.value = ".61";
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    console.log("Transport, auto advance, pause, navigation, queue and shuffle passed");
    await jump(longestTitle);
    await playing(continuous.tracks[longestTitle].start);
    assert(await page.evaluate(() => sound.volume < .61));
    await page.waitForFunction(() => Math.abs(sound.volume - .61) < .001);
    assert(await page.locator(".dock [data-action=shuffle]").isDisabled());
    await page.evaluate(() => {
      window.events = [];
      window.skips = [];
      window.gains = [];
      // Observe the actual volume at each seek, before asynchronous DOM events.
      for (const prop of ["currentTime", "volume"]) {
        const { get, set } = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, prop);
        Object.defineProperty(sound, prop, { configurable: true, get, set(value) {
          if (prop === "currentTime") skips.push([value, this.volume]);
          else gains.push(value);
          set.call(this, value);
        }});
      }
      for (const name of ["loadstart","pause","seeking","waiting","volumechange"]) {
        sound.addEventListener(name, () => events.push(name));
      }
      for (const i of [1,15,2,33,27,17,5,3]) document.querySelectorAll("main .row")[i].click();
    });
    await playing(309);
    assert.deepEqual(await page.evaluate(() => skips), [[309, 0]]);
    const ramp = await page.evaluate(() => gains.slice(0, gains.indexOf(0) + 1));
    assert(ramp.length > 1 && ramp.every((v, i) => !i || v <= ramp[i - 1]));
    await page.waitForFunction(() => sound.volume > .01);
    await page.evaluate(() => {
      gains.length = skips.length = 0;
      window.beforeSkip = sound.volume;
      document.querySelectorAll("main .row")[4].click();
    });
    await playing(377);
    assert.deepEqual(await page.evaluate(() => skips), [[377, 0]]);
    assert(await page.evaluate(() => gains.slice(0, gains.indexOf(0) + 1).every(v => v <= beforeSkip)));
    await page.evaluate(() => {
      delete sound.currentTime;
      delete sound.volume;
    });
    await jump(3);
    await playing(309);
    await page.waitForFunction(() => sound.volume === .61);
    assert(!(await page.evaluate(() => events.includes("loadstart"))));
    await scrub(67.4);
    await page.waitForFunction(() => !sound.seeking && sound.currentTime >= 376.4 && sound.currentTime < 377);
    await page.evaluate(() => events.length = 0);
    await page.waitForFunction(() => document.querySelector(".dock .song").textContent === "Into the night");
    assert.deepEqual(await page.evaluate(() => events), []);
    assert.equal(await page.evaluate(() => navigator.mediaSession.metadata.title),"Into the night");
    assert.match(await page.locator("h3 .active").textContent(),/Emotion Picture/);
    await control("prev");
    await playing(309);
    await control("next");
    await playing(377);
    await click(".mini");
    await scrub(lastStart, "album");
    await playing(lastStart);
    await click("[data-action=collapse]");
    await control("repeat");
    await scrub(continuous.total - lastStart - .5);
    await playing();
    await control("repeat");
    await scrub(91.7);
    await playing();
    await control("repeat");
    // Start outside Intro's first seconds so the pre-skip clock cannot satisfy
    // the restart check during the outgoing fade.
    await scrub(12);
    await playing(12);
    await click(".primary");
    await playing();
    assert.equal(await page.evaluate(() => sound.volume),.61);
    console.log("Continuous master, fade, rapid jumps, chapter crossing, session, both repeats passed");
    // Let the audio clock cross every boundary naturally after a short lead-in.
    for (const [i, track] of catalog[1].tracks.entries()) {
      if (!i) continue;
      await page.evaluate(time => sound.currentTime = time - .55, track.start);
      await page.waitForFunction(time => !sound.seeking && sound.readyState > 2 &&
        sound.currentTime >= time - .56 && sound.currentTime < time, track.start);
      await page.evaluate(() => events.length = 0);
      await page.waitForFunction(i =>
        document.querySelector("main .row[aria-current]").dataset.index === String(i), i);
      assert.deepEqual(await page.evaluate(() => [events, sound.paused,
        navigator.mediaSession.metadata.title, document.querySelector(".dock .song").textContent]),
        [[], false, track.title, track.title]);
    }
    console.log("All natural track boundaries passed");
    for (const [width,height] of [[320,568],[375,667],[390,844],[412,915],[768,1024],[1024,768],[1366,768]]) {
      await page.setViewportSize({width,height});
      await jump(longestTitle);
      await playing(continuous.tracks[longestTitle].start);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await click(".mini");
      assert(await page.evaluate(() => {
        const d = document.querySelector("#listening");
        return d.scrollWidth <= d.clientWidth && d.querySelector("h2").scrollWidth <= d.clientWidth;
      }));
      await click("[data-action=collapse]");
      await jump(0);
      await playing();
      await page.evaluate(() => scrollTo(0,document.body.scrollHeight));
      assert(await page.evaluate(() => document.querySelector("main .row:last-child").getBoundingClientRect().bottom <= document.querySelector(".dock").getBoundingClientRect().top));
      await click(".back");
      await page.waitForSelector(".cards");
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await visit("destroy-create");
    }
    console.log("Layout and long titles passed");
    await visit("gpr");
    await page.route("**/*.mp3", route => route.fulfill({status:404}));
    await jump(5);
    await page.waitForSelector(".dock .status:not(:empty)");
    await page.waitForFunction(() => document.querySelector(".dock .status").textContent.includes("unavailable"));
    await page.unroute("**/*.mp3");
    await control("toggle");
    await playing();
    await page.route("**/*.mp3", route => route.fulfill({contentType:"audio/mpeg",body:"invalid audio"}));
    await jump(2);
    await page.waitForFunction(() => document.querySelector(".dock .status").textContent.includes("unsupported"));
    await page.unroute("**/*.mp3");
    await control("next");
    await playing();
    assert.deepEqual(errors, []);
    console.log("Missing and invalid media, retry and skip passed");
  } catch (e) {
    console.error(await page.evaluate(() => [location.href, sound.src, sound.currentTime, sound.duration, sound.error?.message, sound.paused, sound.volume, document.querySelector(".dock .status").textContent]),errors);
    throw e;
  } finally { await browser.close(); }
})();
