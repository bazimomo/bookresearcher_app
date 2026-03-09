const form = document.getElementById("searchForm");
const input = document.getElementById("q");
const grid = document.getElementById("grid");
const statusEl = document.getElementById("status");
const clearBtn = document.getElementById("clearBtn");
const searchBtn = document.getElementById("searchBtn");
const maxResultsSelect = document.getElementById("maxResults");

const PLACEHOLDER_DESC =
  "No description available for this book. Try opening the external link for more details.";

function setStatus(message, variant) {
  statusEl.textContent = message || "";
  statusEl.classList.toggle("status--error", variant === "error");
  statusEl.classList.toggle("status--ok", variant === "ok");
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function truncate(text, maxChars) {
  const t = (text || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  if (t.length <= maxChars) return t;
  return `${t.slice(0, Math.max(0, maxChars - 1)).trim()}…`;
}

function normalizeBook(doc) {
  const authors = Array.isArray(doc.author_name)
    ? doc.author_name.join(", ")
    : "";
  const publishedDate =
    doc.first_publish_year || doc.publish_year?.[0] || "";

  const coverId = doc.cover_i;
  const image = coverId
    ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`
    : "";

  const workKey = doc.key || "";
  const infoLink = workKey ? `https://openlibrary.org${workKey}` : "";

  return {
    id: workKey || crypto.randomUUID?.() || String(Math.random()),
    workKey,
    title: doc.title || "Untitled",
    subtitle: doc.subtitle || "",
    authors: authors || "Unknown author",
    publishedDate: publishedDate || "Unknown date",
    publisher: Array.isArray(doc.publisher) ? doc.publisher[0] : "",
    pageCount: "",
    categories: Array.isArray(doc.subject) ? doc.subject : [],
    description:
      (typeof doc.first_sentence === "string"
        ? doc.first_sentence
        : doc.first_sentence?.[0]) || "",
    image,
    infoLink,
    previewLink: "",
  };
}

async function fetchWorkDescription(workKey, signal) {
  if (!workKey) return "";

  const url = new URL(`https://openlibrary.org${workKey}.json`);
  const res = await fetch(url.toString(), {
    signal,
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return "";

  const data = await res.json();
  const desc = data?.description;
  if (!desc) return "";

  if (typeof desc === "string") return desc;
  if (typeof desc === "object" && typeof desc.value === "string") {
    return desc.value;
  }
  return "";
}

async function enrichDescriptions(books, signal) {
  // Limit extra requests so we don't hammer the API
  const targets = books.filter((b) => !b.description && b.workKey).slice(0, 10);

  await Promise.all(
    targets.map(async (b) => {
      try {
        const fullDesc = await fetchWorkDescription(b.workKey, signal);
        if (fullDesc) {
          b.description = fullDesc;
        }
      } catch (err) {
        if (err?.name === "AbortError") {
          // Respect overall abort; just stop enriching this item
          return;
        }
        // Swallow per-item errors so one failure doesn't break the whole search
      }
    })
  );
}

function renderSkeletons(count) {
  grid.setAttribute("aria-busy", "true");
  grid.replaceChildren();

  for (let i = 0; i < count; i++) {
    const card = el("article", "card skeleton");
    const cover = el("div", "sk-cover");
    const right = el("div", "");
    right.append(
      el("div", "sk-line w1"),
      el("div", "sk-line w2"),
      el("div", "sk-line w3"),
      el("div", "sk-line w4")
    );
    card.append(cover, right);
    grid.append(card);
  }
}

function renderBooks(books) {
  grid.setAttribute("aria-busy", "false");
  grid.replaceChildren();

  if (!books.length) return;

  for (const b of books) {
    const card = el("article", "card");

    const cover = el("div", "cover");
    if (b.image) {
      const img = document.createElement("img");
      img.src = b.image;
      img.alt = `Cover for ${b.title}`;
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      cover.append(img);
    } else {
      cover.append(el("div", "cover__fallback", "No cover"));
    }

    const meta = el("div", "meta");
    const top = el("div", "meta__top");

    const titleWrap = el("div", "");
    const h = el("h3", "title", b.title);
    titleWrap.append(h);
    if (b.subtitle) titleWrap.append(el("div", "subtitle", b.subtitle));

    top.append(titleWrap);
    meta.append(top);

    const pills = el("div", "pillrow");
    pills.append(el("span", "pill", b.authors));
    pills.append(el("span", "pill", `Published: ${b.publishedDate}`));
    if (b.publisher) pills.append(el("span", "pill", b.publisher));
    if (b.pageCount) pills.append(el("span", "pill", `${b.pageCount} pages`));
    if (b.categories.length) pills.append(el("span", "pill", b.categories[0]));
    meta.append(pills);

    const descText = truncate(b.description || PLACEHOLDER_DESC, 220);
    meta.append(el("p", "desc", descText));

    const links = el("div", "links");
    if (b.infoLink) {
      const a = el("a", "link", "More info");
      a.href = b.infoLink;
      a.target = "_blank";
      a.rel = "noreferrer";
      links.append(a);
    }
    if (b.previewLink) {
      const a = el("a", "link", "Preview");
      a.href = b.previewLink;
      a.target = "_blank";
      a.rel = "noreferrer";
      links.append(a);
    }
    if (links.childElementCount) meta.append(links);

    card.append(cover, meta);
    grid.append(card);
  }
}

let lastController = null;
async function runSearch(rawQuery) {
  const query = String(rawQuery || "").trim();
  const maxResults = Number(maxResultsSelect.value || 20);

  if (!query) {
    setStatus("Type something to search.", "error");
    grid.replaceChildren();
    return;
  }

  if (lastController) lastController.abort();
  lastController = new AbortController();

  const startedAt = performance.now();
  setStatus(`Searching “${query}”…`);
  renderSkeletons(Math.min(12, maxResults));
  searchBtn.disabled = true;
  input.disabled = true;
  maxResultsSelect.disabled = true;

  try {
    const url = new URL("https://openlibrary.org/search.json");
    url.searchParams.set("q", query);
    url.searchParams.set("limit", String(maxResults));

    const res = await fetch(url.toString(), {
      signal: lastController.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`Request failed: ${res.status} ${res.statusText}`);
    }
    const data = await res.json();

    const docs = Array.isArray(data?.docs) ? data.docs : [];
    const books = docs.map(normalizeBook);

    // Try to fetch richer descriptions for some results (best-effort)
    await enrichDescriptions(books, lastController.signal);

    const elapsed = Math.max(0, performance.now() - startedAt);
    const pause = elapsed < 350 ? 350 - elapsed : 0;
    if (pause) await new Promise((r) => setTimeout(r, pause));

    if (!books.length) {
      setStatus("No results found. Try a different query.", "error");
      grid.replaceChildren();
      grid.setAttribute("aria-busy", "false");
      return;
    }

    setStatus(`Found ${books.length} book${books.length === 1 ? "" : "s"}.`, "ok");
    renderBooks(books);
  } catch (err) {
    if (err?.name === "AbortError") return;
    setStatus(err?.message || "Something went wrong while searching.", "error");
    grid.replaceChildren();
    grid.setAttribute("aria-busy", "false");
  } finally {
    searchBtn.disabled = false;
    input.disabled = false;
    maxResultsSelect.disabled = false;
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  runSearch(input.value);
});

clearBtn.addEventListener("click", () => {
  input.value = "";
  input.focus();
  setStatus("");
  grid.replaceChildren();
});

maxResultsSelect.addEventListener("change", () => {
  const q = input.value.trim();
  if (q) runSearch(q);
});

// Nice default for first load
setStatus("Search for a book to see results.");
