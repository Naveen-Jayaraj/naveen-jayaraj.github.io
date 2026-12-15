/* Client-side LaTeX (.tex) resume parser and safe DOM renderer. */
(() => {
  const { element, url } = window.portfolioCMS;

  function safeLinkUrl(value) {
    const httpUrl = url(value);
    if (httpUrl) return { href: httpUrl, external: true };
    try {
      const parsed = new URL(String(value || "").trim());
      if (parsed.protocol === "mailto:" && parsed.pathname) {
        return { href: parsed.href, external: false };
      }
    } catch {}
    return null;
  }

  const SAFE_COLORS = new Map([
    ["black", "#111111"],
    ["darkgray", "#374151"],
    ["gray", "#6b7280"],
    ["lightgray", "#9ca3af"],
    ["blue", "#1d4ed8"],
    ["navy", "#1e3a8a"],
    ["darkblue", "#1e40af"],
    ["teal", "#0f766e"],
    ["green", "#15803d"],
    ["red", "#b91c1c"],
    ["purple", "#6d28d9"],
    ["slate", "#334155"],
  ]);

  const SIZE_CLASSES = new Map([
    ["tiny", "tex-size-tiny"],
    ["scriptsize", "tex-size-xs"],
    ["footnotesize", "tex-size-sm"],
    ["small", "tex-size-sm"],
    ["normalsize", "tex-size-base"],
    ["large", "tex-size-lg"],
    ["Large", "tex-size-xl"],
    ["LARGE", "tex-size-2xl"],
    ["huge", "tex-size-3xl"],
    ["Huge", "tex-size-3xl"],
  ]);

  const MATH_SYMBOLS = new Map([
    ["|", "|"],
    ["\\mid", "|"],
    ["\\bullet", "•"],
    ["\\cdot", "·"],
    ["\\times", "×"],
    ["\\rightarrow", "→"],
    ["\\to", "→"],
    ["\\leftarrow", "←"],
    ["\\approx", "≈"],
    ["\\leq", "≤"],
    ["\\geq", "≥"],
    ["\\neq", "≠"],
    ["\\pm", "±"],
    ["\\%", "%"],
    ["\\&", "&"],
    ["\\$", "$"],
    ["\\#", "#"],
    ["\\_", "_"],
  ]);

  const FA_ICONS = new Map([
    ["faPhone", "☎"],
    ["faPhoneAlt", "☎"],
    ["faEnvelope", "✉"],
    ["faGlobe", "🌐"],
    ["faMapMarker", "📍"],
    ["faMapMarkerAlt", "📍"],
    ["faLinkedin", "in"],
    ["faGithub", "gh"],
    ["faLink", "🔗"],
  ]);

  const IGNORED_ARG_COMMANDS = new Set([
    "documentclass",
    "usepackage",
    "pagestyle",
    "thispagestyle",
    "geometry",
    "hypersetup",
    "setlength",
    "addtolength",
    "setlist",
    "titleformat",
    "titlespacing",
    "definecolor",
    "input",
    "pdfgentounicode",
    "urlstyle",
    "bibliographystyle",
    "vspace",
    "hspace",
  ]);

  const IGNORED_ZERO_COMMANDS = new Set([
    "noindent",
    "centering",
    "raggedright",
    "raggedleft",
    "medskip",
    "smallskip",
    "bigskip",
    "newline",
    "clearpage",
    "newpage",
    "hline",
    "toprule",
    "midrule",
    "bottomrule",
    "par",
    "leavevmode",
    "itemsep",
    "parsep",
    "topsep",
  ]);

  function skipSpaces(src, pos) {
    while (pos < src.length && /[ \t\r\n]/.test(src[pos])) pos++;
    return pos;
  }

  function skipInlineSpaces(src, pos) {
    while (pos < src.length && (src[pos] === " " || src[pos] === "\t")) pos++;
    return pos;
  }

  function readBraced(src, pos) {
    pos = skipSpaces(src, pos);
    if (src[pos] !== "{") return null;
    let depth = 0;
    let start = pos + 1;
    for (let i = pos; i < src.length; i++) {
      if (src[i] === "\\" && i + 1 < src.length) {
        i++;
        continue;
      }
      if (src[i] === "{") depth++;
      else if (src[i] === "}") {
        depth--;
        if (depth === 0) {
          return { value: src.slice(start, i), end: i + 1 };
        }
      }
    }
    return { value: src.slice(start), end: src.length, unclosed: true };
  }

  function readBracket(src, pos) {
    pos = skipSpaces(src, pos);
    if (src[pos] !== "[") return null;
    let depth = 0;
    let start = pos + 1;
    for (let i = pos; i < src.length; i++) {
      if (src[i] === "\\" && i + 1 < src.length) {
        i++;
        continue;
      }
      if (src[i] === "[") depth++;
      else if (src[i] === "]") {
        depth--;
        if (depth === 0) {
          return { value: src.slice(start, i), end: i + 1 };
        }
      }
    }
    return { value: src.slice(start), end: src.length, unclosed: true };
  }

  function readCommandName(src, pos) {
    if (src[pos] !== "\\") return null;
    if (pos + 1 >= src.length) return null;
    const next = src[pos + 1];
    if (!/[a-zA-Z]/.test(next)) {
      return { name: next, end: pos + 2, symbolic: true };
    }
    let end = pos + 1;
    while (end < src.length && /[a-zA-Z*]/.test(src[end])) end++;
    return { name: src.slice(pos + 1, end), end, symbolic: false };
  }

  function stripComments(source) {
    const lines = String(source || "")
      .replace(/\r\n?/g, "\n")
      .split("\n");
    return lines
      .map((line) => {
        for (let i = 0; i < line.length; i++) {
          if (line[i] === "\\") {
            i++;
            continue;
          }
          if (line[i] === "%") return line.slice(0, i);
        }
        return line;
      })
      .join("\n");
  }

  function extractMacros(source, warnings) {
    const macros = new Map();
    const meta = { title: "", author: "", date: "" };
    let cleaned = "";
    let i = 0;

    while (i < source.length) {
      if (source[i] === "\\") {
        const cmd = readCommandName(source, i);
        if (
          cmd &&
          (cmd.name === "newcommand" ||
            cmd.name === "newcommand*" ||
            cmd.name === "renewcommand" ||
            cmd.name === "renewcommand*" ||
            cmd.name === "providecommand")
        ) {
          let cursor = skipSpaces(source, cmd.end);
          let macroName = "";
          if (source[cursor] === "{") {
            const nameArg = readBraced(source, cursor);
            if (nameArg) {
              macroName = nameArg.value.trim().replace(/^\\/, "");
              cursor = nameArg.end;
            }
          } else if (source[cursor] === "\\") {
            const nameCmd = readCommandName(source, cursor);
            if (nameCmd) {
              macroName = nameCmd.name;
              cursor = nameCmd.end;
            }
          }
          let argc = 0;
          const opt = readBracket(source, cursor);
          if (opt) {
            argc = Math.max(0, Math.min(9, parseInt(opt.value, 10) || 0));
            cursor = opt.end;
          }
          // Skip optional default value if present
          const defVal = readBracket(source, cursor);
          if (defVal) cursor = defVal.end;
          const body = readBraced(source, cursor);
          if (macroName && body) {
            macros.set(macroName, { argc, body: body.value });
            if (body.unclosed)
              warnings.push(`Unclosed macro definition for \\${macroName}.`);
            i = body.end;
            continue;
          }
        }

        if (
          cmd &&
          (cmd.name === "title" ||
            cmd.name === "author" ||
            cmd.name === "date")
        ) {
          const arg = readBraced(source, cmd.end);
          if (arg) {
            meta[cmd.name] = arg.value;
            i = arg.end;
            continue;
          }
        }

        if (cmd && IGNORED_ARG_COMMANDS.has(cmd.name)) {
          let cursor = cmd.end;
          const opt = readBracket(source, cursor);
          if (opt) cursor = opt.end;
          const arg1 = readBraced(source, cursor);
          if (arg1) cursor = arg1.end;
          if (
            cmd.name === "setlength" ||
            cmd.name === "addtolength" ||
            cmd.name === "renewcommand" ||
            cmd.name === "titleformat" ||
            cmd.name === "titlespacing" ||
            cmd.name === "definecolor"
          ) {
            const arg2 = readBraced(source, cursor);
            if (arg2) cursor = arg2.end;
            if (cmd.name === "definecolor" || cmd.name === "titlespacing") {
              const arg3 = readBraced(source, cursor);
              if (arg3) cursor = arg3.end;
            }
          }
          i = cursor;
          continue;
        }
      }
      cleaned += source[i];
      i++;
    }
    return { cleaned, macros, meta };
  }

  function expandMacros(input, macros, warnings) {
    // Built-in defaults for common Jake's Resume style commands if not user-defined
    const effective = new Map(macros);
    if (!effective.has("resumeItem"))
      effective.set("resumeItem", { argc: 1, body: "\\item #1" });
    if (!effective.has("resumeSubHeadingListStart"))
      effective.set("resumeSubHeadingListStart", {
        argc: 0,
        body: "\\begin{itemize}[leftmargin=0pt,label={}]",
      });
    if (!effective.has("resumeSubHeadingListEnd"))
      effective.set("resumeSubHeadingListEnd", {
        argc: 0,
        body: "\\end{itemize}",
      });
    if (!effective.has("resumeItemListStart"))
      effective.set("resumeItemListStart", {
        argc: 0,
        body: "\\begin{itemize}",
      });
    if (!effective.has("resumeItemListEnd"))
      effective.set("resumeItemListEnd", { argc: 0, body: "\\end{itemize}" });
    if (!effective.has("resumeSubheading"))
      effective.set("resumeSubheading", {
        argc: 4,
        body: "\\item \\textbf{#1} \\hfill #2 \\\\ \\textit{#3} \\hfill \\textit{#4}",
      });
    if (!effective.has("resumeProjectHeading"))
      effective.set("resumeProjectHeading", {
        argc: 2,
        body: "\\item #1 \\hfill #2",
      });

    let current = input;
    for (let pass = 0; pass < 16; pass++) {
      let changed = false;
      let out = "";
      let i = 0;
      while (i < current.length) {
        if (current[i] === "\\") {
          const cmd = readCommandName(current, i);
          if (cmd && !cmd.symbolic && effective.has(cmd.name)) {
            const def = effective.get(cmd.name);
            let cursor = cmd.end;
            const args = [];
            let valid = true;
            for (let a = 0; a < def.argc; a++) {
              const arg = readBraced(current, cursor);
              if (!arg) {
                valid = false;
                break;
              }
              args.push(arg.value);
              cursor = arg.end;
            }
            if (valid) {
              let expanded = def.body;
              for (let a = 0; a < args.length; a++) {
                expanded = expanded.replaceAll("#" + (a + 1), args[a]);
              }
              out += expanded;
              i = cursor;
              changed = true;
              continue;
            }
          }
        }
        out += current[i];
        i++;
      }
      current = out;
      if (!changed) break;
      if (pass === 15)
        warnings.push("Stopped macro expansion after 16 passes.");
    }
    return current;
  }

  function findEnvironmentEnd(src, start, envName) {
    const openToken = `\\begin{${envName}}`;
    const closeToken = `\\end{${envName}}`;
    let depth = 1;
    let i = start;
    while (i < src.length) {
      if (src.startsWith(openToken, i)) {
        depth++;
        i += openToken.length;
      } else if (src.startsWith(closeToken, i)) {
        depth--;
        if (depth === 0) {
          return {
            body: src.slice(start, i),
            end: i + closeToken.length,
            unclosed: false,
          };
        }
        i += closeToken.length;
      } else {
        i++;
      }
    }
    return { body: src.slice(start), end: src.length, unclosed: true };
  }

  function resolveColor(raw) {
    const clean = String(raw || "")
      .trim()
      .toLowerCase();
    if (SAFE_COLORS.has(clean)) return SAFE_COLORS.get(clean);
    if (/^#[0-9a-f]{6}$/i.test(clean)) return clean;
    return "";
  }

  function renderMath(expr) {
    let text = expr.trim();
    for (const [cmd, sym] of MATH_SYMBOLS.entries()) {
      text = text.split(cmd).join(sym);
    }
    text = text.replace(/\\text\{([^}]*)\}/g, "$1");
    text = text.replace(/\s+/g, " ");
    return document.createTextNode(text);
  }

  function renderInline(src) {
    const fragment = document.createDocumentFragment();
    let i = 0;
    let activeStyleClass = "";

    const appendNode = (node) => {
      if (activeStyleClass && node.nodeType === Node.TEXT_NODE) {
        const span = element("span", node.textContent, activeStyleClass);
        fragment.append(span);
      } else {
        fragment.append(node);
      }
    };

    while (i < src.length) {
      const ch = src[i];

      if (ch === "~") {
        appendNode(document.createTextNode("\u00A0"));
        i++;
        continue;
      }

      if (src.startsWith("---", i)) {
        appendNode(document.createTextNode("—"));
        i += 3;
        continue;
      }
      if (src.startsWith("--", i)) {
        appendNode(document.createTextNode("–"));
        i += 2;
        continue;
      }
      if (src.startsWith("``", i)) {
        appendNode(document.createTextNode("“"));
        i += 2;
        continue;
      }
      if (src.startsWith("''", i)) {
        appendNode(document.createTextNode("”"));
        i += 2;
        continue;
      }

      if (ch === "$") {
        const close = src.indexOf("$", i + 1);
        if (close !== -1) {
          appendNode(renderMath(src.slice(i + 1, close)));
          i = close + 1;
          continue;
        }
      }

      if (ch === "{") {
        const group = readBraced(src, i);
        if (group) {
          fragment.append(renderScopedGroup(group.value));
          i = group.end;
          continue;
        }
      }

      if (ch === "\\") {
        if (src[i + 1] === "\\") {
          const opt = readBracket(src, i + 2);
          fragment.append(document.createElement("br"));
          i = opt ? opt.end : i + 2;
          continue;
        }

        const cmd = readCommandName(src, i);
        if (!cmd) {
          i++;
          continue;
        }

        if (cmd.symbolic) {
          const map = {
            "&": "&",
            "%": "%",
            $: "$",
            "#": "#",
            _: "_",
            "{": "{",
            "}": "}",
            " ": " ",
            ",": "\u2009",
            ";": "\u2005",
            ":": "\u2005",
            "!": "",
            "-": "",
          };
          appendNode(
            document.createTextNode(
              cmd.name in map ? map[cmd.name] : cmd.name,
            ),
          );
          i = cmd.end;
          continue;
        }

        const name = cmd.name;

        if (name === "textbf" || name === "bf" || name === "bfseries") {
          const arg = readBraced(src, cmd.end);
          if (arg) {
            const strong = element("strong");
            strong.append(renderInline(arg.value));
            fragment.append(strong);
            i = arg.end;
            continue;
          }
        }
        if (
          name === "textit" ||
          name === "emph" ||
          name === "it" ||
          name === "itshape"
        ) {
          const arg = readBraced(src, cmd.end);
          if (arg) {
            const em = element("em");
            em.append(renderInline(arg.value));
            fragment.append(em);
            i = arg.end;
            continue;
          }
        }
        if (name === "underline") {
          const arg = readBraced(src, cmd.end);
          if (arg) {
            const span = element("span", null, "tex-underline");
            span.append(renderInline(arg.value));
            fragment.append(span);
            i = arg.end;
            continue;
          }
        }
        if (name === "texttt") {
          const arg = readBraced(src, cmd.end);
          if (arg) {
            const code = element("code", null, "tex-mono");
            code.append(renderInline(arg.value));
            fragment.append(code);
            i = arg.end;
            continue;
          }
        }
        if (name === "textsc" || name === "scshape" || name === "sc") {
          const arg = readBraced(src, cmd.end);
          if (arg) {
            const span = element("span", null, "tex-sc");
            span.append(renderInline(arg.value));
            fragment.append(span);
            i = arg.end;
            continue;
          }
        }

        if (SIZE_CLASSES.has(name)) {
          const cls = SIZE_CLASSES.get(name);
          const arg = readBraced(src, cmd.end);
          if (arg) {
            const span = element("span", null, cls);
            span.append(renderInline(arg.value));
            fragment.append(span);
            i = arg.end;
            continue;
          }
          activeStyleClass = cls;
          i = skipInlineSpaces(src, cmd.end);
          continue;
        }

        if (name === "textcolor") {
          const cArg = readBraced(src, cmd.end);
          const tArg = cArg ? readBraced(src, cArg.end) : null;
          if (cArg && tArg) {
            const span = element("span");
            const color = resolveColor(cArg.value);
            if (color) span.style.color = color;
            span.append(renderInline(tArg.value));
            fragment.append(span);
            i = tArg.end;
            continue;
          }
        }
        if (name === "color") {
          const cArg = readBraced(src, cmd.end);
          if (cArg) {
            i = skipInlineSpaces(src, cArg.end);
            continue;
          }
        }

        if (name === "href") {
          const uArg = readBraced(src, cmd.end);
          const tArg = uArg ? readBraced(src, uArg.end) : null;
          if (uArg && tArg) {
            const safe = safeLinkUrl(uArg.value.trim());
            if (safe) {
              const a = element("a", null, "tex-link");
              a.href = safe.href;
              if (safe.external) {
                a.target = "_blank";
                a.rel = "noopener noreferrer";
              }
              a.append(renderInline(tArg.value));
              fragment.append(a);
            } else {
              fragment.append(renderInline(tArg.value));
            }
            i = tArg.end;
            continue;
          }
        }

        if (name === "url") {
          const uArg = readBraced(src, cmd.end);
          if (uArg) {
            const raw = uArg.value.trim();
            const safeHref = url(raw);
            if (safeHref) {
              const a = element("a", raw, "tex-link");
              a.href = safeHref;
              a.target = "_blank";
              a.rel = "noopener noreferrer";
              fragment.append(a);
            } else {
              appendNode(document.createTextNode(raw));
            }
            i = uArg.end;
            continue;
          }
        }

        if (name === "faIcon") {
          const iconArg = readBraced(src, cmd.end);
          if (iconArg) {
            const iconKey =
              "fa" +
              iconArg.value.trim().charAt(0).toUpperCase() +
              iconArg.value.trim().slice(1);
            const glyph = FA_ICONS.get(iconKey) || "•";
            appendNode(document.createTextNode(glyph + " "));
            i = iconArg.end;
            continue;
          }
        }
        if (FA_ICONS.has(name)) {
          appendNode(document.createTextNode(FA_ICONS.get(name) + " "));
          i = skipInlineSpaces(src, cmd.end);
          continue;
        }

        if (name === "textbullet") {
          appendNode(document.createTextNode("•"));
          i = skipInlineSpaces(src, cmd.end);
          continue;
        }
        if (name === "textbar") {
          appendNode(document.createTextNode("|"));
          i = skipInlineSpaces(src, cmd.end);
          continue;
        }
        if (name === "textbackslash") {
          appendNode(document.createTextNode("\\"));
          i = skipInlineSpaces(src, cmd.end);
          continue;
        }
        if (name === "LaTeX") {
          appendNode(document.createTextNode("LaTeX"));
          i = skipInlineSpaces(src, cmd.end);
          continue;
        }
        if (name === "TeX") {
          appendNode(document.createTextNode("TeX"));
          i = skipInlineSpaces(src, cmd.end);
          continue;
        }
        if (name === "quad") {
          appendNode(document.createTextNode("\u2003"));
          i = skipInlineSpaces(src, cmd.end);
          continue;
        }
        if (name === "qquad") {
          appendNode(document.createTextNode("\u2003\u2003"));
          i = skipInlineSpaces(src, cmd.end);
          continue;
        }
        if (name === "hfill") {
          fragment.append(element("span", null, "tex-hfill-spacer"));
          i = skipInlineSpaces(src, cmd.end);
          continue;
        }

        if (IGNORED_ZERO_COMMANDS.has(name)) {
          i = skipInlineSpaces(src, cmd.end);
          continue;
        }

        const opt = readBracket(src, cmd.end);
        const nextBrace = readBraced(src, opt ? opt.end : cmd.end);
        if (nextBrace && !IGNORED_ARG_COMMANDS.has(name)) {
          fragment.append(renderInline(nextBrace.value));
          i = nextBrace.end;
          continue;
        }

        i = nextBrace ? nextBrace.end : cmd.end;
        continue;
      }

      let nextStop = i + 1;
      while (
        nextStop < src.length &&
        !"\\{}$~-`'".includes(src[nextStop])
      ) {
        nextStop++;
      }
      appendNode(document.createTextNode(src.slice(i, nextStop)));
      i = nextStop;
    }

    return fragment;
  }

  function renderScopedGroup(content) {
    const trimmed = content.trimStart();
    const cmd = readCommandName(trimmed, 0);
    if (cmd && !cmd.symbolic) {
      const rest = trimmed.slice(cmd.end).replace(/^[ \t]+/, "");
      if (cmd.name === "bfseries" || cmd.name === "bf") {
        const el = element("strong");
        el.append(renderInline(rest));
        return el;
      }
      if (cmd.name === "itshape" || cmd.name === "it") {
        const el = element("em");
        el.append(renderInline(rest));
        return el;
      }
      if (cmd.name === "scshape" || cmd.name === "sc") {
        const el = element("span", null, "tex-sc");
        el.append(renderInline(rest));
        return el;
      }
      if (SIZE_CLASSES.has(cmd.name)) {
        const el = element("span", null, SIZE_CLASSES.get(cmd.name));
        el.append(renderInline(rest));
        return el;
      }
    }
    return renderInline(content);
  }

  function splitByTopLevel(str, delimiter) {
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < str.length; i++) {
      if (str[i] === "\\" && i + 1 < str.length) {
        if (depth === 0 && str.startsWith(delimiter, i)) {
          parts.push(str.slice(start, i));
          i += delimiter.length - 1;
          start = i + 1;
          continue;
        }
        i++;
        continue;
      }
      if (str[i] === "{") depth++;
      else if (str[i] === "}") depth = Math.max(0, depth - 1);
      else if (depth === 0 && str.startsWith(delimiter, i)) {
        parts.push(str.slice(start, i));
        i += delimiter.length - 1;
        start = i + 1;
      }
    }
    parts.push(str.slice(start));
    return parts;
  }

  function renderRichLine(lineText) {
    const trimmed = lineText.trim();
    if (!trimmed) return null;
    if (trimmed.includes("\\hfill")) {
      const segments = splitByTopLevel(trimmed, "\\hfill");
      const row = element("div", null, "tex-hfill-row");
      segments.forEach((seg, idx) => {
        const cell = element(
          "span",
          null,
          idx === segments.length - 1 ? "tex-hfill-right" : "tex-hfill-left",
        );
        cell.append(renderInline(seg.trim()));
        row.append(cell);
      });
      return row;
    }
    const line = element("div", null, "tex-line");
    line.append(renderInline(trimmed));
    return line;
  }

  function renderParagraphChunk(chunk) {
    const lines = splitByTopLevel(chunk, "\\\\");
    if (lines.length === 1 && !lines[0].includes("\\hfill")) {
      const p = element("p", null, "tex-paragraph");
      p.append(renderInline(lines[0].trim()));
      return p;
    }
    const wrap = element("div", null, "tex-block-lines");
    for (const raw of lines) {
      // Strip optional \\[len] spacing prefix at start of line
      const cleaned = raw.replace(/^\s*\[[^\]]*\]/, "");
      const node = renderRichLine(cleaned);
      if (node) wrap.append(node);
    }
    return wrap;
  }

  function parseTabular(body, colSpec) {
    const cleanSpec = (colSpec || "").replace(/[^lcrXp]/g, "");
    const aligns = [...cleanSpec]
      .filter((c) => "lcrXp".includes(c))
      .map((c) => (c === "r" ? "right" : c === "c" ? "center" : "left"));

    const table = element("table", null, "tex-tabular");
    const rows = splitByTopLevel(body, "\\\\");
    for (const rawRow of rows) {
      const stripped = rawRow
        .replace(/\\hline/g, "")
        .replace(/\\toprule/g, "")
        .replace(/\\midrule/g, "")
        .replace(/\\bottomrule/g, "")
        .replace(/\\cline\{[^}]*\}/g, "")
        .replace(/^\s*\[[^\]]*\]/, "")
        .trim();
      if (!stripped) continue;
      const tr = element("tr");
      const cells = splitByTopLevel(stripped, "&");
      cells.forEach((cellText, idx) => {
        const td = element("td");
        if (aligns[idx]) td.style.textAlign = aligns[idx];
        td.append(renderInline(cellText.trim()));
        tr.append(td);
      });
      table.append(tr);
    }
    return table;
  }

  function splitListItems(body) {
    const items = [];
    let depth = 0;
    let envDepth = 0;
    let start = 0;
    for (let i = 0; i < body.length; i++) {
      if (body[i] === "{") {
        depth++;
      } else if (body[i] === "}") {
        depth = Math.max(0, depth - 1);
      } else if (body.startsWith("\\begin{", i)) {
        envDepth++;
        i += 6;
      } else if (body.startsWith("\\end{", i)) {
        envDepth = Math.max(0, envDepth - 1);
        i += 4;
      } else if (
        depth === 0 &&
        envDepth === 0 &&
        body.startsWith("\\item", i) &&
        !/[a-zA-Z*]/.test(body[i + 5] || "")
      ) {
        items.push(body.slice(start, i));
        i += 4;
        start = i + 1;
      } else if (body[i] === "\\" && i + 1 < body.length) {
        i++;
      }
    }
    items.push(body.slice(start));
    return items;
  }

  function parseList(body, ordered, optArgs) {
    const list = element(ordered ? "ol" : "ul", null, "tex-list");
    if (optArgs && /label\s*=\s*\{\}/.test(optArgs)) {
      list.classList.add("tex-list-plain");
    }
    const items = splitListItems(body);
    // Anything before the first \item is ignored unless non-empty
    for (let idx = 1; idx < items.length; idx++) {
      let itemBody = items[idx].trim();
      const customLabel = readBracket(itemBody, 0);
      if (customLabel) itemBody = itemBody.slice(customLabel.end).trim();
      const li = element("li");
      if (customLabel && !customLabel.value.trim()) {
        li.classList.add("tex-item-plain");
      }
      const subBlocks = parseBlocks(itemBody, []);
      if (subBlocks.childNodes.length) li.append(subBlocks);
      list.append(li);
    }
    return list;
  }

  function parseBlocks(src, warnings) {
    const fragment = document.createDocumentFragment();
    let buffer = "";
    let i = 0;

    const flushBuffer = () => {
      const text = buffer.trim();
      buffer = "";
      if (!text) return;
      const paragraphs = text.split(/\n\s*\n+/);
      for (const para of paragraphs) {
        if (!para.trim()) continue;
        fragment.append(renderParagraphChunk(para));
      }
    };

    while (i < src.length) {
      if (src[i] === "\\") {
        const cmd = readCommandName(src, i);
        if (cmd && !cmd.symbolic) {
          const name = cmd.name;

          if (name === "begin") {
            const envArg = readBraced(src, cmd.end);
            if (envArg) {
              const envName = envArg.value.trim();
              let cursor = envArg.end;
              let widthArg = null;
              let colSpec = null;
              let optArg = readBracket(src, cursor);
              if (optArg) cursor = optArg.end;

              if (envName === "tabular*" || envName === "tabularx") {
                widthArg = readBraced(src, cursor);
                if (widthArg) cursor = widthArg.end;
              }
              if (
                envName === "tabular" ||
                envName === "tabular*" ||
                envName === "tabularx"
              ) {
                colSpec = readBraced(src, cursor);
                if (colSpec) cursor = colSpec.end;
              }
              if (envName === "minipage") {
                const mpWidth = readBraced(src, cursor);
                if (mpWidth) cursor = mpWidth.end;
              }

              const env = findEnvironmentEnd(src, cursor, envName);
              if (env.unclosed)
                warnings.push(`Missing \\end{${envName}}.`);
              flushBuffer();

              if (envName === "itemize" || envName === "enumerate") {
                fragment.append(
                  parseList(
                    env.body,
                    envName === "enumerate",
                    optArg?.value || "",
                  ),
                );
              } else if (
                envName === "tabular" ||
                envName === "tabular*" ||
                envName === "tabularx"
              ) {
                fragment.append(parseTabular(env.body, colSpec?.value || ""));
              } else if (
                envName === "center" ||
                envName === "flushleft" ||
                envName === "flushright"
              ) {
                const box = element("div", null, `tex-align-${envName}`);
                box.append(parseBlocks(env.body, warnings));
                fragment.append(box);
              } else {
                fragment.append(parseBlocks(env.body, warnings));
              }
              i = env.end;
              continue;
            }
          }

          if (
            name === "section" ||
            name === "section*" ||
            name === "subsection" ||
            name === "subsection*" ||
            name === "subsubsection" ||
            name === "subsubsection*"
          ) {
            const arg = readBraced(src, cmd.end);
            if (arg) {
              flushBuffer();
              const tag = name.startsWith("subsubsection")
                ? "h4"
                : name.startsWith("subsection")
                  ? "h3"
                  : "h2";
              const heading = element(
                tag,
                null,
                name.startsWith("subsubsection")
                  ? "tex-subsubsection"
                  : name.startsWith("subsection")
                    ? "tex-subsection"
                    : "tex-section",
              );
              heading.append(renderInline(arg.value));
              fragment.append(heading);
              i = arg.end;
              continue;
            }
          }

          if (name === "hrule" || name === "titlerule") {
            flushBuffer();
            fragment.append(element("hr", null, "tex-rule"));
            i = cmd.end;
            continue;
          }

          if (name === "vspace" || name === "vspace*") {
            const arg = readBraced(src, cmd.end);
            if (arg) {
              flushBuffer();
              const val = parseFloat(arg.value);
              if (!Number.isNaN(val) && val > 0) {
                const spacer = element("div", null, "tex-vspace");
                spacer.style.height = Math.min(28, val * 1.1) + "px";
                fragment.append(spacer);
              }
              i = arg.end;
              continue;
            }
          }
        }
      }
      buffer += src[i];
      i++;
    }
    flushBuffer();
    return fragment;
  }

  function compile(source = "") {
    const start = performance.now();
    const warnings = [];
    const raw = String(source || "");
    if (!raw.trim()) {
      return {
        fragment: document.createDocumentFragment(),
        warnings: ["Write or paste .tex code, then click Run."],
        elapsedMs: 0,
        macroCount: 0,
        empty: true,
      };
    }

    const noComments = stripComments(raw);
    const { cleaned, macros, meta } = extractMacros(noComments, warnings);

    let body = cleaned;
    const beginMatch = cleaned.match(/\\begin\{document\}/);
    const endMatch = cleaned.match(/\\end\{document\}/);
    if (beginMatch) {
      const bodyStart = beginMatch.index + beginMatch[0].length;
      if (endMatch && endMatch.index >= bodyStart) {
        body = cleaned.slice(bodyStart, endMatch.index);
      } else {
        body = cleaned.slice(bodyStart);
        warnings.push("Missing \\end{document}.");
      }
    } else {
      warnings.push(
        "No \\begin{document} found; rendering full input as document body.",
      );
    }

    const expanded = expandMacros(body, macros, warnings);
    const fragment = document.createDocumentFragment();

    if (expanded.includes("\\maketitle") && (meta.title || meta.author)) {
      const header = element("div", null, "tex-align-center tex-maketitle");
      if (meta.title) {
        const h1 = element("h1", null, "tex-title");
        h1.append(renderInline(meta.title));
        header.append(h1);
      }
      if (meta.author) {
        const auth = element("div", null, "tex-line");
        auth.append(renderInline(meta.author));
        header.append(auth);
      }
      if (meta.date) {
        const dt = element("div", null, "tex-line tex-size-sm");
        dt.append(renderInline(meta.date));
        header.append(dt);
      }
      fragment.append(header);
    }

    const cleanBody = expanded.replace(/\\maketitle/g, "");
    fragment.append(parseBlocks(cleanBody, warnings));

    return {
      fragment,
      warnings,
      elapsedMs: Math.max(1, Math.round(performance.now() - start)),
      macroCount: macros.size,
      empty: false,
    };
  }

  function starterTemplate(folder = "company", title = "Tailored Resume") {
    const focusLine =
      folder === "company"
        ? `Targeted for ${title}`
        : `Role Focus: ${title}`;
    return `\\documentclass[letterpaper,10pt]{article}

\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage{geometry}
\\usepackage{enumitem}
\\usepackage[hidelinks]{hyperref}
\\usepackage{fontawesome5}
\\usepackage{xcolor}
\\usepackage{tabularx}

\\geometry{margin=0.45in}
\\setlength{\\parindent}{0pt}
\\setlength{\\parskip}{0pt}
\\linespread{0.95}
\\pagestyle{empty}

\\setlist[itemize]{noitemsep, topsep=2pt, leftmargin=4mm}
\\renewcommand\\labelitemi{\\textbullet}
\\definecolor{myblue}{RGB}{0, 51, 102}

\\newcommand{\\sectionline}{
  \\vspace{2pt}
  {\\color{myblue}\\hrule height 0.7pt}
  \\vspace{4pt}
}

\\newcommand{\\resumeSubheading}[4]{
  \\textbf{#1} \\hfill #2 \\\\
  \\textit{#3} \\hfill \\textit{#4}
}

\\begin{document}

\\begin{center}
  {\\LARGE \\textbf{\\color{myblue}Naveen Jayaraj}} \\\\[4pt]
  \\small
  \\faEnvelope\\ \\href{mailto:naveenpainthouse@gmail.com}{naveenpainthouse@gmail.com} \\quad|\\quad
  \\faLinkedin\\ \\href{https://linkedin.com/in/naveen-jayaraj}{linkedin.com/in/naveen-jayaraj} \\quad|\\quad
  \\faGithub\\ \\href{https://github.com/Naveen-Jayaraj}{github.com/Naveen-Jayaraj}
\\end{center}

\\vspace{4pt}
{\\color{myblue}\\textbf{SUMMARY}}
\\sectionline
AI \\& ML Engineer (${focusLine}) with hands-on experience in computer vision, LLM retrieval pipelines, and full-stack web applications.

\\vspace{6pt}
{\\color{myblue}\\textbf{EXPERIENCE}}
\\sectionline
\\resumeSubheading{RedBus, Bengaluru, India}{Aug 2025 -- Sept 2025}{Tech Intern}{}
\\begin{itemize}
  \\item Built a YOLOv8 road-hazard detection pipeline using 9,000+ video samples and optimized inference for near-real-time processing.
  \\item Developed REST APIs and mapped detections with Leaflet and OpenRouteService.
\\end{itemize}

\\vspace{4pt}
\\resumeSubheading{Infosys Springboard, Remote}{Oct 2025 -- Dec 2025}{AI Intern}{}
\\begin{itemize}
  \\item Developed PaperIQ, an LLM-powered research assistant using semantic search and summarization across academic papers.
\\end{itemize}

\\vspace{6pt}
{\\color{myblue}\\textbf{PROJECTS}}
\\sectionline
\\textbf{BreatheAnalyser -- AQI Intelligence Platform}
\\begin{itemize}
  \\item Combined historical and real-time air-quality data with H3 geospatial indexing, React, FastAPI, and Redis caching.
\\end{itemize}

\\vspace{6pt}
{\\color{myblue}\\textbf{SKILLS}}
\\sectionline
\\textbf{Programming:} Python, SQL, JavaScript, TypeScript \\\\
\\textbf{AI \\& Systems:} PyTorch, YOLOv8, OpenCV, FastAPI, Supabase, Docker

\\end{document}
`;
  }

  window.portfolioLatex = { compile, starterTemplate };
})();
