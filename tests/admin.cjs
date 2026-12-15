const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const root = path.resolve(__dirname, "..");
const out = path.join(os.tmpdir(), "portfolio-clockwork-qa");
fs.mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ["scripts/dev-server.cjs"], {
  cwd: root,
  env: { ...process.env, PORT: "0" },
  stdio: ["ignore", "pipe", "inherit"],
});
(async () => {
  const baseURL = await new Promise((resolve, reject) => {
    server.stdout.on("data", (chunk) => {
      const match = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) resolve(match[0]);
    });
    server.once("error", reject);
  });
  const browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ||
      (process.platform === "win32"
        ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
        : undefined),
  });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1200, height: 900 },
    });
    const errors = [],
      writes = [],
      texliveRequests = [];
    let failWrite = false,
      missingBlog = false,
      missingResume = false,
      signedIn = false,
      sequence = 10;
    const user = {
      id: "11111111-1111-4111-8111-111111111111",
      aud: "authenticated",
      role: "authenticated",
      email: "admin@portfolio.local",
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    };
    const jwt = [
      Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
        "base64url",
      ),
      Buffer.from(
        JSON.stringify({
          sub: user.id,
          email: user.email,
          exp: Math.floor(Date.now() / 1000) + 3600,
        }),
      ).toString("base64url"),
      "test-signature",
    ].join(".");
    const db = {
      portfolio_config: [
        {
          id: "main",
          hero_name: "Naveen Jayaraj",
          hero_tagline: "Developer",
          about_text: "About me.",
          contact_email: "qa@example.com",
          profile_image_url: "",
          skills_data: {
            id: "Legacy tree",
            children: [
              {
                id: "Programming",
                children: [
                  { id: "Python", icon: "python" },
                  { id: "JavaScript" },
                  { id: "SQL" },
                ],
              },
            ],
          },
        },
      ],
      portfolio_works: Array.from({ length: 5 }, (_, i) => ({
        id: "project-" + i,
        title: "Project " + (i + 1),
        description: "Description " + i,
        image_url: baseURL + "/assets/images/projects/project-omr.webp",
        live_url: "https://example.com",
        repo_url: "",
        sort_order: i,
        is_visible: true,
      })),
      portfolio_certificates: [
        {
          id: "cert-1",
          title: "Certificate one",
          image_url: baseURL + "/assets/images/projects/project-omr.webp",
          sort_order: 0,
          is_visible: true,
        },
      ],
      portfolio_posts: [],
      portfolio_resumes: [],
      portfolio_terminal_commands: [],
    };
    db.portfolio_works.push({
      id: "hidden-project",
      title: "Hidden project",
      description: "",
      is_visible: false,
      sort_order: -1,
    });
    await ctx.route("https://texlive.net/**", async (route) => {
      const req = route.request();
      texliveRequests.push({
        url: req.url(),
        method: req.method(),
        body: req.postData() || "",
      });
      return route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: "<!doctype html><html><body>Mock TeX Live PDF Viewer</body></html>",
      });
    });
    await ctx.route(
      "https://ahocghrgdrwollilrzqe.supabase.co/**",
      async (route) => {
        const req = route.request(),
          parsed = new URL(req.url()),
          pathname = parsed.pathname;
        const reply = (body, status = 200) =>
          route.fulfill({
            status,
            contentType: "application/json",
            body: JSON.stringify(body),
          });
        if (pathname.includes("/auth/v1/token")) {
          if (req.postDataJSON().password !== "test-password")
            return reply(
              {
                error: "invalid_grant",
                error_description: "Invalid login credentials",
              },
              400,
            );
          signedIn = true;
          return reply({
            access_token: jwt,
            refresh_token: "test-refresh",
            expires_in: 3600,
            token_type: "bearer",
            user,
          });
        }
        if (pathname.includes("/auth/v1/user"))
          return signedIn
            ? reply(user)
            : reply({ message: "Not signed in" }, 401);
        if (pathname.includes("/auth/v1/logout")) {
          signedIn = false;
          return route.fulfill({ status: 204 });
        }
        if (pathname.includes("/storage/")) {
          if (req.method() === "POST") {
            writes.push({ table: "storage", method: "POST" });
            return reply({ Key: pathname });
          }
          return route.fulfill({
            status: 200,
            contentType: "image/webp",
            body: fs.readFileSync(
              path.join(root, "assets/images/projects/project-omr.webp"),
            ),
          });
        }
        const table = pathname.split("/").pop();
        if (table === "portfolio_posts" && missingBlog)
          return reply(
            {
              code: "PGRST205",
              message: "Could not find the table public.portfolio_posts",
            },
            404,
          );
        if (table === "portfolio_resumes" && missingResume)
          return reply(
            {
              code: "PGRST205",
              message: "Could not find the table public.portfolio_resumes",
            },
            404,
          );
        if (!db[table])
          throw new Error("Unexpected backend request " + pathname);
        const id = parsed.searchParams.get("id")?.replace("eq.", "");
        if (req.method() === "GET") {
          let rows = db[table].filter((item) => !id || item.id === id);
          if (parsed.searchParams.get("is_visible") === "eq.true")
            rows = rows.filter((item) => item.is_visible);
          rows = [...rows].sort(
            (a, b) =>
              (a.sort_order || 0) - (b.sort_order || 0) ||
              a.id.localeCompare(b.id),
          );
          return reply(table === "portfolio_config" ? rows[0] : rows);
        }
        if (!signedIn) return reply({ message: "Unauthorized" }, 403);
        if (failWrite) return reply({ message: "Test save denied" }, 403);
        const body = req.postData() ? req.postDataJSON() : null;
        writes.push({ table, method: req.method(), body });
        let changed = [];
        if (req.method() === "POST") {
          for (const item of Array.isArray(body) ? body : [body]) {
            const previous = db[table].find((row) => row.id === item.id);
            if (previous) {
              Object.assign(previous, item);
              changed.push(previous);
            } else {
              const created = {
                ...item,
                id: item.id || "created-" + sequence++,
              };
              db[table].push(created);
              changed.push(created);
            }
          }
        } else if (req.method() === "PATCH") {
          changed = db[table].filter((row) => row.id === id);
          changed.forEach((row) => Object.assign(row, body));
        } else if (req.method() === "DELETE") {
          changed = db[table].filter((row) => row.id === id);
          db[table] = db[table].filter((row) => row.id !== id);
        }
        return reply(changed.map((item) => ({ id: item.id })));
      },
    );
    const page = await ctx.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    const waitStatus = (message) =>
      page.waitForFunction(
        (message) => document.getElementById("status").textContent === message,
        message,
      );
    const openSection = (section) =>
      page.locator(`[data-section="${section}"]`).click();
    const row = (section, title) =>
      page.locator(`#${section}-list .item`).filter({
        has: page.getByRole("heading", { name: title, exact: true }),
      });
    const save = async () => {
      await page.locator('#editor-form button[type="submit"]').click();
      await page.waitForFunction(() => !document.getElementById("editor").open);
      await waitStatus("Saved.");
    };
    await page.goto(baseURL + "/admin.html", { waitUntil: "networkidle" });
    assert(await page.locator("#login").isVisible());
    assert(!(await page.locator("#settings").isVisible()));
    await page.locator('#login-form [name="password"]').fill("wrong-password");
    await page.locator("#login-form button").click();
    await page.waitForFunction(() =>
      document.getElementById("status").classList.contains("error"),
    );
    assert(await page.locator("#login").isVisible());
    await page.locator('#login-form [name="password"]').fill("test-password");
    await page.locator("#login-form button").click();
    await page.waitForSelector("#projects-list .item", { state: "attached" });
    await page.locator('#general-form [name="hero_name"]').fill("Updated name");
    assert.equal(await page.locator("#general-live-name").textContent(), "Updated name");
    await page.locator("#general-form button").click();
    await waitStatus("Settings saved.");
    assert.equal(db.portfolio_config[0].hero_name, "Updated name");
    await openSection("skills");
    assert.equal(await page.locator(".skill-row").count(), 3);
    await page.locator(".skill-row input").first().fill("Python 3");
    await page
      .getByRole("button", { name: "Hide: JavaScript", exact: true })
      .click();
    await page.locator("#add-skill").click();
    await page.locator(".skill-row input").last().fill("Rust");
    await page
      .locator(".skill-row")
      .last()
      .getByRole("button", { name: /^Move up:/ })
      .click();
    await page
      .getByRole("button", { name: "Move up: Rust", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Remove: SQL", exact: true })
      .click();
    failWrite = true;
    await page.locator("#save-skills").click();
    await page.waitForFunction(() =>
      document
        .getElementById("skills-status")
        .textContent.includes("Test save denied"),
    );
    assert.equal(
      await page.locator(".skill-row input").first().inputValue(),
      "Python 3",
    );
    assert(!db.portfolio_config[0].skills_data.portfolio_skills);
    failWrite = false;
    await page.locator("#save-skills").click();
    await page.waitForFunction(
      () =>
        document.getElementById("skills-status").textContent ===
        "Skills saved.",
    );
    assert.deepEqual(db.portfolio_config[0].skills_data.portfolio_skills, [
      { name: "Python 3", is_visible: true },
      { name: "Rust", is_visible: true },
      { name: "JavaScript", is_visible: false },
    ]);
    assert.equal(
      db.portfolio_config[0].skills_data.children[0].children[0].icon,
      "python",
    );
    assert.deepEqual(
      await page.locator("#skills-preview-strip .skill-preview-chip").allTextContents(),
      ["Python 3", "Rust"],
    );
    await page.locator('[data-skill-vis="hidden"]').click();
    assert.equal(await page.locator(".skill-row").count(), 1);
    await page.locator('[data-skill-vis="all"]').click();
    assert.equal(await page.locator(".skill-row").count(), 3);
    await page.locator("#skill-quick-category").selectOption("AI & ML");
    await page.locator("#skill-quick-input").fill("PyTorch, FastAPI");
    await page.locator("#add-skill-quick").click();
    assert.equal(await page.locator(".skill-row").count(), 5);
    await page.locator("#skills-filter-cat").selectOption("AI & ML");
    assert.equal(await page.locator(".skill-row").count(), 2);
    await page.locator("#skills-search").fill("pyt");
    assert.equal(await page.locator(".skill-row").count(), 1);
    await page.locator("#skills-search").fill("");
    await page.locator("#skills-filter-cat").selectOption("all");
    await page.getByRole("button", { name: "Remove: PyTorch", exact: true }).click();
    await page.getByRole("button", { name: "Remove: FastAPI", exact: true }).click();
    await page.locator("#skill-quick-category").selectOption("");
    await page.locator("#save-skills").click();
    await page.waitForFunction(
      () =>
        document.getElementById("skills-status").textContent ===
        "Skills saved.",
    );
    await page.screenshot({
      path: path.join(out, "admin-skills.png"),
      fullPage: true,
    });
    assert.deepEqual(
      await page.evaluate(() =>
        window.portfolioSkills.read({ portfolio_skills: [] }),
      ),
      [],
    );
    await openSection("projects");
    await page.screenshot({
      path: path.join(out, "admin-desktop.png"),
      fullPage: true,
    });
    assert.equal(await page.locator("#projects-list .item").count(), 6);
    assert.equal(await page.locator("#projects-summary").textContent(), "5 visible · 1 hidden");
    assert.equal(await page.locator("#projects-list .item-thumb").count(), 5);
    await page.locator('[data-list-vis="projects:hidden"]').click();
    assert.equal(await page.locator("#projects-list .item").count(), 1);
    await page.locator('[data-list-vis="projects:all"]').click();
    await page.locator("#projects-search").fill("Project 4");
    assert.equal(await page.locator("#projects-list .item").count(), 1);
    await page.locator("#projects-search").fill("");
    assert.equal(await page.locator("#projects-list .item").count(), 6);
    await row("projects", "Project 4")
      .getByRole("button", { name: "Move up:", exact: false })
      .click();
    await waitStatus("Order saved.");
    assert(
      db.portfolio_works.find((item) => item.title === "Project 4").sort_order <
        db.portfolio_works.find((item) => item.title === "Project 3")
          .sort_order,
    );
    assert(
      (await row("projects", "Project 4").textContent()).includes("Main page"),
    );
    assert(
      (await row("projects", "Project 3").textContent()).includes(
        "Show all projects",
      ),
    );
    const publicPage = await ctx.newPage();
    publicPage.on("pageerror", (error) => errors.push(error.message));
    let hashnodeCalls = 0;
    publicPage.on("request", (request) => {
      if (request.url().includes("hashnode")) hashnodeCalls++;
    });
    await publicPage.goto(baseURL, { waitUntil: "networkidle" });
    assert.deepEqual(
      await publicPage.locator("#skills-list span").allTextContents(),
      ["Python 3", "Rust"],
    );
    await publicPage.locator("#terminal-shortcut").click();
    await publicPage.locator("#terminal-input").fill("skills");
    await publicPage.locator("#terminal-input").press("Enter");
    const skillsOutput = await publicPage
      .locator("#terminal-output")
      .textContent();
    assert(skillsOutput.includes("Python 3") && skillsOutput.includes("Rust"));
    assert(!skillsOutput.includes("JavaScript"));
    await publicPage.keyboard.press("Escape");
    assert.deepEqual(
      await publicPage.locator("#project-selector button").allTextContents(),
      ["01Project 1", "02Project 2", "03Project 4"],
    );
    await publicPage.locator("#all-projects-toggle").click();
    assert.equal(await publicPage.locator(".project-row:visible").count(), 3);
    await row("projects", "Project 1")
      .getByRole("button", { name: "Hide:" })
      .click();
    await waitStatus("Visibility saved.");
    await publicPage.reload({ waitUntil: "networkidle" });
    assert.deepEqual(
      await publicPage.locator("#project-selector button").allTextContents(),
      ["01Project 2", "02Project 4", "03Project 3"],
    );
    await page.locator('[data-add="projects"]').click();
    await page.locator('#editor-form [name="title"]').fill("New project");
    await page
      .locator('#editor-form [name="description"]')
      .fill("A new project.");
    await page
      .locator('#editor-form [name="live_url"]')
      .fill("https://example.com/new");
    failWrite = true;
    await page.locator('#editor-form button[type="submit"]').click();
    await page.waitForFunction(() =>
      document
        .getElementById("editor-status")
        .textContent.includes("Test save denied"),
    );
    assert.equal(
      await page.locator('#editor-form [name="title"]').inputValue(),
      "New project",
    );
    assert(!db.portfolio_works.some((item) => item.title === "New project"));
    failWrite = false;
    await save();
    page.once("dialog", (dialog) => dialog.dismiss());
    await row("projects", "New project")
      .getByRole("button", { name: "Delete:" })
      .click();
    assert(db.portfolio_works.some((item) => item.title === "New project"));
    page.once("dialog", (dialog) => dialog.accept());
    await row("projects", "New project")
      .getByRole("button", { name: "Delete:" })
      .click();
    await waitStatus("Deleted.");
    assert(!db.portfolio_works.some((item) => item.title === "New project"));
    await page.reload({ waitUntil: "networkidle" });
    assert(await page.locator("#settings").isVisible());
    await openSection("certifications");
    await page.locator('[data-add="certifications"]').click();
    await page.locator('#editor-form [name="title"]').fill("New certification");
    await page
      .locator('#editor-form [name="image_file"]')
      .setInputFiles(
        path.join(root, "assets/images/projects/project-omr.webp"),
      );
    await save();
    assert(writes.some((write) => write.table === "storage"));
    await row("certifications", "New certification")
      .getByRole("button", { name: "Move up:" })
      .click();
    await waitStatus("Order saved.");
    await row("certifications", "Certificate one")
      .getByRole("button", { name: "Hide:" })
      .click();
    await waitStatus("Visibility saved.");
    await publicPage.reload({ waitUntil: "networkidle" });
    assert.deepEqual(
      await publicPage.locator(".certificate-button span").allTextContents(),
      ["New certification ↗"],
    );
    page.once("dialog", (dialog) => dialog.accept());
    await row("certifications", "Certificate one")
      .getByRole("button", { name: "Delete:" })
      .click();
    await waitStatus("Deleted.");
    await openSection("blog");
    await page.locator('[data-add="blog"]').click();
    assert(await page.locator("#editor").evaluate((el) => el.classList.contains("blog-studio")));
    assert(await page.locator("#blog-live-pane").isVisible());
    const postText =
      'First paragraph with *italic*, ==highlight==, and ~~old~~.\n\n<img src=x onerror="window.badBlog=true">\n\nFinal paragraph.';
    await page.locator('#editor-form [name="title"]').fill("My first post");
    await page.locator('#editor-form [name="excerpt"]').fill("A summary.");
    await page.locator('#editor-form [name="body"]').fill(postText);
    assert.equal(await page.locator("#blog-live-title").textContent(), "My first post");
    assert.equal(await page.locator("#blog-live-body mark").textContent(), "highlight");
    assert.equal(await page.locator("#blog-live-body em").textContent(), "italic");
    assert.equal(await page.locator("#blog-live-body del").textContent(), "old");
    await page.locator("#blog-callout-select").selectOption("TIP");
    await page.locator('[data-blog-fmt="table"]').click();
    await page.locator('[data-blog-fmt="codeblock"]').click();
    assert.equal(await page.locator("#blog-live-body .blog-callout-tip").count(), 1);
    assert.equal(await page.locator("#blog-live-body .blog-table").count(), 1);
    assert.equal(await page.locator("#blog-live-body .blog-code-block").count(), 1);
    await page.locator("#post-preview summary").click();
    assert(
      (await page.locator("#preview-content").textContent()).includes("<img"),
    );
    assert.equal(await page.locator("#preview-content img").count(), 0);
    await page.locator('#editor-form [name="body"]').press("Control+End");
    await page.locator('[data-insert="link"]').click();
    await page.locator("#blog-insert-text").fill("Project repository");
    await page.locator("#blog-insert-url").fill("https://example.com/project");
    await page.locator("#blog-insert-confirm").click();
    await page.locator('[data-insert="image"]').click();
    await page.locator("#blog-insert-text").fill("The OMR grading interface");
    await page
      .locator("#blog-image-file")
      .setInputFiles(
        path.join(root, "assets/images/projects/project-omr.webp"),
      );
    await page.locator("#blog-image-upload").click();
    await page.waitForFunction(
      () =>
        document.querySelector("#preview-content img") &&
        !document.querySelector('#editor-form [name="body"]').disabled,
    );
    assert.equal(
      await page.locator("#preview-content a").getAttribute("href"),
      "https://example.com/project",
    );
    const savedBody = await page
      .locator('#editor-form [name="body"]')
      .inputValue();
    await save();
    assert.equal(db.portfolio_posts[0].is_visible, false);
    assert.equal(db.portfolio_posts[0].body, savedBody.trim());
    await publicPage.reload({ waitUntil: "networkidle" });
    assert.equal(await publicPage.locator(".portfolio-post").count(), 0);
    await row("blog", "My first post")
      .getByRole("button", { name: "Publish:" })
      .click();
    await waitStatus("Visibility saved.");
    await publicPage.reload({ waitUntil: "networkidle" });
    await publicPage.locator("#blog > summary").click();
    assert.equal(await publicPage.locator(".post-cover").count(), 1);
    await publicPage
      .locator("#blog")
      .screenshot({ path: path.join(out, "blog-cards.png") });
    await publicPage.locator(".read-post-button").click();
    assert(await publicPage.locator("#blog-viewer").evaluate((el) => el.open));
    assert.equal(
      await publicPage.locator("#blog-viewer-title").textContent(),
      "My first post",
    );
    assert.equal(await publicPage.locator("#blog-viewer-body img").count(), 1);
    assert.equal(
      await publicPage.locator("#blog-viewer-body img").getAttribute("alt"),
      "The OMR grading interface",
    );
    assert.equal(
      await publicPage.locator("#blog-viewer-body a").getAttribute("href"),
      "https://example.com/project",
    );
    assert.equal(
      await publicPage.locator("#blog-viewer-body a").getAttribute("rel"),
      "noopener noreferrer",
    );
    assert(
      (await publicPage.locator("#blog-viewer-body").textContent()).includes(
        "<img src=x",
      ),
    );
    assert.equal(
      await publicPage.evaluate(() => document.body.style.overflow),
      "hidden",
    );
    await publicPage.screenshot({
      path: path.join(out, "blog-reader-desktop.png"),
    });
    await publicPage.keyboard.press("Escape");
    await publicPage.waitForFunction(
      () =>
        !document.getElementById("blog-viewer").open &&
        document.body.style.overflow !== "hidden",
    );
    assert(
      await publicPage
        .locator(".read-post-button")
        .evaluate((el) => document.activeElement === el),
    );
    await publicPage.setViewportSize({ width: 390, height: 844 });
    await publicPage.locator(".read-post-button").click();
    await publicPage.screenshot({
      path: path.join(out, "blog-reader-mobile.png"),
    });
    assert(
      await publicPage.evaluate(
        () =>
          document.querySelector(".blog-reader-scroll").scrollWidth <=
          document.querySelector(".blog-reader-scroll").clientWidth,
      ),
    );
    await publicPage.locator("#close-blog-viewer").click();
    assert(
      !(await publicPage.locator("#blog-viewer").evaluate((el) => el.open)),
    );
    const safety = await publicPage.evaluate(() => {
      const node = document.createElement("div");
      node.append(
        window.portfolioBlog.render(
          "## A heading\n\n**Bold** and `code`\n\n- First\n- Second\n\n[bad](javascript:alert%281%29)\n\n![bad](data:image/svg+xml,evil)\n\n<script>window.badBlog=true</script>",
        ),
      );
      return {
        scripts: node.querySelectorAll("script").length,
        links: node.querySelectorAll("a").length,
        images: node.querySelectorAll("img").length,
        heading: node.querySelector("h3")?.textContent,
        list: node.querySelectorAll("li").length,
        strong: node.querySelector("strong")?.textContent,
      };
    });
    assert.deepEqual(safety, {
      scripts: 0,
      links: 0,
      images: 0,
      heading: "A heading",
      list: 2,
      strong: "Bold",
    });
    assert.equal(await publicPage.evaluate(() => !!window.badBlog), false);
    const richBlog = await publicPage.evaluate(() => {
      const node = document.createElement("div");
      node.append(
        window.portfolioBlog.render(
          "> Quote line\n\n> [!WARNING]\n> Watch out\n\n1. One\n2. Two\n\n- [x] Done\n- [ ] Todo\n\n---\n\n| A | B |\n| :--- | ---: |\n| x | y |\n\n```js\nconsole.log(1)\n```",
        ),
      );
      return {
        quotes: node.querySelectorAll("blockquote.blog-quote").length,
        warnings: node.querySelectorAll(".blog-callout-warning").length,
        ordered: node.querySelectorAll("ol li").length,
        tasks: node.querySelectorAll(".blog-task").length,
        done: node.querySelectorAll(".blog-task.is-done").length,
        hr: node.querySelectorAll("hr.blog-divider").length,
        tables: node.querySelectorAll("table.blog-table td").length,
        codeLang: node.querySelector(".blog-code-lang")?.textContent,
        statsWords: window.portfolioBlog.stats("hello **world** today").words,
      };
    });
    assert.deepEqual(richBlog, {
      quotes: 1,
      warnings: 1,
      ordered: 2,
      tasks: 2,
      done: 1,
      hr: 1,
      tables: 2,
      codeLang: "js",
      statsWords: 3,
    });
    assert.equal(hashnodeCalls, 0);
    await row("blog", "My first post")
      .getByRole("button", { name: "Edit:" })
      .click();
    await page.locator('#editor-form [name="title"]').fill("Edited post");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(out, "admin-mobile-editor.png") });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await save();
    await row("blog", "Edited post")
      .getByRole("button", { name: "Unpublish:" })
      .click();
    await waitStatus("Visibility saved.");
    assert.equal(db.portfolio_posts[0].is_visible, false);
    page.once("dialog", (dialog) => dialog.accept());
    await row("blog", "Edited post")
      .getByRole("button", { name: "Delete:" })
      .click();
    await waitStatus("Deleted.");
    assert.equal(db.portfolio_posts.length, 0);
    await openSection("projects");
    await page.screenshot({
      path: path.join(out, "admin-mobile.png"),
      fullPage: true,
    });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    // The terminal command redirects to the GUI, including an existing session.
    await publicPage.locator("#terminal-shortcut").click();
    await publicPage.locator("#terminal-input").fill("su admin");
    await publicPage.locator("#terminal-input").press("Enter");
    await publicPage.waitForURL("**/admin.html");
    await publicPage.waitForSelector("#settings", { state: "visible" });
    missingBlog = true;
    await page.reload({ waitUntil: "networkidle" });
    await openSection("blog");
    assert(await page.locator("#blog-setup").isVisible());
    assert(await page.locator('[data-add="blog"]').isDisabled());
    missingBlog = false;
    await page.locator("#reload-blog").click();
    await waitStatus("Blog is ready.");
    assert(!(await page.locator('[data-add="blog"]').isDisabled()));
    // Resume tab: Overleaf-style split IDE, two folders (Company specific & Role specific), TeX Live + offline preview
    await page.setViewportSize({ width: 1200, height: 900 });
    const navBefore = await page.locator("#settings > nav").boundingBox();
    await openSection("resume");
    const navAfter = await page.locator("#settings > nav").boundingBox();
    assert.equal(Math.round(navBefore.width), Math.round(navAfter.width));
    assert.equal(Math.round(navBefore.y), Math.round(navAfter.y));
    assert(await page.locator('[data-folder="company"] h3').textContent() === "Company specific");
    assert(await page.locator('[data-folder="role"] h3').textContent() === "Role specific");
    await page.locator("#new-company-resume").click();
    await page.locator('#resume-form [name="title"]').fill("Google — AI Engineer");
    await page.locator('#resume-form [name="file_name"]').fill("google-ai");
    // Default engine is Overleaf/TeX Live pdflatex submitting into #resume-pdf-frame
    assert.equal(await page.locator("#resume-engine").inputValue(), "pdflatex");
    assert(await page.locator("#resume-pdf-frame").isVisible());
    await page.waitForFunction(
      () => document.getElementById("resume-compile-log").textContent.includes("Compiled with pdflatex"),
    );
    assert(texliveRequests.length >= 1);
    assert(texliveRequests[0].body.includes('name="engine"\r\n\r\npdflatex'));
    assert(texliveRequests[0].body.includes('name="filename[]"\r\n\r\ndocument.tex'));
    // Test folder collapse and big side-by-side split widths
    await page.locator("#toggle-folders").click();
    assert(await page.locator("#resume-workspace").evaluate((el) => el.classList.contains("folders-collapsed")));
    const splitMetrics = await page.evaluate(() => {
      const ed = document.querySelector(".resume-editor-pane").getBoundingClientRect();
      const pv = document.querySelector(".resume-preview-pane").getBoundingClientRect();
      return { edWidth: ed.width, pvWidth: pv.width, edHeight: ed.height, pvTop: pv.top, edTop: ed.top };
    });
    assert(splitMetrics.edWidth >= 450 && splitMetrics.pvWidth >= 450);
    assert(splitMetrics.edHeight >= 500);
    assert(Math.abs(splitMetrics.edTop - splitMetrics.pvTop) < 5);
    await page.locator("#toggle-folders").click();
    // Switch to offline preview engine to verify safe local LaTeX rendering
    await page.locator("#resume-engine").selectOption("local");
    const sampleTex = `\\documentclass{article}
\\newcommand{\\roleBadge}[1]{\\textbf{#1}}
\\begin{document}
\\begin{center}
  {\\LARGE \\textbf{Naveen Jayaraj}}
\\end{center}
\\section*{Experience}
\\roleBadge{RedBus} \\hfill 2024 -- Present
\\begin{itemize}
  \\item Built YOLOv8 hazard detection
\\end{itemize}
\\href{https://example.com/demo}{Live Demo}
\\href{javascript:alert(1)}{Blocked Link}
<script>window.badTex=true</script>
\\end{document}`;
    await page.locator("#resume-tex-input").fill(sampleTex);
    await page.locator("#run-tex").click();
    const previewHtml = await page.locator("#resume-preview-sheet").innerHTML();
    assert(previewHtml.includes("Naveen Jayaraj"));
    assert(previewHtml.includes("RedBus"));
    assert(previewHtml.includes("Built YOLOv8 hazard detection"));
    assert.equal(await page.locator("#resume-preview-sheet a").count(), 1);
    assert.equal(
      await page.locator("#resume-preview-sheet a").getAttribute("href"),
      "https://example.com/demo",
    );
    assert.equal(await page.locator("#resume-preview-sheet script").count(), 0);
    assert.equal(await page.evaluate(() => !!window.badTex), false);
    await page.locator("#save-resume").click();
    await page.waitForFunction(
      () => document.getElementById("resume-status").textContent === "Resume saved.",
    );
    assert.equal(db.portfolio_resumes.length, 1);
    assert.equal(db.portfolio_resumes[0].folder, "company");
    assert.equal(db.portfolio_resumes[0].file_name, "google-ai.tex");
    assert.equal(await page.locator("#resume-count-company").textContent(), "1");
    assert.equal(await page.locator("#resume-count-role").textContent(), "0");
    await page.locator("#new-role-resume").click();
    await page.locator('#resume-form [name="title"]').fill("ML Systems Engineer");
    await page.locator("#save-resume").click();
    await page.waitForFunction(
      () => document.getElementById("resume-status").textContent === "Resume saved.",
    );
    assert.equal(await page.locator("#resume-count-company").textContent(), "1");
    assert.equal(await page.locator("#resume-count-role").textContent(), "1");
    assert(
      (await page.locator("#resume-folder-company").textContent()).includes("google-ai.tex"),
    );
    assert(
      (await page.locator("#resume-folder-role").textContent()).includes("new-role-resume.tex"),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.setViewportSize({ width: 1200, height: 900 });
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("#delete-resume").click();
    await page.waitForFunction(
      () => document.getElementById("resume-status").textContent === "Resume deleted.",
    );
    assert.equal(await page.locator("#resume-count-role").textContent(), "0");
    missingResume = true;
    await page.reload({ waitUntil: "networkidle" });
    await openSection("resume");
    assert(await page.locator("#resume-setup").isVisible());
    assert(await page.locator("#new-company-resume").isDisabled());
    missingResume = false;
    await page.locator("#reload-resume").click();
    await waitStatus("Resumes are ready.");
    assert(!(await page.locator("#new-company-resume").isDisabled()));
    await page.locator("#logout").click();
    await page.waitForSelector("#login", { state: "visible" });
    await page.reload({ waitUntil: "networkidle" });
    assert(await page.locator("#login").isVisible());
    assert.deepEqual(errors, []);
    console.log(
      "PASS: settings authentication, project ordering/visibility/CRUD, certification upload/order/visibility/delete, blog drafts/publishing/edit/delete, failure recovery, redirect, mobile layouts, logout. All writes mocked.",
    );
    await ctx.close();
  } finally {
    await browser.close();
  }
})()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => server.kill());
