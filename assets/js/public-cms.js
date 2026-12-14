document.addEventListener("DOMContentLoaded", async () => {
  const { client, url, text, element } = window.portfolioCMS;
  if (!client) return;
  const $ = (id) => document.getElementById(id);
  const viewer = $("blog-viewer");
  let previousOverflow = "",
    readerTrigger;
  const postDate = (post) =>
    post.published_at && Number.isFinite(Date.parse(post.published_at))
      ? new Date(post.published_at).toLocaleDateString("en-IN", {
          year: "numeric",
          month: "long",
          day: "numeric",
        })
      : "";
  function openPost(post, trigger) {
    readerTrigger = trigger;
    $("blog-viewer-title").textContent = post.title;
    $("blog-viewer-date").textContent = postDate(post);
    $("blog-viewer-date").hidden = !postDate(post);
    $("blog-viewer-excerpt").textContent = post.excerpt || "";
    $("blog-viewer-excerpt").hidden = !post.excerpt;
    $("blog-viewer-body").replaceChildren(
      window.portfolioBlog.render(post.body),
    );
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    viewer.showModal();
    viewer.querySelector(".blog-reader-scroll").scrollTop = 0;
  }
  $("close-blog-viewer").addEventListener("click", () => viewer.close());
  viewer.addEventListener("close", () => {
    document.body.style.overflow = previousOverflow;
    readerTrigger?.focus({ preventScroll: true });
  });
  viewer.addEventListener("click", (event) => {
    if (event.target !== viewer) return;
    const rect = viewer.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      viewer.close();
  });
  const tasks = [
    (async () => {
      const { data, error } = await client
        .from("portfolio_config")
        .select("*")
        .eq("id", "main")
        .single();
      if (error || !data) return;
      try {
        const skills = window.portfolioSkills.read(data.skills_data);
        window.portfolioSkills.current = skills;
        const visible = skills.filter((skill) => skill.is_visible);
        $("skills-list").replaceChildren(
          ...visible.map((skill) => element("span", skill.name)),
        );
        $("skills").hidden = !visible.length;
      } catch (error) {
        console.error("Unable to read skills:", error.message);
      }
      if (data.hero_name)
        document.querySelector(".hero-name").textContent = data.hero_name;
      if (data.hero_tagline)
        document.querySelector("#about p.text-lg").textContent =
          data.hero_tagline;
      if (data.about_text)
        document.querySelector("#about p.leading-relaxed").textContent = text(
          data.about_text,
        );
      if (url(data.profile_image_url)) {
        $("profile-img").src = url(data.profile_image_url);
        $("profile-img").classList.remove("hidden");
        $("profile-svg").classList.add("hidden");
      }
      if (data.contact_email)
        document.querySelectorAll('a[href^="mailto:"]').forEach((link) => {
          link.href = `mailto:${data.contact_email}`;
          if (link.classList.contains("contact-email"))
            link.textContent = data.contact_email + " ↗";
        });
    })(),
    (async () => {
      const { data, error } = await client
        .from("portfolio_works")
        .select("*")
        .eq("is_visible", true)
        .order("sort_order")
        .order("id");
      if (!error && data) window.renderStudioProjects(data);
    })(),
    (async () => {
      const { data, error } = await client
        .from("portfolio_certificates")
        .select("*")
        .eq("is_visible", true)
        .order("sort_order")
        .order("id");
      if (error || !data) return;
      const grid = $("certificates-grid");
      grid.replaceChildren();
      data
        .filter((cert) => cert.is_visible !== false)
        .forEach((cert) => {
          const imageUrl = url(cert.image_url);
          if (!imageUrl) return;
          const card = element(
            "div",
            null,
            "themed-card rounded-lg overflow-hidden",
          );
          const button = element("button", null, "certificate-button");
          button.type = "button";
          const img = element("img");
          img.src = imageUrl;
          img.alt = cert.title || "Certificate";
          img.loading = "lazy";
          button.append(
            img,
            element("span", (cert.title || "View certificate") + " ↗"),
          );
          button.addEventListener("click", () => window.showModal(imageUrl));
          card.append(button);
          grid.append(card);
        });
      if (!grid.children.length)
        grid.append(
          element("p", "No certifications published yet.", "empty-note"),
        );
    })(),
    (async () => {
      const { data, error } = await client
        .from("portfolio_posts")
        .select("id,title,excerpt,body,published_at,sort_order")
        .eq("is_visible", true)
        .order("sort_order")
        .order("id");
      const container = $("blog-posts-container");
      if (error) {
        container.replaceChildren(
          element("p", "Posts are currently unavailable.", "empty-note"),
        );
        return;
      }
      container.replaceChildren();
      data.forEach((post) => {
        const article = element("article", null, "portfolio-post");
        article.id = `post-${post.id}`;
        const cover = window.portfolioBlog.firstImage(post.body);
        if (cover) {
          cover.className = "post-cover";
          cover.alt = "";
          article.append(cover);
        }
        const copy = element("div", null, "post-card-copy");
        if (postDate(post)) {
          const date = element("time", postDate(post));
          date.dateTime = post.published_at;
          copy.append(date);
        }
        copy.append(element("h3", post.title));
        const excerpt = post.excerpt || window.portfolioBlog.summary(post.body);
        if (excerpt)
          copy.append(
            element(
              "p",
              excerpt.length > 180 ? excerpt.slice(0, 177) + "…" : excerpt,
            ),
          );
        const read = element("button", "Read post ↗", "read-post-button");
        read.type = "button";
        read.setAttribute("aria-haspopup", "dialog");
        read.setAttribute("aria-label", "Read post: " + post.title);
        read.addEventListener("click", () => openPost(post, read));
        copy.append(read);
        article.append(copy);
        container.append(article);
      });
      if (!data.length)
        container.append(element("p", "No posts published yet.", "empty-note"));
    })(),
  ];
  // A failed content source must not prevent the other sections from loading.
  const results = await Promise.allSettled(tasks);
  results.forEach((result) => {
    if (result.status === "rejected")
      console.error("Content load failed:", result.reason);
  });
});
