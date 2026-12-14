/* Shared connection and safe content helpers for the portfolio and settings. */
(() => {
  const client =
    window.supabase?.createClient(
      "https://ahocghrgdrwollilrzqe.supabase.co",
      "sb_publishable_yJ-BqKokipJzQZjpNA-Wuw_2QWmTWHQ",
    ) || null;
  const url = (value) => {
    try {
      const parsed = new URL(value);
      return ["https:", "http:"].includes(parsed.protocol) ? parsed.href : "";
    } catch {
      return "";
    }
  };
  const text = (value = "") => {
    const template = document.createElement("template");
    template.innerHTML = value || "";
    template.content
      .querySelectorAll("script,style")
      .forEach((node) => node.remove());
    return template.content.textContent.trim();
  };
  const element = (tag, content, className) => {
    const node = document.createElement(tag);
    if (content != null) node.textContent = content;
    if (className) node.className = className;
    return node;
  };
  window.portfolioCMS = { client, url, text, element };
})();
