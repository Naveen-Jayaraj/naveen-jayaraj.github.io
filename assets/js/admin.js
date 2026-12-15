(() => {
  "use strict";
  const { client, url, text, element } = window.portfolioCMS;
  const $ = (id) => document.getElementById(id);
  const definitions = {
    projects: {
      table: "portfolio_works",
      singular: "project",
      fields: [
        "title",
        "description",
        "live_url",
        "repo_url",
        "image_url",
        "is_visible",
      ],
    },
    certifications: {
      table: "portfolio_certificates",
      singular: "certification",
      fields: ["title", "image_url", "is_visible"],
    },
    blog: {
      table: "portfolio_posts",
      singular: "post",
      fields: ["title", "excerpt", "body", "is_visible", "published_at"],
    },
  };
  const records = { projects: [], certifications: [], blog: [] };
  const loaded = new Set();
  let editing,
    dirty = false,
    generalDirty = false,
    skillsDirty = false,
    resumeDirty = false,
    busy = false;
  let skillItems = [],
    skillsSource = null,
    skillsReady = false;
  let resumes = [],
    resumesLoaded = false,
    activeResumeId = null;
  const status = (message, error = false, target = $("status")) => {
    target.textContent = message;
    target.classList.toggle("error", error);
  };
  function showLogin(message = "Sign in to manage your portfolio.") {
    $("settings").hidden = true;
    $("logout").hidden = true;
    $("login").hidden = false;
    $("editor").close();
    status(message);
  }
  const isAdmin = (user) =>
    user?.email?.toLowerCase() === "admin@portfolio.local";
  async function requireUser() {
    const { data, error } = await client.auth.getUser();
    if (error || !isAdmin(data.user)) {
      showLogin("Your session expired. Sign in again.");
      throw new Error("Please sign in with the administrator account.");
    }
  }
  async function operation(task, target = $("status")) {
    if (busy) return;
    busy = true;
    const controls = [
      ...document.querySelectorAll("button, input, textarea, select"),
    ];
    const previous = controls.map((control) => control.disabled);
    controls.forEach((control) => (control.disabled = true));
    status("Saving…", false, target);
    try {
      await requireUser();
      await task();
    } catch (error) {
      status(error.message || "Unable to save. Try again.", true, target);
    } finally {
      controls.forEach(
        (control, index) => (control.disabled = previous[index]),
      );
      Object.keys(definitions).forEach((kind) => {
        document.querySelector(`[data-add="${kind}"]`).disabled =
          !loaded.has(kind);
      });
      syncResumeControls();
      busy = false;
    }
  }
  function payloadFor(kind, item) {
    const fields = definitions[kind].fields;
    return Object.fromEntries(
      [...fields, "id", "sort_order"]
        .filter((field) => item[field] !== undefined)
        .map((field) => [field, item[field]]),
    );
  }
  async function mutate(query) {
    const { data, error } = await query.select("id");
    if (error) throw error;
    if (!data?.length)
      throw new Error(
        "Nothing was saved. Check that your account has permission, then reload.",
      );
    return data;
  }
  const listFilters = {
    projects: { query: "", vis: "all" },
    certifications: { query: "", vis: "all" },
    blog: { query: "", vis: "all" },
  };
  let dragListItem = { kind: null, index: null };
  function reorderList(kind, fromIndex, toIndex) {
    if (
      fromIndex === null ||
      toIndex === null ||
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= records[kind].length ||
      toIndex >= records[kind].length
    )
      return;
    operation(async () => {
      const next = [...records[kind]];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      await mutate(
        client
          .from(definitions[kind].table)
          .upsert(
            next.map((item, position) =>
              payloadFor(kind, { ...item, sort_order: position }),
            ),
          ),
      );
      await loadList(kind);
      status("Order saved.");
    });
  }
  function render(kind) {
    const list = $(`${kind}-list`);
    list.replaceChildren();
    const filter = listFilters[kind];
    const query = filter.query.trim().toLocaleLowerCase();
    const isFiltered = Boolean(query) || filter.vis !== "all";

    const visibleCount = records[kind].filter(
      (item) => item.is_visible !== false,
    ).length;
    const hiddenCount = records[kind].length - visibleCount;
    const summaryEl = $(`${kind}-summary`);
    if (summaryEl) {
      summaryEl.textContent =
        kind === "blog"
          ? `${visibleCount} published · ${hiddenCount} draft${hiddenCount === 1 ? "" : "s"}`
          : `${visibleCount} visible · ${hiddenCount} hidden`;
    }

    let visibleRank = 0;
    let renderedCount = 0;
    records[kind].forEach((item, index) => {
      const visible = item.is_visible !== false;
      if (visible) visibleRank++;
      const placement =
        kind === "projects" && visible
          ? visibleRank <= 3
            ? "Main page"
            : "Show all projects"
          : "";

      const haystack = [item.title, item.description, item.excerpt]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();
      if (query && !haystack.includes(query)) return;
      if (filter.vis === "visible" && !visible) return;
      if (filter.vis === "hidden" && visible) return;
      renderedCount++;

      const row = element(
        "article",
        null,
        `item${visible ? "" : " is-hidden"}`,
      );
      row.dataset.id = item.id;
      row.draggable = !isFiltered;
      if (!isFiltered) {
        row.addEventListener("dragstart", (event) => {
          dragListItem = { kind, index };
          row.classList.add("is-dragging");
          event.dataTransfer.effectAllowed = "move";
        });
        row.addEventListener("dragend", () => {
          dragListItem = { kind: null, index: null };
          row.classList.remove("is-dragging");
        });
        row.addEventListener("dragover", (event) => {
          if (dragListItem.kind !== kind || dragListItem.index === index) return;
          event.preventDefault();
        });
        row.addEventListener("drop", (event) => {
          event.preventDefault();
          if (dragListItem.kind !== kind || dragListItem.index === index) return;
          const from = dragListItem.index;
          dragListItem = { kind: null, index: null };
          reorderList(kind, from, index);
        });
      }

      const top = element("div", null, "item-top");
      const badges = element("div", null, "item-badges");
      if (!isFiltered) {
        const handle = element("span", "⋮⋮", "skill-drag-handle");
        handle.title = "Drag to reorder";
        badges.append(handle);
      }
      badges.append(
        element("span", `#${index + 1}`, "skill-rank"),
        element(
          "span",
          kind === "blog"
            ? visible
              ? "Published"
              : "Draft"
            : visible
              ? "Visible"
              : "Hidden",
          visible ? "item-badge" : "item-badge is-muted",
        ),
      );
      if (placement) {
        badges.append(element("span", placement, "item-badge is-accent"));
      }
      if (kind === "blog") {
        const stats = window.portfolioBlog.stats(item.body || "");
        if (stats.words) {
          badges.append(
            element(
              "span",
              `${stats.minutes} min read`,
              "item-badge is-muted",
            ),
          );
        }
      }
      top.append(badges);
      row.append(top);

      if (kind === "blog") {
        const cover = window.portfolioBlog.firstImage(item.body || "");
        if (cover && url(cover.src)) {
          const thumb = element("img", null, "item-thumb");
          thumb.src = cover.src;
          thumb.alt = item.title || "Post cover";
          thumb.loading = "lazy";
          row.append(thumb);
        }
      } else {
        const imgHref = url(item.image_url);
        if (imgHref) {
          const thumb = element("img", null, "item-thumb");
          thumb.src = imgHref;
          thumb.alt = item.title || kind;
          thumb.loading = "lazy";
          row.append(thumb);
        } else if (kind === "projects") {
          row.append(
            element("div", "No preview image", "item-thumb-placeholder"),
          );
        }
      }

      row.append(element("h3", item.title));

      if (kind === "projects") {
        const desc = text(item.description || "");
        if (desc) row.append(element("p", desc, "item-snippet"));
        const liveHref = url(item.live_url);
        const repoHref = url(item.repo_url);
        if (liveHref || repoHref) {
          const links = element("div", null, "item-links");
          if (liveHref) {
            const a = element("a", "Live ↗");
            a.href = liveHref;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            links.append(a);
          }
          if (repoHref) {
            const a = element("a", "Source ↗");
            a.href = repoHref;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            links.append(a);
          }
          row.append(links);
        }
      } else if (kind === "blog") {
        const excerpt =
          (item.excerpt || "").trim() ||
          window.portfolioBlog.summary(item.body || "");
        if (excerpt) row.append(element("p", excerpt, "item-snippet"));
      }

      const actions = element("div", null, "actions");
      const button = (label, action, disabled = false, danger = false) => {
        const node = element("button", label, danger ? "danger" : "");
        node.type = "button";
        node.disabled = disabled;
        node.setAttribute("aria-label", `${label}: ${item.title}`);
        node.addEventListener("click", action);
        actions.append(node);
      };
      button("Edit", () => openEditor(kind, item));
      button(
        kind === "blog"
          ? visible
            ? "Unpublish"
            : "Publish"
          : visible
            ? "Hide"
            : "Show",
        () =>
          operation(async () => {
            if (kind === "blog" && !visible && !item.body.trim())
              throw new Error("Write the post before publishing it.");
            const changes = { is_visible: !visible };
            if (kind === "blog" && !visible && !item.published_at)
              changes.published_at = new Date().toISOString();
            await mutate(
              client
                .from(definitions[kind].table)
                .update(changes)
                .eq("id", item.id),
            );
            await loadList(kind);
            status("Visibility saved.");
          }),
      );
      button("Move up", () => move(kind, index, -1), index === 0);
      button(
        "Move down",
        () => move(kind, index, 1),
        index === records[kind].length - 1,
      );
      button(
        "Delete",
        () => {
          if (!confirm(`Delete “${item.title}”? This cannot be undone.`))
            return;
          operation(async () => {
            await mutate(
              client.from(definitions[kind].table).delete().eq("id", item.id),
            );
            await loadList(kind);
            status("Deleted.");
          });
        },
        false,
        true,
      );
      row.append(actions);
      list.append(row);
    });
    if (!records[kind].length)
      list.append(element("p", `No ${kind === "blog" ? "posts" : kind} yet.`));
    else if (!renderedCount)
      list.append(element("p", "No items match the current filter."));
  }
  ["projects", "certifications", "blog"].forEach((kind) => {
    const searchEl = $(`${kind}-search`);
    if (searchEl) {
      searchEl.addEventListener("input", (event) => {
        listFilters[kind].query = event.currentTarget.value;
        render(kind);
      });
    }
  });
  document.querySelectorAll("[data-list-vis]").forEach((button) =>
    button.addEventListener("click", () => {
      const [kind, vis] = button.dataset.listVis.split(":");
      if (!listFilters[kind]) return;
      listFilters[kind].vis = vis;
      document
        .querySelectorAll(`[data-list-vis^="${kind}:"]`)
        .forEach((tab) =>
          tab.setAttribute("aria-pressed", String(tab === button)),
        );
      render(kind);
    }),
  );
  async function loadList(kind) {
    const { data, error } = await client
      .from(definitions[kind].table)
      .select("*")
      .order("sort_order")
      .order("id");
    if (error) {
      loaded.delete(kind);
      $(`${kind}-list`).replaceChildren(
        element("p", `Unable to load ${kind}: ${error.message}`, "error"),
      );
      const missingBlog =
        kind === "blog" && ["PGRST205", "42P01"].includes(error.code);
      if (kind === "blog") $("blog-setup").hidden = !missingBlog;
      document.querySelector(`[data-add="${kind}"]`).disabled = true;
      throw error;
    }
    records[kind] = data;
    loaded.add(kind);
    document.querySelector(`[data-add="${kind}"]`).disabled = false;
    if (kind === "blog") $("blog-setup").hidden = true;
    render(kind);
  }
  function move(kind, index, direction) {
    operation(async () => {
      const next = [...records[kind]];
      [next[index], next[index + direction]] = [
        next[index + direction],
        next[index],
      ];
      // One SQL statement: an ordering change is saved atomically.
      await mutate(
        client
          .from(definitions[kind].table)
          .upsert(
            next.map((item, position) =>
              payloadFor(kind, { ...item, sort_order: position }),
            ),
          ),
      );
      await loadList(kind);
      status("Order saved.");
    });
  }
  function openEditor(kind, item = {}) {
    if (!loaded.has(kind) || busy) return;
    editing = kind;
    dirty = false;
    const form = $("editor-form");
    form.reset();
    $("editor-title").textContent =
      `${item.id ? "Edit" : "Add"} ${definitions[kind].singular}`;
    form.elements.id.value = item.id || "";
    for (const field of definitions[kind].fields) {
      const input = form.elements[field];
      if (!input) continue;
      if (input.type === "checkbox")
        input.checked = item.id ? item.is_visible !== false : kind !== "blog";
      else
        input.value =
          field === "description" ? text(item[field]) : item[field] || "";
    }
    form.querySelectorAll("[data-field]").forEach((label) => {
      label.hidden =
        label.dataset.field === "image_file"
          ? kind === "blog"
          : !definitions[kind].fields.includes(label.dataset.field);
      [...label.querySelectorAll("input,textarea")].forEach(
        (input) => (input.disabled = label.hidden),
      );
    });
    form.elements.body.required = kind === "blog";
    $("visibility-label").textContent =
      kind === "blog" ? "Published on portfolio" : "Visible on portfolio";
    $("editor").classList.toggle("blog-studio", kind === "blog");
    $("post-preview").hidden = kind !== "blog";
    $("blog-tools").hidden = kind !== "blog";
    $("blog-live-pane").hidden = kind !== "blog";
    $("blog-stats").hidden = kind !== "blog";
    $("blog-insert-panel").hidden = true;
    selection = [0, 0];
    $("post-preview").open = false;
    status("", false, $("editor-status"));
    updatePreview();
    $("editor").showModal();
  }
  function updatePreview() {
    const form = $("editor-form");
    const title = form.elements.title.value;
    const excerpt = form.elements.excerpt?.value || "";
    const body = form.elements.body.value;
    $("preview-content").replaceChildren(
      element("h3", title),
      window.portfolioBlog.render(body),
    );
    if (editing === "blog") {
      const stats = window.portfolioBlog.stats(body);
      const statText = stats.words
        ? `${stats.words} word${stats.words === 1 ? "" : "s"} · ${stats.minutes} min read`
        : "0 words · 0 min read";
      $("blog-stats").textContent = statText;
      $("blog-live-meta").textContent =
        (form.elements.is_visible.checked ? "Published" : "Draft") +
        " · " +
        statText;
      $("blog-live-title").textContent = title.trim() || "Untitled post";
      $("blog-live-excerpt").textContent = excerpt.trim();
      $("blog-live-excerpt").hidden = !excerpt.trim();
      $("blog-live-body").replaceChildren(window.portfolioBlog.render(body));
    }
  }
  let selection = [0, 0],
    insertType = "link";
  const postBody = $("editor-form").elements.body;
  ["select", "keyup", "click", "input"].forEach((event) =>
    postBody.addEventListener(event, () => {
      selection = [postBody.selectionStart, postBody.selectionEnd];
    }),
  );
  function insertText(value) {
    postBody.setRangeText(value, selection[0], selection[1], "end");
    selection = [postBody.selectionStart, postBody.selectionEnd];
    dirty = true;
    updatePreview();
    $("blog-insert-panel").hidden = true;
    postBody.focus();
  }
  $("blog-heading").addEventListener("click", () =>
    insertText(
      "\n\n## " + (postBody.value.slice(...selection) || "Heading") + "\n\n",
    ),
  );
  $("blog-bold").addEventListener("click", () =>
    insertText(
      "**" + (postBody.value.slice(...selection) || "Bold text") + "**",
    ),
  );
  document.querySelectorAll("[data-blog-fmt]").forEach((button) =>
    button.addEventListener("click", () => {
      const sel = postBody.value.slice(...selection);
      const fmt = button.dataset.blogFmt;
      const snippets = {
        h1: `\n\n# ${sel || "Main Heading"}\n\n`,
        h3: `\n\n### ${sel || "Subheading"}\n\n`,
        italic: `*${sel || "italic text"}*`,
        strike: `~~${sel || "struck text"}~~`,
        highlight: `==${sel || "highlighted text"}==`,
        code: `\`${sel || "inline_code"}\``,
        quote: `\n\n> ${sel || "Key takeaway or memorable quote."}\n\n`,
        ul: `\n\n- ${sel || "First point"}\n- Second point\n\n`,
        ol: `\n\n1. ${sel || "First step"}\n2. Second step\n\n`,
        task: `\n\n- [x] ${sel || "Completed milestone"}\n- [ ] Next milestone\n\n`,
        codeblock: `\n\n\`\`\`python\n${sel || 'def main():\n    print("Hello, world!")'}\n\`\`\`\n\n`,
        table:
          "\n\n| Metric | Before | After |\n| :--- | :---: | ---: |\n| Latency | 180 ms | 42 ms |\n| Accuracy | 84% | 94% |\n\n",
        hr: "\n\n---\n\n",
      };
      insertText(snippets[fmt] ?? sel);
    }),
  );
  $("blog-callout-select").addEventListener("change", (event) => {
    const kind = event.currentTarget.value;
    event.currentTarget.value = "";
    if (!kind) return;
    const sel = postBody.value.slice(...selection);
    insertText(
      `\n\n> [!${kind}]\n> ${sel || "Write key context or advice for readers here."}\n\n`,
    );
  });
  const BLOG_TEMPLATES = {
    deepdive: {
      title: "How We Built ...",
      excerpt: "Architecture, trade-offs, and benchmarks behind ...",
      body: `Start with the concrete problem and why existing approaches fell short.

> [!IMPORTANT]
> Summarize the core insight in two crisp sentences for skimmers.

## Architecture Overview

Explain the pipeline end-to-end before diving into components.

\`\`\`python
def pipeline(frame):
    # Replace with real implementation snippet
    return model.predict(frame)
\`\`\`

## Benchmarks & Trade-offs

| Configuration | Latency | Throughput | Notes |
| :--- | :---: | :---: | :--- |
| Baseline | 120 ms | 8 req/s | Single worker |
| Optimized | 32 ms | 31 req/s | Batched + cached |

## Key Takeaways

1. Measure bottlenecks before tuning hyperparameters.
2. Keep deployment surfaces simple and observable.
`,
    },
    casestudy: {
      title: "Case Study: ...",
      excerpt: "From prototype to production: lessons from building ...",
      body: `## The Problem

Describe the real-world constraint and who it affected.

## What We Built

- **Core Pipeline:** Describe ingestion and inference.
- **Interface:** Describe the user-facing dashboard or API.

> [!TIP]
> Add a screenshot or architecture diagram using the Image button above.

## Results & Next Steps

- [x] Shipped initial production release
- [ ] Upcoming iteration or open question
`,
    },
    changelog: {
      title: "Project Update — ...",
      excerpt: "New features, fixes, and what is coming next.",
      body: `Here is a quick summary of what shipped recently.

## Highlights

- ==New== Added ...
- Improved performance on ...

---

Feedback and questions are always welcome via the Contact section.
`,
    },
  };
  $("blog-template-select").addEventListener("change", (event) => {
    const key = event.currentTarget.value;
    event.currentTarget.value = "";
    const tpl = BLOG_TEMPLATES[key];
    if (!tpl) return;
    if (
      postBody.value.trim() &&
      !confirm("Replace current post body with this template?")
    ) {
      return;
    }
    const form = $("editor-form");
    if (!form.elements.title.value.trim()) {
      form.elements.title.value = tpl.title;
    }
    if (!form.elements.excerpt.value.trim()) {
      form.elements.excerpt.value = tpl.excerpt;
    }
    postBody.value = tpl.body;
    selection = [0, 0];
    dirty = true;
    updatePreview();
    postBody.focus();
  });
  postBody.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
      event.preventDefault();
      $("blog-bold").click();
    } else if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "i"
    ) {
      event.preventDefault();
      insertText(`*${postBody.value.slice(...selection) || "italic text"}*`);
    } else if (event.key === "Tab") {
      event.preventDefault();
      insertText("  ");
    }
  });
  document.querySelectorAll("[data-insert]").forEach((button) =>
    button.addEventListener("click", () => {
      insertType = button.dataset.insert;
      $("blog-insert-panel").hidden = false;
      $("blog-insert-label").textContent =
        insertType === "image" ? "Image description / caption" : "Link text";
      $("blog-insert-url-label").textContent =
        insertType === "image" ? "Image URL" : "Link URL";
      $("blog-insert-confirm").textContent =
        insertType === "image" ? "Insert image" : "Insert link";
      $("blog-upload-controls").hidden = insertType !== "image";
      $("blog-insert-text").value = postBody.value.slice(...selection);
      $("blog-insert-url").value = "";
      $("blog-image-file").value = "";
      $("blog-insert-text").focus();
    }),
  );
  function insertMedia(value, kind) {
    const href = url(value);
    if (!href) throw new Error("Enter a complete https:// or http:// URL.");
    const label =
      $("blog-insert-text")
        .value.trim()
        .replace(/[\[\]\r\n]/g, " ") ||
      (kind === "image" ? "Article image" : href);
    const target = href.replace(/\(/g, "%28").replace(/\)/g, "%29");
    insertText(
      kind === "image"
        ? `\n\n![${label}](${target})\n\n`
        : `[${label}](${target})`,
    );
    $("blog-insert-url").value = "";
    status(
      "Inserted. Save the post to keep your changes.",
      false,
      $("editor-status"),
    );
  }
  $("blog-insert-confirm").addEventListener("click", () => {
    try {
      insertMedia($("blog-insert-url").value.trim(), insertType);
    } catch (error) {
      status(error.message, true, $("editor-status"));
    }
  });
  $("blog-insert-cancel").addEventListener("click", () => {
    $("blog-insert-panel").hidden = true;
    $("blog-insert-url").value = "";
    postBody.focus();
  });
  $("blog-image-upload").addEventListener("click", () => {
    const file = $("blog-image-file").files[0];
    if (!file)
      return status("Choose an image to upload.", true, $("editor-status"));
    operation(async () => {
      const href = await upload(file);
      insertMedia(href, "image");
      $("blog-image-file").value = "";
    }, $("editor-status"));
  });
  $("editor-form").addEventListener("input", () => {
    dirty = true;
    updatePreview();
  });
  const cancel = () => {
    if (busy) return;
    if (!dirty || confirm("Discard your unsaved changes?")) {
      dirty = false;
      $("editor").close();
    }
  };
  $("cancel-edit").addEventListener("click", cancel);
  $("editor").addEventListener("cancel", (event) => {
    event.preventDefault();
    cancel();
  });
  window.addEventListener("beforeunload", (event) => {
    if (dirty || generalDirty || skillsDirty || resumeDirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  async function upload(file) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
      throw new Error("Choose a PNG, JPEG, or WebP image.");
    if (file.size > 10 * 1024 * 1024)
      throw new Error("Choose an image smaller than 10 MB.");
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.85),
    );
    if (!blob) throw new Error("Unable to process this image.");
    const path = `${crypto.randomUUID()}.webp`;
    const { error } = await client.storage
      .from("portfolio_assets")
      .upload(path, blob, { contentType: "image/webp" });
    if (error) throw error;
    return client.storage.from("portfolio_assets").getPublicUrl(path).data
      .publicUrl;
  }
  function validUrl(value) {
    if (value && !url(value))
      throw new Error(
        "Image and project links must start with https:// or http://.",
      );
    return value;
  }
  $("editor-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const kind = editing;
    // Capture values before controls are disabled.
    const data = new FormData(form);
    operation(async () => {
      const id = data.get("id");
      const existing = records[kind].find((item) => item.id === id);
      const payload = {};
      for (const field of definitions[kind].fields) {
        if (field === "published_at") continue;
        payload[field] =
          field === "is_visible"
            ? data.has(field)
            : String(data.get(field) || "").trim();
        if (field.endsWith("_url")) validUrl(payload[field]);
      }
      if (!payload.title) throw new Error("Enter a title.");
      if (kind === "blog") {
        if (!payload.body) throw new Error("Write your post before saving.");
        payload.published_at =
          existing?.published_at ||
          (payload.is_visible ? new Date().toISOString() : null);
      } else {
        const file = data.get("image_file");
        if (file?.size) payload.image_url = await upload(file);
        if (kind === "certifications" && !payload.image_url)
          throw new Error("Add a certification image or image URL.");
      }
      if (id)
        await mutate(
          client.from(definitions[kind].table).update(payload).eq("id", id),
        );
      else {
        payload.sort_order =
          Math.max(
            -1,
            ...records[kind].map((item) => Number(item.sort_order) || 0),
          ) + 1;
        await mutate(client.from(definitions[kind].table).insert(payload));
      }
      dirty = false;
      $("editor").close();
      await loadList(kind);
      status("Saved.");
    }, $("editor-status"));
  });
  document
    .querySelectorAll("[data-add]")
    .forEach((button) =>
      button.addEventListener("click", () => openEditor(button.dataset.add)),
    );
  document.querySelectorAll("[data-section]").forEach((button) =>
    button.addEventListener("click", () => {
      if (busy) return;
      document.querySelectorAll("[data-section]").forEach((nav) => {
        if (nav === button) nav.setAttribute("aria-current", "page");
        else nav.removeAttribute("aria-current");
        $(`${nav.dataset.section}-panel`).hidden = nav !== button;
      });
      status("");
    }),
  );
  $("reload-blog").addEventListener("click", async () => {
    try {
      await loadList("blog");
      status("Blog is ready.");
    } catch (error) {
      status(error.message, true);
    }
  });
  function normalizeTexFilename(value, fallback = "resume.tex") {
    const cleaned = String(value || "")
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/^\.+/, "");
    if (!cleaned) return fallback;
    return /\.tex$/i.test(cleaned) ? cleaned : `${cleaned}.tex`;
  }
  function slugifyTexName(title, fallback = "resume") {
    const slug = String(title || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return (slug || fallback) + ".tex";
  }
  function syncResumeControls() {
    document
      .querySelectorAll("[data-new-resume]")
      .forEach((button) => (button.disabled = !resumesLoaded));
    if ($("import-tex-file")) $("import-tex-file").disabled = !resumesLoaded;
  }
  function updateActiveResumePath() {
    const form = $("resume-form");
    if (!form) return;
    const folderLabel =
      form.elements.folder.value === "role"
        ? "role-specific"
        : "company-specific";
    const fileName = normalizeTexFilename(form.elements.file_name.value);
    $("resume-active-path").textContent = `${folderLabel}/${fileName}`;
  }
  let texCompilePending = false,
    texCompileStartedAt = 0;
  function syncTexLineNumbers() {
    const input = $("resume-tex-input");
    const gutter = $("resume-line-numbers");
    if (!input || !gutter) return;
    const count = Math.max(1, input.value.split("\n").length);
    const lines = [];
    for (let n = 1; n <= count; n++) lines.push(n);
    gutter.textContent = lines.join("\n");
    gutter.scrollTop = input.scrollTop;
  }
  function updateResumeEngineMode() {
    const engine = $("resume-engine").value;
    const isLocal = engine === "local";
    $("resume-pdf-frame").hidden = isLocal;
    $("resume-preview-scroll").hidden = !isLocal;
    $("print-resume").hidden = !isLocal;
  }
  function runResumeTex() {
    const source = $("resume-tex-input").value;
    const log = $("resume-compile-log");
    const engine = $("resume-engine").value;
    updateResumeEngineMode();

    if (engine !== "local") {
      if (!source.trim()) {
        log.textContent = "Write or paste .tex code first.";
        log.classList.add("warn");
        return;
      }
      texCompilePending = true;
      texCompileStartedAt = performance.now();
      log.textContent = `Compiling with ${engine} (TeX Live)…`;
      log.classList.remove("warn");
      $("texlive-engine-field").value = engine;
      $("texlive-source-field").value = source.replace(/\r?\n/g, "\r\n");
      $("texlive-compile-form").submit();
      return;
    }

    const sheet = $("resume-preview-sheet");
    const result = window.portfolioLatex.compile(source);
    sheet.replaceChildren();
    if (result.empty) {
      const p = element(
        "p",
        "Write or paste .tex code, then click Recompile to display it.",
        "tex-placeholder",
      );
      sheet.append(p);
      log.textContent = result.warnings[0] || "Empty source";
      log.classList.add("warn");
      return;
    }
    sheet.append(result.fragment);
    if (result.warnings.length) {
      log.textContent = `Offline preview in ${result.elapsedMs} ms · ${result.warnings[0]}`;
      log.classList.add("warn");
    } else {
      log.textContent = `Offline preview in ${result.elapsedMs} ms · ${result.macroCount} macro(s)`;
      log.classList.remove("warn");
    }
  }
  $("resume-pdf-frame").addEventListener("load", () => {
    if (!texCompilePending) return;
    texCompilePending = false;
    const elapsed = Math.max(
      1,
      Math.round(performance.now() - texCompileStartedAt),
    );
    const engine = $("resume-engine").value;
    const log = $("resume-compile-log");
    log.textContent = `Compiled with ${engine} (TeX Live) in ${(elapsed / 1000).toFixed(1)}s`;
    log.classList.remove("warn");
  });
  function openResumeEditor(item, options = {}) {
    const form = $("resume-form");
    activeResumeId = item.id || null;
    form.elements.id.value = item.id || "";
    form.elements.title.value = item.title || "";
    form.elements.folder.value = item.folder === "role" ? "role" : "company";
    form.elements.file_name.value = normalizeTexFilename(
      item.file_name || slugifyTexName(item.title),
    );
    form.elements.tex_source.value = item.tex_source || "";
    resumeDirty = Boolean(options.dirty);
    $("resume-empty").hidden = true;
    $("resume-editor-wrap").hidden = false;
    status("", false, $("resume-status"));
    updateActiveResumePath();
    syncTexLineNumbers();
    renderResumes();
    if (options.run !== false) {
      runResumeTex();
    } else {
      updateResumeEngineMode();
      $("resume-preview-sheet").replaceChildren(
        element(
          "p",
          "Click Recompile to compile and display this resume.",
          "tex-placeholder",
        ),
      );
      $("resume-compile-log").textContent = "Ready · Click Recompile";
      $("resume-compile-log").classList.remove("warn");
    }
  }
  function clearResumeEditor() {
    activeResumeId = null;
    resumeDirty = false;
    $("resume-form").reset();
    $("resume-editor-wrap").hidden = true;
    $("resume-empty").hidden = false;
    status("", false, $("resume-status"));
    renderResumes();
  }
  function renderResumes() {
    const folders = {
      company: $("resume-folder-company"),
      role: $("resume-folder-role"),
    };
    const grouped = {
      company: resumes.filter((item) => item.folder !== "role"),
      role: resumes.filter((item) => item.folder === "role"),
    };
    for (const key of ["company", "role"]) {
      const container = folders[key];
      const items = grouped[key];
      $(`resume-count-${key}`).textContent = String(items.length);
      container.replaceChildren();
      if (!items.length) {
        container.append(element("p", "No resumes yet.", "resume-folder-empty"));
        continue;
      }
      for (const item of items) {
        const btn = element("button", null, "resume-item-btn");
        btn.type = "button";
        btn.dataset.resumeId = item.id;
        if (item.id === activeResumeId) btn.setAttribute("aria-current", "true");
        btn.append(
          element("span", item.title, "resume-item-title"),
          element(
            "span",
            normalizeTexFilename(item.file_name),
            "resume-item-file",
          ),
        );
        btn.addEventListener("click", () => {
          if (busy || item.id === activeResumeId) return;
          if (
            resumeDirty &&
            !confirm("Discard unsaved changes to the current resume?")
          )
            return;
          openResumeEditor(item);
        });
        container.append(btn);
      }
    }
  }
  async function loadResumes() {
    const { data, error } = await client
      .from("portfolio_resumes")
      .select("*")
      .order("folder")
      .order("sort_order")
      .order("id");
    if (error) {
      resumesLoaded = false;
      syncResumeControls();
      const missingTable = ["PGRST205", "42P01"].includes(error.code);
      $("resume-setup").hidden = !missingTable;
      if (!missingTable) {
        status(`Unable to load resumes: ${error.message}`, true, $("resume-status"));
      }
      throw error;
    }
    resumes = data || [];
    resumesLoaded = true;
    $("resume-setup").hidden = true;
    syncResumeControls();
    const current = resumes.find((item) => item.id === activeResumeId);
    if (current) {
      openResumeEditor(current);
    } else if (resumes.length) {
      openResumeEditor(resumes[0]);
    } else if (!resumeDirty) {
      clearResumeEditor();
    } else {
      renderResumes();
    }
  }
  function startNewResume(folder, initial = {}) {
    if (!resumesLoaded || busy) return;
    if (
      resumeDirty &&
      !confirm("Discard unsaved changes to the current resume?")
    )
      return;
    const defaultTitle =
      initial.title ||
      (folder === "role" ? "New Role Resume" : "New Company Resume");
    const defaultFile = initial.file_name
      ? normalizeTexFilename(initial.file_name)
      : slugifyTexName(defaultTitle);
    const texSource =
      initial.tex_source !== undefined
        ? initial.tex_source
        : window.portfolioLatex.starterTemplate(folder, defaultTitle);
    openResumeEditor(
      {
        id: "",
        title: defaultTitle,
        folder,
        file_name: defaultFile,
        tex_source: texSource,
      },
      { dirty: true, run: true },
    );
    $("resume-form").elements.title.focus();
    $("resume-form").elements.title.select();
  }
  document.querySelectorAll("[data-new-resume]").forEach((button) =>
    button.addEventListener("click", () =>
      startNewResume(button.dataset.newResume),
    ),
  );
  $("import-tex-file").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !resumesLoaded || busy) return;
    if (file.size > 1024 * 1024) {
      return status("Choose a .tex file smaller than 1 MB.", true, $("resume-status"));
    }
    const content = await file.text();
    const baseName = file.name.replace(/\.tex$/i, "") || "Imported Resume";
    const currentFolder = $("resume-form").elements.folder?.value || "company";
    startNewResume(currentFolder, {
      title: baseName.replace(/[-_]+/g, " "),
      file_name: normalizeTexFilename(file.name),
      tex_source: content,
    });
  });
  $("reload-resume").addEventListener("click", async () => {
    try {
      await loadResumes();
      status("Resumes are ready.");
    } catch (error) {
      status(error.message, true);
    }
  });
  $("resume-form").addEventListener("input", () => {
    resumeDirty = true;
    updateActiveResumePath();
  });
  $("resume-tex-input").addEventListener("input", syncTexLineNumbers);
  $("resume-tex-input").addEventListener("scroll", () => {
    $("resume-line-numbers").scrollTop = $("resume-tex-input").scrollTop;
  });
  $("resume-tex-input").addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      runResumeTex();
    } else if (event.key === "Tab") {
      event.preventDefault();
      const input = event.currentTarget;
      const start = input.selectionStart;
      const end = input.selectionEnd;
      input.setRangeText("  ", start, end, "end");
      resumeDirty = true;
      syncTexLineNumbers();
    }
  });
  $("toggle-folders").addEventListener("click", () => {
    const workspace = $("resume-workspace");
    const collapsed = workspace.classList.toggle("folders-collapsed");
    $("toggle-folders").setAttribute("aria-expanded", String(!collapsed));
  });
  $("resume-engine").addEventListener("change", () => {
    updateResumeEngineMode();
    if (!$("resume-editor-wrap").hidden) runResumeTex();
  });
  document.querySelectorAll("[data-tex-fmt]").forEach((button) =>
    button.addEventListener("click", () => {
      const input = $("resume-tex-input");
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const selected = input.value.slice(start, end);
      const kind = button.dataset.texFmt;
      const snippets = {
        bold: `\\textbf{${selected || "text"}}`,
        italic: `\\textit{${selected || "text"}}`,
        section: `\n\\section*{${selected || "SECTION"}}\n`,
        link: `\\href{https://}{${selected || "link text"}}`,
        item: `\n  \\item ${selected || "Achievement or metric"}`,
      };
      input.setRangeText(snippets[kind] || selected, start, end, "end");
      resumeDirty = true;
      syncTexLineNumbers();
      input.focus();
    }),
  );
  (() => {
    const resizer = $("resume-resizer");
    const split = $("resume-split");
    const frame = $("resume-pdf-frame");
    if (!resizer || !split) return;
    let dragging = false;
    resizer.addEventListener("pointerdown", (event) => {
      dragging = true;
      resizer.classList.add("dragging");
      if (frame) frame.style.pointerEvents = "none";
      resizer.setPointerCapture(event.pointerId);
    });
    resizer.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const rect = split.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = Math.min(
        72,
        Math.max(28, ((event.clientX - rect.left) / rect.width) * 100),
      );
      split.style.setProperty("--split-left", `${pct.toFixed(1)}%`);
    });
    const stopDrag = () => {
      if (!dragging) return;
      dragging = false;
      resizer.classList.remove("dragging");
      if (frame) frame.style.pointerEvents = "";
    };
    resizer.addEventListener("pointerup", stopDrag);
    resizer.addEventListener("pointercancel", stopDrag);
  })();
  $("run-tex").addEventListener("click", () => {
    runResumeTex();
  });
  $("download-tex").addEventListener("click", () => {
    const form = $("resume-form");
    const fileName = normalizeTexFilename(form.elements.file_name.value);
    const blob = new Blob([form.elements.tex_source.value], {
      type: "text/x-tex;charset=utf-8",
    });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  });
  $("print-resume").addEventListener("click", () => {
    runResumeTex();
    document.body.classList.add("printing-resume");
    const cleanup = () => document.body.classList.remove("printing-resume");
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
    setTimeout(cleanup, 1000);
  });
  $("delete-resume").addEventListener("click", () => {
    const form = $("resume-form");
    const id = form.elements.id.value;
    const title = form.elements.title.value.trim() || "this resume";
    if (!id) {
      if (!resumeDirty || confirm(`Discard unsaved “${title}”?`)) {
        clearResumeEditor();
      }
      return;
    }
    if (!confirm(`Delete “${title}”? This cannot be undone.`)) return;
    operation(async () => {
      await mutate(
        client.from("portfolio_resumes").delete().eq("id", id),
      );
      activeResumeId = null;
      resumeDirty = false;
      await loadResumes();
      status("Resume deleted.", false, $("resume-status"));
    }, $("resume-status"));
  });
  $("resume-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    operation(async () => {
      const id = String(data.get("id") || "").trim();
      const title = String(data.get("title") || "").trim();
      const folder = data.get("folder") === "role" ? "role" : "company";
      const file_name = normalizeTexFilename(
        data.get("file_name"),
        slugifyTexName(title),
      );
      const tex_source = String(data.get("tex_source") || "");
      if (!title) throw new Error("Enter a resume name.");
      const payload = {
        title,
        folder,
        file_name,
        tex_source,
        updated_at: new Date().toISOString(),
      };
      let savedId = id;
      if (id) {
        await mutate(
          client.from("portfolio_resumes").update(payload).eq("id", id),
        );
      } else {
        payload.sort_order =
          Math.max(
            -1,
            ...resumes
              .filter((item) => item.folder === folder)
              .map((item) => Number(item.sort_order) || 0),
          ) + 1;
        const created = await mutate(
          client.from("portfolio_resumes").insert(payload),
        );
        savedId = created[0].id;
      }
      activeResumeId = savedId;
      resumeDirty = false;
      await loadResumes();
      status("Resume saved.", false, $("resume-status"));
    }, $("resume-status"));
  });
  let generalPreviewObjectUrl = "";
  function updateGeneralPreview() {
    const form = $("general-form");
    if (!form) return;
    const name = form.elements.hero_name.value.trim() || "Your Name";
    const role = form.elements.hero_tagline.value.trim() || "Role / Tagline";
    const about =
      form.elements.about_text.value.trim() ||
      "Write a short introduction about your work.";
    const email = form.elements.contact_email.value.trim();
    const file = form.elements.image_file?.files?.[0];
    const urlVal = url(form.elements.profile_image_url.value.trim());

    $("general-live-name").textContent = name;
    $("general-live-role").textContent = role;
    $("general-live-about").textContent = about;
    $("general-live-email").textContent = email ? `mailto:${email}` : "";
    $("general-live-chars").textContent = `${about.length} chars`;

    const initials = name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("");
    $("general-live-initials").textContent = initials || "NJ";

    if (generalPreviewObjectUrl) {
      URL.revokeObjectURL(generalPreviewObjectUrl);
      generalPreviewObjectUrl = "";
    }
    const avatar = $("general-live-avatar");
    if (file) {
      generalPreviewObjectUrl = URL.createObjectURL(file);
      avatar.src = generalPreviewObjectUrl;
      avatar.hidden = false;
      $("general-live-initials").hidden = true;
    } else if (urlVal) {
      avatar.src = urlVal;
      avatar.hidden = false;
      $("general-live-initials").hidden = true;
    } else {
      avatar.removeAttribute("src");
      avatar.hidden = true;
      $("general-live-initials").hidden = false;
    }
  }
  $("general-form").addEventListener("input", () => {
    generalDirty = true;
    updateGeneralPreview();
  });
  $("general-form").elements.image_file.addEventListener(
    "change",
    updateGeneralPreview,
  );
  function syncSkillControls(ready) {
    [
      "add-skill",
      "save-skills",
      "add-skill-quick",
      "sort-skills",
      "show-all-skills",
    ].forEach((id) => {
      if ($(id)) $(id).disabled = !ready;
    });
  }
  const skillFilter = { query: "", vis: "all", category: "all" };
  let dragSkillIndex = null;
  function renderSkillsPreview() {
    const strip = $("skills-preview-strip");
    const summary = $("skills-summary");
    if (!strip || !summary) return;
    const visible = skillItems.filter((s) => s.is_visible && s.name.trim());
    const hiddenCount = skillItems.length - visible.length;
    summary.textContent =
      `${visible.length} visible` +
      (hiddenCount ? ` · ${hiddenCount} hidden` : "") +
      (skillsDirty ? " · Unsaved" : "");
    strip.replaceChildren();
    if (!visible.length) {
      strip.append(element("small", "No visible skills."));
      return;
    }
    visible.forEach((skill) => {
      strip.append(element("span", skill.name.trim(), "skill-preview-chip"));
    });
  }
  function renderSkills() {
    const list = $("skills-editor-list");
    list.replaceChildren();
    renderSkillsPreview();
    const query = skillFilter.query.trim().toLocaleLowerCase();
    const isFiltered =
      Boolean(query) ||
      skillFilter.vis !== "all" ||
      skillFilter.category !== "all";
    const categories = window.portfolioSkills.categories || [];
    let visibleMatches = 0;

    skillItems.forEach((skill, index) => {
      const cat = String(skill.category || "").trim();
      if (query && !skill.name.toLocaleLowerCase().includes(query)) return;
      if (skillFilter.vis === "visible" && !skill.is_visible) return;
      if (skillFilter.vis === "hidden" && skill.is_visible) return;
      if (skillFilter.category !== "all" && cat !== skillFilter.category) return;
      visibleMatches++;

      const row = element(
        "div",
        null,
        `skill-row${skill.is_visible ? "" : " is-hidden"}`,
      );
      row.draggable = !isFiltered;
      if (!isFiltered) {
        row.addEventListener("dragstart", (event) => {
          dragSkillIndex = index;
          row.classList.add("is-dragging");
          event.dataTransfer.effectAllowed = "move";
        });
        row.addEventListener("dragend", () => {
          dragSkillIndex = null;
          row.classList.remove("is-dragging");
        });
        row.addEventListener("dragover", (event) => {
          if (dragSkillIndex === null || dragSkillIndex === index) return;
          event.preventDefault();
        });
        row.addEventListener("drop", (event) => {
          event.preventDefault();
          if (dragSkillIndex === null || dragSkillIndex === index) return;
          const [moved] = skillItems.splice(dragSkillIndex, 1);
          skillItems.splice(index, 0, moved);
          dragSkillIndex = null;
          skillsDirty = true;
          renderSkills();
        });
      }

      const top = element("div", null, "skill-row-top");
      const meta = element("div", null, "skill-row-meta");
      if (!isFiltered) {
        const handle = element("span", "⋮⋮", "skill-drag-handle");
        handle.title = "Drag to reorder";
        meta.append(handle);
      }
      meta.append(
        element("span", `#${index + 1}`, "skill-rank"),
        element(
          "span",
          skill.is_visible ? "Visible" : "Hidden",
          "skill-vis-badge",
        ),
      );

      const catSelect = element("select", null, "skill-cat-select");
      catSelect.setAttribute(
        "aria-label",
        `Category: ${skill.name || "new skill"}`,
      );
      const optList = ["", ...categories];
      if (cat && !optList.includes(cat)) optList.push(cat);
      optList.forEach((optVal) => {
        const opt = element("option", optVal || "Uncategorized");
        opt.value = optVal;
        catSelect.append(opt);
      });
      catSelect.value = cat;
      catSelect.addEventListener("change", () => {
        if (catSelect.value) skill.category = catSelect.value;
        else delete skill.category;
        skillsDirty = true;
        renderSkillsPreview();
        if (skillFilter.category !== "all") renderSkills();
      });
      top.append(meta, catSelect);
      row.append(top);

      const label = element("label", "Skill name");
      const input = element("input");
      input.value = skill.name;
      input.required = true;
      input.maxLength = 100;
      input.addEventListener("input", () => {
        skill.name = input.value;
        skillsDirty = true;
        renderSkillsPreview();
      });
      label.append(input);
      row.append(label);

      const actions = element("div", null, "actions");
      function action(labelText, ariaTitle, task, disabled = false, danger = false) {
        const button = element("button", labelText, danger ? "danger" : "");
        button.type = "button";
        button.disabled = disabled;
        button.title = ariaTitle;
        button.setAttribute(
          "aria-label",
          `${ariaTitle}: ${skill.name || "new skill"}`,
        );
        button.addEventListener("click", () => {
          if (busy) return;
          task();
          skillsDirty = true;
          renderSkills();
        });
        actions.append(button);
      }
      action(
        skill.is_visible ? "Hide" : "Show",
        skill.is_visible ? "Hide" : "Show",
        () => {
          skill.is_visible = !skill.is_visible;
        },
      );
      action(
        "↑",
        "Move up",
        () => {
          [skillItems[index - 1], skillItems[index]] = [
            skillItems[index],
            skillItems[index - 1],
          ];
        },
        index === 0,
      );
      action(
        "↓",
        "Move down",
        () => {
          [skillItems[index + 1], skillItems[index]] = [
            skillItems[index],
            skillItems[index + 1],
          ];
        },
        index === skillItems.length - 1,
      );
      action(
        "Remove",
        "Remove",
        () => {
          skillItems.splice(index, 1);
        },
        false,
        true,
      );
      row.append(actions);
      list.append(row);
    });

    if (!skillItems.length) {
      list.append(
        element(
          "p",
          "No skills yet. Quick-add skills above, or save to hide the Skills section.",
        ),
      );
    } else if (!visibleMatches) {
      list.append(
        element("p", "No skills match the current filter."),
      );
    }
  }
  function quickAddSkills() {
    if (!skillsReady || busy) return;
    const raw = $("skill-quick-input").value;
    const names = raw
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!names.length) {
      $("skill-quick-input").focus();
      return;
    }
    const cat = $("skill-quick-category").value;
    const existing = new Set(
      skillItems.map((item) => item.name.trim().toLocaleLowerCase()),
    );
    let added = 0;
    let skipped = 0;
    for (const name of names) {
      const key = name.toLocaleLowerCase();
      if (existing.has(key)) {
        skipped++;
        continue;
      }
      existing.add(key);
      const entry = { name, is_visible: true };
      if (cat) entry.category = cat;
      skillItems.push(entry);
      added++;
    }
    $("skill-quick-input").value = "";
    if (added) {
      skillsDirty = true;
      renderSkills();
    }
    status(
      added
        ? `Added ${added} skill${added === 1 ? "" : "s"}${skipped ? ` (${skipped} duplicate skipped)` : ""}. Click Save skills to publish.`
        : "Those skills are already in your list.",
      !added,
      $("skills-status"),
    );
  }
  $("add-skill-quick").addEventListener("click", quickAddSkills);
  $("skill-quick-input").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      quickAddSkills();
    }
  });
  $("skills-search").addEventListener("input", (event) => {
    skillFilter.query = event.currentTarget.value;
    renderSkills();
  });
  document.querySelectorAll("[data-skill-vis]").forEach((button) =>
    button.addEventListener("click", () => {
      skillFilter.vis = button.dataset.skillVis;
      document.querySelectorAll("[data-skill-vis]").forEach((tab) => {
        tab.setAttribute("aria-pressed", String(tab === button));
      });
      renderSkills();
    }),
  );
  $("skills-filter-cat").addEventListener("change", (event) => {
    skillFilter.category = event.currentTarget.value;
    renderSkills();
  });
  $("sort-skills").addEventListener("click", () => {
    if (!skillsReady || busy || skillItems.length < 2) return;
    skillItems.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
    skillsDirty = true;
    renderSkills();
    status("Sorted A–Z. Click Save skills to keep this order.", false, $("skills-status"));
  });
  $("show-all-skills").addEventListener("click", () => {
    if (!skillsReady || busy || !skillItems.length) return;
    skillItems.forEach((skill) => (skill.is_visible = true));
    skillsDirty = true;
    renderSkills();
    status("All skills marked visible. Click Save skills to publish.", false, $("skills-status"));
  });
  $("add-skill").addEventListener("click", () => {
    if (!skillsReady || busy) return;
    skillFilter.query = "";
    skillFilter.vis = "all";
    skillFilter.category = "all";
    $("skills-search").value = "";
    $("skills-filter-cat").value = "all";
    document.querySelectorAll("[data-skill-vis]").forEach((tab) => {
      tab.setAttribute("aria-pressed", String(tab.dataset.skillVis === "all"));
    });
    const entry = { name: "", is_visible: true };
    const cat = $("skill-quick-category").value;
    if (cat) entry.category = cat;
    skillItems.push(entry);
    skillsDirty = true;
    renderSkills();
    $("skills-editor-list")
      .querySelector(".skill-row:last-child input")
      .focus();
  });
  $("skills-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!skillsReady) return;
    const items = skillItems.map((skill) => {
      const entry = {
        name: skill.name.trim(),
        is_visible: skill.is_visible,
      };
      const cat = String(skill.category || "").trim();
      if (cat) entry.category = cat;
      return entry;
    });
    operation(async () => {
      if (items.some((skill) => !skill.name))
        throw new Error("Enter a name for every skill.");
      if (
        new Set(items.map((skill) => skill.name.toLocaleLowerCase())).size !==
        items.length
      )
        throw new Error(
          "Each skill should appear only once. Remove or rename duplicates.",
        );
      const saved = window.portfolioSkills.encode(skillsSource, items);
      await mutate(
        client
          .from("portfolio_config")
          .update({ skills_data: saved })
          .eq("id", "main"),
      );
      skillsSource = saved;
      skillItems = items;
      skillsDirty = false;
      renderSkills();
      status("Skills saved.", false, $("skills-status"));
    }, $("skills-status"));
  });
  $("general-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    operation(async () => {
      const payload = Object.fromEntries(
        [
          "hero_name",
          "hero_tagline",
          "about_text",
          "contact_email",
          "profile_image_url",
        ].map((field) => [field, String(data.get(field) || "").trim()]),
      );
      if (!payload.hero_name) throw new Error("Enter your name.");
      validUrl(payload.profile_image_url);
      if (data.get("image_file")?.size)
        payload.profile_image_url = await upload(data.get("image_file"));
      await mutate(
        client.from("portfolio_config").update(payload).eq("id", "main"),
      );
      $("general-form").elements.profile_image_url.value =
        payload.profile_image_url;
      $("general-form").elements.image_file.value = "";
      generalDirty = false;
      updateGeneralPreview();
      status("Settings saved.");
    });
  });
  async function openSettings() {
    $("login").hidden = true;
    $("settings").hidden = false;
    $("logout").hidden = false;
    status("Loading settings…");
    $("general-form").querySelector("button").disabled = true;
    skillsReady = false;
    syncSkillControls(false);
    resumesLoaded = false;
    syncResumeControls();
    const results = await Promise.allSettled([
      (async () => {
        const { data, error } = await client
          .from("portfolio_config")
          .select("*")
          .eq("id", "main")
          .single();
        if (error) throw error;
        const form = $("general-form");
        for (const input of form.elements)
          if (input.name && input.type !== "file")
            input.value =
              input.name === "about_text"
                ? text(data[input.name])
                : data[input.name] || "";
        form.querySelector("button").disabled = false;
        updateGeneralPreview();
        try {
          skillItems = window.portfolioSkills.read(data.skills_data);
          skillsSource = data.skills_data;
          skillsReady = true;
          skillsDirty = false;
          renderSkills();
          syncSkillControls(true);
          status("", false, $("skills-status"));
        } catch (error) {
          status(
            "Unable to load skills: " + error.message,
            true,
            $("skills-status"),
          );
        }
      })(),
      ...Object.keys(definitions).map(loadList),
      loadResumes(),
    ]);
    const failures = results.filter((result) => result.status === "rejected");
    status(
      failures.length
        ? "Some settings could not load. Check the relevant section or reload this page."
        : "",
      failures.length > 0,
    );
  }
  $("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector("button");
    submit.disabled = true;
    status("Signing in…");
    try {
      if (!client)
        throw new Error("Unable to connect. Check your connection and reload.");
      const { data, error } = await client.auth.signInWithPassword({
        email: form.elements.email.value.trim(),
        password: form.elements.password.value,
      });
      if (error) throw error;
      if (!isAdmin(data.user)) {
        await client.auth.signOut();
        throw new Error("Use the administrator account.");
      }
      form.elements.password.value = "";
      await openSettings();
    } catch (error) {
      status(error.message, true);
    } finally {
      submit.disabled = false;
    }
  });
  $("logout").addEventListener("click", async () => {
    if (
      (dirty || generalDirty || skillsDirty || resumeDirty) &&
      !confirm("Discard unsaved changes and sign out?")
    )
      return;
    const { error } = await client.auth.signOut();
    if (error) return status(error.message, true);
    dirty = false;
    generalDirty = false;
    skillsDirty = false;
    resumeDirty = false;
    showLogin("Signed out.");
  });
  async function init() {
    if (!client)
      return showLogin("Unable to connect. Check your connection and reload.");
    client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") showLogin("Signed out.");
    });
    try {
      const { data, error } = await client.auth.getUser();
      if (error || !isAdmin(data.user)) return showLogin();
      await openSettings();
    } catch {
      showLogin("Unable to verify your session. Please sign in.");
    }
  }
  init();
})();
