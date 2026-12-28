window.addEventListener(
  "message",
  async (event) => {
    if (
      event.source !== parent ||
      typeof event.data !== "string" ||
      event.data.length > 16000
    )
      return;
    try {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        maxTextSize: 16000,
        htmlLabels: false,
        flowchart: { htmlLabels: false },
      });
      const { svg } = await mermaid.render("diagram", event.data);
      parent.postMessage({ svg }, "*");
    } catch {
      parent.postMessage({ error: true }, "*");
    }
  },
  { once: true },
);
