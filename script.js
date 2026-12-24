// Puts the text from details.js onto the page.
const byId = (id) => document.getElementById(id);

function setText(id, value) {
  const el = byId(id);
  el.textContent = value || "";
  el.hidden = !value;
}

setText("name", biodata.name);
setText("intro", biodata.intro);
setText("about", biodata.about);
if (biodata.name) document.title = `${biodata.name}, marriage biodata`;

if (biodata.photo) {
  const img = byId("photo");
  img.src = biodata.photo;
  img.alt = `Photo of ${biodata.name}`;
  img.hidden = false;
  byId("photo-empty").style.display = "none";
}

for (const { title, menu, rows } of biodata.sections) {
  const filled = rows.filter(([, value]) => value);
  if (!filled.length) continue;

  const section = document.createElement("section");
  const heading = document.createElement("h2");
  heading.textContent = title || menu || "Details";
  const list = document.createElement("dl");
  const inner = document.createElement("div");
  section.className = "page";
  section.dataset.menu = menu || title || "Details";
  inner.className = "inner";
  const base = (title || menu || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-") || "page";
  let id = base;
  for (let n = 2; document.getElementById(id); n++) id = `${base}-${n}`;
  section.id = id;

  for (const [label, value] of filled) {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = label;
    detail.textContent = value;
    row.append(term, detail);
    list.append(row);
  }

  inner.append(heading, list);
  section.append(inner);
  byId("sections").append(section);
}

const { person, phone } = biodata.contact;
setText("person", person);
setText("phone", phone);
if (phone) {
  const digits = phone.replace(/\D/g, "");
  byId("call").href = `tel:+${digits}`;
  byId("whatsapp").href = `https://wa.me/${digits}`;
} else {
  byId("call").hidden = true;
  byId("whatsapp").hidden = true;
}
byId("contact").hidden = !person && !phone;

byId("save").addEventListener("click", () => window.print());

// Each part is its own page, picked by the #name at the end of the address.
const pages = [...document.querySelectorAll(".page")].filter((page) => !page.hidden);
const linkTo = (page, text) =>
  Object.assign(document.createElement("a"), { href: `#${page.id}`, textContent: text });

// The Ganesha letterhead and the corner designs go on every page.
const corners = byId("corners").content;
for (const page of pages) {
  const head = byId("letterhead").content.cloneNode(true);
  head.querySelector(".shloka").textContent = biodata.shloka || "";
  if (biodata.emblem) {
    const picture = Object.assign(document.createElement("img"), {
      className: "emblem",
      src: biodata.emblem,
      alt: "Shree Ganesha",
    });
    head.querySelector(".emblem").replaceWith(picture);
  }
  page.querySelector(".inner").prepend(head);
  page.append(corners.cloneNode(true));
}
byId("sheet").append(corners.cloneNode(true)); // the border used in the PDF

const menuLinks = pages.map((page) => linkTo(page, page.dataset.menu));
byId("menu").append(...menuLinks);

pages.forEach((page, i) => {
  const pager = document.createElement("p");
  pager.className = "pager";
  if (pages[i - 1]) pager.append(linkTo(pages[i - 1], "Back"));
  if (pages[i + 1]) pager.append(linkTo(pages[i + 1], "Next"));
  page.querySelector(".inner").append(pager);
});

function showPage() {
  const index = Math.max(0, menuLinks.findIndex((a) => a.hash === location.hash));
  pages.forEach((page, i) => page.classList.toggle("current", i === index));
  menuLinks.forEach((a, i) =>
    i === index ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")
  );
  window.scrollTo(0, 0);
}
addEventListener("hashchange", showPage);
addEventListener("load", () => window.scrollTo(0, 0));
showPage();
