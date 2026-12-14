/* Shared skills model: supports the old tree and the new editable list. */
(() => {
  const defaults = [
    "Python",
    "YOLO",
    "OpenCV",
    "JavaScript",
    "SQL",
    "Supabase",
    "Flask",
    "Git",
  ].map((name) => ({ name, is_visible: true }));
  const parse = (value) =>
    typeof value === "string" ? JSON.parse(value) : value;
  function read(value) {
    const source = parse(value);
    if (source == null) return defaults.map((item) => ({ ...item }));
    const normalize = (item) =>
      typeof item === "string"
        ? { name: item.trim(), is_visible: true }
        : {
            name: String(item.name ?? item.id ?? "").trim(),
            is_visible: item.is_visible !== false,
          };
    if (Array.isArray(source))
      return source.map(normalize).filter((item) => item.name);
    if (Object.hasOwn(source, "portfolio_skills")) {
      if (!Array.isArray(source.portfolio_skills))
        throw new Error("The saved skills list is invalid.");
      return source.portfolio_skills.map(normalize).filter((item) => item.name);
    }
    if (Array.isArray(source.children)) {
      const items = [];
      function visit(nodes, depth = 0) {
        if (depth > 12)
          throw new Error("The existing skills tree is too deeply nested.");
        nodes.forEach((node) => {
          const item = normalize(node);
          if (item.name) items.push(item);
          if (Array.isArray(node.children)) visit(node.children, depth + 1);
        });
      }
      source.children.forEach((group) => {
        visit(Array.isArray(group.children) ? group.children : [group]);
      });
      return items;
    }
    throw new Error("The saved skills format is not recognized.");
  }
  function encode(source, items) {
    const original = parse(source);
    // Retain legacy tree metadata so the old content is not destroyed.
    return {
      ...(original && !Array.isArray(original) ? original : {}),
      portfolio_skills: items.map(({ name, is_visible }) => ({
        name: name.trim(),
        is_visible,
      })),
    };
  }
  window.portfolioSkills = {
    read,
    encode,
    current: defaults.map((item) => ({ ...item })),
  };
})();
