const { chromium } = require("playwright");
const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const assert = require("assert/strict");
const root = path.resolve(__dirname, "..");
const out = path.join(os.tmpdir(), "portfolio-clockwork-qa");
fs.mkdirSync(out, { recursive: true });
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.split("?")[0]);
  const file = path.join(root, name === "/" ? "index.html" : name);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) {
    res.writeHead(404);
    res.end();
    return;
  }
  const types = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "text/javascript",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
  };
  res.setHeader(
    "Content-Type",
    types[path.extname(file)] || "application/octet-stream",
  );
  res.end(fs.readFileSync(file));
});
(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseURL = `http://127.0.0.1:${server.address().port}`;
  const localChrome =
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ||
    (process.platform === "win32" &&
    fs.existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
      ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
      : undefined);
  const browser = await chromium.launch({
    executablePath: localChrome || undefined,
    headless: true,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1050 },
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.url().startsWith(baseURL) && response.status() >= 400)
        errors.push(
          `Local resource failed: ${response.url()} (${response.status()})`,
        );
    });
    await page.route("**/rest/v1/portfolio_works*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          Array.from({ length: 5 }, (_, i) => ({
            id: "project-" + i,
            title: "Project " + (i + 1),
            description: "A project description.",
            image_url: baseURL + "/assets/images/projects/project-omr.webp",
            is_visible: true,
            sort_order: i,
            live_url: "https://example.com",
          })),
        ),
      }),
    );
    await page.goto(baseURL, { waitUntil: "networkidle", timeout: 45000 });
    await page.screenshot({ path: path.join(out, "desktop.png") });
    await page.screenshot({ path: path.join(out, "full.png"), fullPage: true });
    console.log(
      "Initial",
      await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        viewport: innerWidth,
        h1: getComputedStyle(document.querySelector("h1")).fontSize,
        time: document.getElementById("dial-time").textContent,
        projects: document.querySelectorAll(
          "#featured-projects .project-row:not([hidden])",
        ).length,
      })),
    );
    assert.equal(await page.locator(".project-row:visible").count(), 1);
    assert.equal(await page.locator("#project-selector button").count(), 3);
    const time = await page.locator("#dial-time").textContent();
    await page.waitForTimeout(1100);
    assert.notEqual(await page.locator("#dial-time").textContent(), time);
    assert.equal(
      await page.locator("#wind-clock, #clock-state, .session-meter").count(),
      0,
    );
    await page.locator("#sound-toggle").click();
    assert.equal(
      await page.locator("#sound-toggle").getAttribute("aria-pressed"),
      "true",
    );
    await page.locator("#sound-toggle").click();
    await page.locator("#motion-toggle").click();
    const frozen = await page.locator("#second-hand").getAttribute("style");
    await page.waitForTimeout(1100);
    assert.equal(
      await page.locator("#second-hand").getAttribute("style"),
      frozen,
    );
    await page.locator("#motion-toggle").click();
    assert(await page.locator("#project-1").isVisible());
    await page.locator('[data-project-select="2"]').click();
    assert(await page.locator("#project-3").isVisible());
    assert(!(await page.locator("#project-1").isVisible()));
    await page.locator('[data-project-select="2"]').press("Home");
    assert(await page.locator("#project-1").isVisible());
    await page.locator('[data-project-select="0"]').press("ArrowRight");
    assert(await page.locator("#project-2").isVisible());
    await page.locator('[data-project-select="0"]').click();
    assert(!(await page.locator("#project-4").isVisible()));
    assert.notEqual(
      await page
        .locator("#project-1 .project-screen")
        .evaluate((el) => getComputedStyle(el).transform),
      "none",
    );
    await page
      .locator("#works")
      .screenshot({ path: path.join(out, "work-selector.png") });
    await page.locator("#all-projects-toggle").click();
    assert.equal(await page.locator(".project-row:visible").count(), 3);
    assert(await page.locator("#project-4").isVisible());
    assert(await page.locator("#project-5").isVisible());
    await page.locator("#all-projects-toggle").click();
    assert.equal(await page.locator(".project-row:visible").count(), 1);
    await page.locator("#lab").screenshot({ path: path.join(out, "game.png") });
    await page.locator("#game-button").click();
    await page.waitForTimeout(3200);
    assert.equal(await page.locator("#game-display").textContent(), "??.??");
    await page.locator("#game-button").click();
    assert(
      (await page.locator("#game-result").textContent()).includes("early"),
    );
    assert.notEqual(await page.locator("#game-best").textContent(), "—");
    assert(
      Number(
        await page.evaluate(() => localStorage.getItem("clockwork-best")),
      ) > 0,
    );
    await page.locator("#game-reset").click();
    assert.equal(await page.locator("#game-status").textContent(), "STANDBY");
    await page.locator("#terminal-shortcut").click();
    assert(await page.locator("#terminal").evaluate((el) => el.open));
    await page.locator("#terminal-input").fill("help");
    await page.locator("#terminal-input").press("Enter");
    assert(
      (await page.locator("#terminal-output").textContent()).includes(
        "Available Commands",
      ),
    );
    await page.keyboard.press("Escape");
    await page.locator("#theme-toggle").click();
    assert(
      await page
        .locator("html")
        .evaluate((el) => el.classList.contains("dark")),
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(out, "dark.png") });
    await page.locator("#theme-toggle").click();
    for (const width of [320, 390, 560, 768, 1024]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
      const overflow = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        viewport: innerWidth,
        items: [...document.querySelectorAll("body *")]
          .filter(
            (el) =>
              el.getBoundingClientRect().right > innerWidth + 2 &&
              getComputedStyle(el).position !== "fixed",
          )
          .slice(0, 8)
          .map((el) => el.className),
      }));
      console.log("Layout", width, overflow);
      assert(overflow.width <= width, JSON.stringify(overflow));
      if (width === 390) {
        await page.screenshot({ path: path.join(out, "mobile.png") });
        await page.screenshot({
          path: path.join(out, "mobile-full.png"),
          fullPage: true,
        });
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.keyboard.press("Control+k");
    await page.locator("#terminal-input").fill("exit");
    await page.locator("#terminal-input").press("Enter");
    assert(!(await page.locator("#terminal").evaluate((el) => el.open)));
    await page.locator("#certificates summary").click();
    if (await page.locator(".certificate-button").count()) {
      await page.locator(".certificate-button").first().click();
      await page.keyboard.press("Escape");
      assert.equal(
        await page.locator("#image-modal").evaluate((el) => el.style.display),
        "none",
      );
    }
    const missing = await page.evaluate(() =>
      [...document.querySelectorAll('a[href^="#"]')]
        .filter((a) => !document.getElementById(a.hash.slice(1)))
        .map((a) => a.hash),
    );
    assert.deepEqual(missing, []);
    await page.goto(`${baseURL}/#terminal`, { waitUntil: "networkidle" });
    assert(await page.locator("#terminal").evaluate((el) => el.open));
    await page.locator("#terminal-input").fill("blog");
    await page.locator("#terminal-input").press("Enter");
    assert(await page.locator("#blog").evaluate((el) => el.open));
    assert(!(await page.locator("#terminal").evaluate((el) => el.open)));
    // Intercept all contact requests: no test message leaves the local browser.
    let contactMode = "success";
    let contactCalls = 0;
    await page.route("https://formspree.io/**", (route) => {
      contactCalls++;
      if (contactMode === "network") return route.abort();
      return route.fulfill({
        status: contactMode === "success" ? 200 : 422,
        contentType: "application/json",
        body: JSON.stringify(
          contactMode === "success"
            ? { ok: true }
            : { errors: [{ message: "Please try again." }] },
        ),
      });
    });
    const fillContact = async () => {
      await page.locator("#name").fill("Portfolio QA");
      await page.locator("#email").fill("qa@example.com");
      await page.locator("#message").fill("Intercepted local test.");
    };
    await fillContact();
    await page.locator("#contact-form button").click();
    await page.waitForFunction(() =>
      document
        .getElementById("form-status")
        .textContent.includes("successfully"),
    );
    assert.equal(await page.locator("#name").inputValue(), "");
    contactMode = "error";
    await fillContact();
    await page.locator("#contact-form button").click();
    await page.waitForFunction(() =>
      document
        .getElementById("form-status")
        .textContent.includes("Please try again"),
    );
    assert.equal(await page.locator("#name").inputValue(), "Portfolio QA");
    contactMode = "network";
    await page.locator("#contact-form button").click();
    await page.waitForFunction(() =>
      document
        .getElementById("form-status")
        .textContent.includes("network error"),
    );
    assert.equal(contactCalls, 3);
    assert(!(await page.locator("#contact-form button").isDisabled()));
    // The instrument and content still work with every external service blocked.
    const offline = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    await offline.route("**/*", (route) =>
      route.request().url().startsWith(baseURL)
        ? route.continue()
        : route.abort(),
    );
    const offlinePage = await offline.newPage();
    offlinePage.on("pageerror", (error) => errors.push(error.message));
    await offlinePage.goto(baseURL, { waitUntil: "networkidle" });
    assert.equal(
      await offlinePage.locator("#motion-toggle").getAttribute("aria-pressed"),
      "false",
    );
    assert.equal(
      await offlinePage
        .locator("html")
        .evaluate((el) => getComputedStyle(el).scrollBehavior),
      "auto",
    );
    assert.match(
      await offlinePage.locator("#dial-time").textContent(),
      /^\d{2}:\d{2}:\d{2}$/,
    );
    assert.equal(await offlinePage.locator(".project-row:visible").count(), 1);
    await offlinePage.locator("#terminal-shortcut").click();
    await offlinePage
      .locator("#terminal-input")
      .fill('echo <img src=x onerror="window.badInput=true">');
    await offlinePage.locator("#terminal-input").press("Enter");
    assert.equal(await offlinePage.evaluate(() => !!window.badInput), false);
    await offlinePage.locator("#terminal-input").fill("exit");
    await offlinePage.locator("#terminal-input").press("Enter");
    assert(!(await offlinePage.locator("#terminal").evaluate((el) => el.open)));
    await offline.close();
    const noJS = await browser.newContext({ javaScriptEnabled: false });
    const plain = await noJS.newPage();
    await plain.goto(baseURL, { waitUntil: "domcontentloaded" });
    assert.equal(await plain.locator(".project-row:visible").count(), 3);
    await noJS.close();
    console.log("ERRORS", errors);
    assert.deepEqual(errors, []);
    console.log("PASS. Screenshots:", out);
  } finally {
    await browser.close();
    server.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
  server.close();
});
