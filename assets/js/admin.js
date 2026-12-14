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
    busy = false;
  let skillItems = [],
    skillsSource = null,
    skillsReady = false;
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
    const controls = [...document.querySelectorAll("button, input, textarea")];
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
  function render(kind) {
    const list = $(`${kind}-list`);
    list.replaceChildren();
    let visibleRank = 0;
    records[kind].forEach((item, index) => {
      const row = element("article", null, "item");
      row.dataset.id = item.id;
      row.append(element("h3", item.title));
      const visible = item.is_visible !== false;
      if (visible) visibleRank++;
      const placement =
        kind === "projects" && visible
          ? visibleRank <= 3
            ? " · Main page"
            : " · Show all projects"
          : "";
      row.append(
        element(
          "p",
          `${index + 1}. ${kind === "blog" ? (visible ? "Published" : "Draft") : visible ? "Visible" : "Hidden"}${placement}`,
        ),
      );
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
  }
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
    $("post-preview").hidden = kind !== "blog";
    $("blog-tools").hidden = kind !== "blog";
    $("blog-insert-panel").hidden = true;
    selection = [0, 0];
    $("post-preview").open = false;
    status("", false, $("editor-status"));
    updatePreview();
    $("editor").showModal();
  }
  function updatePreview() {
    const form = $("editor-form");
    $("preview-content").replaceChildren(
      element("h3", form.elements.title.value),
      window.portfolioBlog.render(form.elements.body.value),
    );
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
    if (dirty || generalDirty || skillsDirty) {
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
  $("general-form").addEventListener("input", () => {
    generalDirty = true;
  });
  function renderSkills() {
    const list = $("skills-editor-list");
    list.replaceChildren();
    skillItems.forEach((skill, index) => {
      const row = element("div", null, "skill-row");
      const label = element("label", "Skill name");
      const input = element("input");
      input.value = skill.name;
      input.required = true;
      input.maxLength = 100;
      input.addEventListener("input", () => {
        skill.name = input.value;
        skillsDirty = true;
      });
      label.append(input);
      row.append(
        label,
        element("small", skill.is_visible ? "Visible on portfolio" : "Hidden"),
      );
      const actions = element("div", null, "actions");
      function action(title, task, disabled = false) {
        const button = element("button", title);
        button.type = "button";
        button.disabled = disabled;
        button.setAttribute(
          "aria-label",
          `${title}: ${skill.name || "new skill"}`,
        );
        button.addEventListener("click", () => {
          if (busy) return;
          task();
          skillsDirty = true;
          renderSkills();
        });
        actions.append(button);
      }
      action(skill.is_visible ? "Hide" : "Show", () => {
        skill.is_visible = !skill.is_visible;
      });
      action(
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
        "Move down",
        () => {
          [skillItems[index + 1], skillItems[index]] = [
            skillItems[index],
            skillItems[index + 1],
          ];
        },
        index === skillItems.length - 1,
      );
      action("Remove", () => {
        skillItems.splice(index, 1);
      });
      row.append(actions);
      list.append(row);
    });
    if (!skillItems.length)
      list.append(
        element(
          "p",
          "No skills. Add one below, or save to hide the Skills section.",
        ),
      );
  }
  $("add-skill").addEventListener("click", () => {
    if (!skillsReady || busy) return;
    skillItems.push({ name: "", is_visible: true });
    skillsDirty = true;
    renderSkills();
    $("skills-editor-list")
      .querySelector(".skill-row:last-child input")
      .focus();
  });
  $("skills-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!skillsReady) return;
    const items = skillItems.map((skill) => ({
      name: skill.name.trim(),
      is_visible: skill.is_visible,
    }));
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
    $("add-skill").disabled = true;
    $("save-skills").disabled = true;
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
        try {
          skillItems = window.portfolioSkills.read(data.skills_data);
          skillsSource = data.skills_data;
          skillsReady = true;
          skillsDirty = false;
          renderSkills();
          $("add-skill").disabled = false;
          $("save-skills").disabled = false;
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
      (dirty || generalDirty || skillsDirty) &&
      !confirm("Discard unsaved changes and sign out?")
    )
      return;
    const { error } = await client.auth.signOut();
    if (error) return status(error.message, true);
    dirty = false;
    generalDirty = false;
    skillsDirty = false;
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
