/* Rich Markdown subset rendered strictly with safe DOM nodes, never executable HTML. */
(() => {
  const { element, url } = window.portfolioCMS;
  const tokens =
    /(!?)\[([^\]\n]*)\]\(([^\s)]*)\)|\*\*([^*\n]+)\*\*|~~([^~\n]+)~~|==([^=\n]+)==|\*([^*\n]+)\*|`([^`\n]+)`/g;

  const CALLOUT_LABELS = {
    NOTE: "Note",
    TIP: "Tip",
    IMPORTANT: "Important",
    WARNING: "Warning",
    CAUTION: "Caution",
  };

  function inline(value) {
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const match of value.matchAll(tokens)) {
      if (match.index > cursor) {
        fragment.append(
          document.createTextNode(value.slice(cursor, match.index)),
        );
      }
      if (match[4]) {
        const strong = element("strong");
        strong.append(inline(match[4]));
        fragment.append(strong);
      } else if (match[5]) {
        const del = element("del");
        del.append(inline(match[5]));
        fragment.append(del);
      } else if (match[6]) {
        const mark = element("mark");
        mark.append(inline(match[6]));
        fragment.append(mark);
      } else if (match[7]) {
        const em = element("em");
        em.append(inline(match[7]));
        fragment.append(em);
      } else if (match[8]) {
        fragment.append(element("code", match[8]));
      } else {
        const href = url(match[3]);
        if (!href) {
          fragment.append(document.createTextNode(match[0]));
        } else if (match[1]) {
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
    if (cursor < value.length) {
      fragment.append(document.createTextNode(value.slice(cursor)));
    }
    return fragment;
  }

  function splitTableRow(line) {
    const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
    return trimmed.split("|").map((cell) => cell.trim());
  }

  function parseTableAlignment(line) {
    if (!/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line)) {
      return null;
    }
    return splitTableRow(line).map((cell) => {
      const left = cell.startsWith(":");
      const right = cell.endsWith(":");
      if (left && right) return "center";
      if (right) return "right";
      return "left";
    });
  }

  function buildCodeBlock(codeLines, lang) {
    const cleanLang = String(lang || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_+-]/g, "");
    const wrap = element("div", null, "blog-code-block");
    const bar = element("div", null, "blog-code-header");
    bar.append(element("span", cleanLang || "code", "blog-code-lang"));
    const copyBtn = element("button", "Copy", "blog-code-copy");
    copyBtn.type = "button";
    const rawCode = codeLines.join("\n");
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(rawCode);
        copyBtn.textContent = "Copied";
        setTimeout(() => (copyBtn.textContent = "Copy"), 1500);
      } catch {
        copyBtn.textContent = "Copy";
      }
    });
    bar.append(copyBtn);
    const pre = element("pre");
    pre.append(element("code", rawCode));
    wrap.append(bar, pre);
    return wrap;
  }

  function buildQuoteOrCallout(quoteLines) {
    const first = quoteLines[0] || "";
    const calloutMatch = first.match(
      /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i,
    );
    if (calloutMatch) {
      const kind = calloutMatch[1].toUpperCase();
      const box = element(
        "aside",
        null,
        `blog-callout blog-callout-${kind.toLowerCase()}`,
      );
      box.append(
        element("div", CALLOUT_LABELS[kind] || kind, "blog-callout-title"),
      );
      const bodyLines = [];
      if (calloutMatch[2]) bodyLines.push(calloutMatch[2]);
      bodyLines.push(...quoteLines.slice(1));
      const bodyWrap = element("div", null, "blog-callout-body");
      bodyWrap.append(render(bodyLines.join("\n")));
      box.append(bodyWrap);
      return box;
    }
    const quote = element("blockquote", null, "blog-quote");
    quote.append(render(quoteLines.join("\n")));
    return quote;
  }

  function render(value = "") {
    const fragment = document.createDocumentFragment();
    const lines = String(value).replace(/\r\n?/g, "\n").split("\n");
    let paragraph = [],
      list = null,
      listType = "",
      code = null,
      codeLang = "",
      quote = null;

    function flushParagraph() {
      if (paragraph.length) {
        const p = element("p");
        p.append(inline(paragraph.join("\n")));
        fragment.append(p);
        paragraph = [];
      }
    }

    function flushList() {
      list = null;
      listType = "";
    }

    function flushQuote() {
      if (quote && quote.length) {
        fragment.append(buildQuoteOrCallout(quote));
      }
      quote = null;
    }

    function flushAll() {
      flushParagraph();
      flushList();
      flushQuote();
    }

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const fence = line.match(/^```(.*)$/);
      if (fence) {
        if (code !== null) {
          fragment.append(buildCodeBlock(code, codeLang));
          code = null;
          codeLang = "";
        } else {
          flushAll();
          code = [];
          codeLang = fence[1];
        }
        continue;
      }
      if (code !== null) {
        code.push(line);
        continue;
      }

      if (!line.trim()) {
        flushAll();
        continue;
      }

      const quoteLine = line.match(/^\s*>\s?(.*)$/);
      if (quoteLine) {
        flushParagraph();
        flushList();
        if (!quote) quote = [];
        quote.push(quoteLine[1]);
        continue;
      } else if (quote) {
        flushQuote();
      }

      if (/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(line)) {
        flushAll();
        fragment.append(element("hr", null, "blog-divider"));
        continue;
      }

      const heading = line.match(/^(#{1,4})\s+(.+)$/);
      const image = line.match(/^!\[([^\]]*)\]\(([^\s)]*)\)$/);
      const taskItem = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.+)$/);
      const ulItem = line.match(/^\s*[-*]\s+(.+)$/);
      const olItem = line.match(/^\s*\d+\.\s+(.+)$/);

      if (heading) {
        flushAll();
        const h = element("h" + Math.min(4, heading[1].length + 1));
        h.append(inline(heading[2]));
        fragment.append(h);
        continue;
      }

      if (image && url(image[2])) {
        flushAll();
        const figure = element("figure");
        figure.append(inline(line));
        if (image[1]) figure.append(element("figcaption", image[1]));
        fragment.append(figure);
        continue;
      }

      // Markdown table: header row + separator row
      if (
        line.includes("|") &&
        idx + 1 < lines.length &&
        parseTableAlignment(lines[idx + 1])
      ) {
        flushAll();
        const aligns = parseTableAlignment(lines[idx + 1]);
        const headers = splitTableRow(line);
        const tableWrap = element("div", null, "blog-table-wrap");
        const table = element("table", null, "blog-table");
        const thead = element("thead");
        const headTr = element("tr");
        headers.forEach((cell, cIdx) => {
          const th = element("th");
          if (aligns[cIdx]) th.style.textAlign = aligns[cIdx];
          th.append(inline(cell));
          headTr.append(th);
        });
        thead.append(headTr);
        table.append(thead);

        const tbody = element("tbody");
        idx += 2;
        while (idx < lines.length && lines[idx].includes("|") && lines[idx].trim()) {
          const rowCells = splitTableRow(lines[idx]);
          const tr = element("tr");
          headers.forEach((_, cIdx) => {
            const td = element("td");
            if (aligns[cIdx]) td.style.textAlign = aligns[cIdx];
            td.append(inline(rowCells[cIdx] || ""));
            tr.append(td);
          });
          tbody.append(tr);
          idx++;
        }
        idx--;
        table.append(tbody);
        tableWrap.append(table);
        fragment.append(tableWrap);
        continue;
      }

      if (taskItem) {
        flushParagraph();
        if (!list || listType !== "task") {
          list = element("ul", null, "blog-checklist");
          listType = "task";
          fragment.append(list);
        }
        const checked = taskItem[1].toLowerCase() === "x";
        const li = element(
          "li",
          null,
          checked ? "blog-task is-done" : "blog-task",
        );
        li.append(
          element("span", checked ? "☑" : "☐", "blog-task-box"),
          element("span", null, "blog-task-text"),
        );
        li.lastChild.append(inline(taskItem[2]));
        list.append(li);
        continue;
      }

      if (ulItem) {
        flushParagraph();
        if (!list || listType !== "ul") {
          list = element("ul");
          listType = "ul";
          fragment.append(list);
        }
        const li = element("li");
        li.append(inline(ulItem[1]));
        list.append(li);
        continue;
      }

      if (olItem) {
        flushParagraph();
        if (!list || listType !== "ol") {
          list = element("ol");
          listType = "ol";
          fragment.append(list);
        }
        const li = element("li");
        li.append(inline(olItem[1]));
        list.append(li);
        continue;
      }

      if (list) flushList();
      paragraph.push(line);
    }

    if (code !== null) {
      fragment.append(buildCodeBlock(code, codeLang));
    }
    flushAll();
    return fragment;
  }

  function firstImage(body) {
    return render(body).querySelector("img");
  }

  function summary(body) {
    const content = render(body);
    content
      .querySelectorAll("figure, .blog-code-block, .blog-table-wrap")
      .forEach((node) => node.remove());
    return [...content.children]
      .map((node) => node.textContent)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function stats(body = "") {
    const words = String(body || "")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[#>*_`~\[\]()!-]/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    return {
      words,
      minutes: words ? Math.max(1, Math.ceil(words / 200)) : 0,
    };
  }

  window.portfolioBlog = { render, firstImage, summary, stats };
})();
