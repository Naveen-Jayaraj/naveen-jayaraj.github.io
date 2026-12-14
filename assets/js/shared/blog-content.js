/* A small Markdown subset rendered with DOM nodes, never executable HTML. */
(() => {
  const { element, url } = window.portfolioCMS;
  const tokens =
    /(!?)\[([^\]\n]*)\]\(([^\s]*)\)|\*\*([^*\n]+)\*\*|`([^`\n]+)`/g;
  function inline(value) {
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const match of value.matchAll(tokens)) {
      fragment.append(
        document.createTextNode(value.slice(cursor, match.index)),
      );
      if (match[4]) fragment.append(element("strong", match[4]));
      else if (match[5]) fragment.append(element("code", match[5]));
      else {
        const href = url(match[3]);
        if (!href) fragment.append(document.createTextNode(match[0]));
        else if (match[1]) {
          const image = element("img");
          image.src = href;
          image.alt = match[2] || "Article image";
          image.loading = "lazy";
          image.decoding = "async";
          fragment.append(image);
        } else {
          const link = element("a", match[2] || href);
          link.href = href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          fragment.append(link);
        }
      }
      cursor = match.index + match[0].length;
    }
    fragment.append(document.createTextNode(value.slice(cursor)));
    return fragment;
  }
  function render(value = "") {
    const fragment = document.createDocumentFragment();
    const lines = String(value).replace(/\r\n?/g, "\n").split("\n");
    let paragraph = [],
      list = null,
      code = null;
    function flush() {
      if (paragraph.length) {
        const p = element("p");
        p.append(inline(paragraph.join("\n")));
        fragment.append(p);
        paragraph = [];
      }
      list = null;
    }
    for (const line of lines) {
      if (/^```/.test(line)) {
        if (code !== null) {
          const pre = element("pre");
          pre.append(element("code", code.join("\n")));
          fragment.append(pre);
          code = null;
        } else {
          flush();
          code = [];
        }
        continue;
      }
      if (code !== null) {
        code.push(line);
        continue;
      }
      if (!line.trim()) {
        flush();
        continue;
      }
      const heading = line.match(/^(#{1,3})\s+(.+)$/);
      const image = line.match(/^!\[([^\]]*)\]\(([^\s]*)\)$/);
      const item = line.match(/^\s*[-*]\s+(.+)$/);
      if (heading) {
        flush();
        const h = element("h" + Math.min(4, heading[1].length + 1));
        h.append(inline(heading[2]));
        fragment.append(h);
      } else if (image && url(image[2])) {
        flush();
        const figure = element("figure");
        figure.append(inline(line));
        if (image[1]) figure.append(element("figcaption", image[1]));
        fragment.append(figure);
      } else if (item) {
        if (!list) {
          flush();
          list = element("ul");
          fragment.append(list);
        }
        const li = element("li");
        li.append(inline(item[1]));
        list.append(li);
      } else {
        if (list) flush();
        paragraph.push(line);
      }
    }
    if (code !== null) {
      const pre = element("pre");
      pre.append(element("code", code.join("\n")));
      fragment.append(pre);
    }
    flush();
    return fragment;
  }
  function firstImage(body) {
    return render(body).querySelector("img");
  }
  function summary(body) {
    const content = render(body);
    content.querySelectorAll("figure").forEach((node) => node.remove());
    return [...content.children]
      .map((node) => node.textContent)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }
  window.portfolioBlog = { render, firstImage, summary };
})();
