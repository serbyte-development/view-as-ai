// The pages and study phrases are present in origin HTML. This file only handles user actions.
const brief = document.querySelector("#brief-form");
if (brief) {
  const feedback = document.querySelector("#brief-feedback");
  brief.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(brief);
    const direction = brief.querySelector("#project-direction").selectedOptions[0].textContent;
    const closing = JSON.parse(document.querySelector("#brief-settings").textContent).closingNote;
    const lines = [
      "Alder & Form | Project outline",
      "",
      `Name: ${data.get("name") || "To be decided"}`,
      `Working title: ${data.get("title") || "To be decided"}`,
      `Direction: ${direction}`,
      "",
      "What the website should do:",
      String(data.get("notes") || "Room for your ideas."),
      "",
      `Reference: ${data.get("reference") || "To be added"}`,
    ];
    if (data.has("checklist"))
      lines.push(
        "",
        "Before a conversation:",
        "- Describe the audience",
        "- Gather existing content",
        "- Note the date that matters",
      );
    lines.push("", closing);
    const url = URL.createObjectURL(
      new Blob([`${lines.join("\n")}\n`], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "alder-and-form-project-outline.txt";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    feedback.replaceChildren(
      document.createTextNode("Your project outline is ready. "),
      document.querySelector("#brief-complete").content.cloneNode(true),
    );
  });
  brief.addEventListener("reset", () => {
    feedback.textContent = "Your worksheet is ready for a new idea.";
  });
  // Native submission stays disabled until the local-only handler is installed.
  brief.querySelector('[type="submit"]').disabled = false;
}

const search = document.querySelector("#site-search");
if (search) {
  search.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = String(new FormData(search).get("q") || "")
      .trim()
      .toLowerCase();
    const routes = [
      [/service|website|design|brand/, "/#services"],
      [/work|study|studies|portfolio/, "/#work"],
      [/about|process|principle|studio/, "/about/#principles"],
      [/question|faq|timing/, "/contact/#questions"],
      [/brief|project|contact|hello/, "/contact/#project-brief"],
    ];
    const match = query && routes.find(([pattern]) => pattern.test(query));
    if (match) window.location.assign(match[1]);
    else
      document.querySelector("#search-feedback").textContent =
        "Try services, work, process, questions, or a project brief.";
  });
}

for (const menu of document.querySelectorAll('[role="menu"]')) {
  menu.addEventListener("keydown", (event) => {
    const items = [...menu.querySelectorAll('[role="menuitem"]')];
    const index = items.indexOf(document.activeElement);
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % items.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (index - 1 + items.length) % items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    items.forEach((item, position) => {
      item.tabIndex = position === next ? 0 : -1;
    });
    items[next].focus();
  });
}
