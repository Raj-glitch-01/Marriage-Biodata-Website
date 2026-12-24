// The edit page. It changes a copy of the details, then saves them as details.js.

// Where "Save to website" writes to. On GitHub Pages this is worked out from the address.
const pagesUser = location.hostname.endsWith(".github.io") && location.hostname.split(".")[0];
const OWNER = pagesUser || "Raj-glitch-01";
const REPO = (pagesUser && location.pathname.split("/")[1]) || "Marriage-Biodata-Website";
const BRANCH = "main";
const TOKEN_KEY = "biodata-token";

const byId = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

let data = structuredClone(biodata);
let saved = JSON.stringify(data); // what the website had when we last looked
let newPhoto = "";                // a freshly chosen photo, as a data: address
let changed = false;

const say = (message) => { byId("status").textContent = message; };
const touch = () => { changed = true; say(""); };

// A labelled text box tied to one value in the details.
function field(label, object, key, multiline = false) {
  const input = make(multiline ? "textarea" : "input", { value: object[key] || "" });
  if (multiline) input.rows = 3;
  input.addEventListener("input", () => { object[key] = input.value; touch(); });
  return make("label", {}, label, input);
}

const button = (text, onClick, className = "small") => {
  const el = make("button", { type: "button", className, textContent: text });
  el.addEventListener("click", onClick);
  return el;
};

function pageCard(section, index) {
  const rows = section.rows.map((row, i) => {
    const cells = [["Label", 0], ["Detail", 1]].map(([name, column]) => {
      const input = make("input", { value: row[column], placeholder: name, ariaLabel: name });
      input.addEventListener("input", () => { row[column] = input.value; touch(); });
      return input;
    });
    const remove = button("✕", () => { section.rows.splice(i, 1); touch(); render(); });
    remove.ariaLabel = `Delete ${row[0] || "this line"}`;
    return make("div", { className: "row" }, ...cells, remove);
  });

  const move = (step) => {
    data.sections.splice(index, 1);
    data.sections.splice(index + step, 0, section);
    touch();
    render();
  };
  const tools = make("div", { className: "tools" });
  if (index > 0) tools.append(button("Move up", () => move(-1)));
  if (index < data.sections.length - 1) tools.append(button("Move down", () => move(1)));
  tools.append(button("Delete page", () => {
    if (!confirm(`Delete the page "${section.title || "without a name"}"?`)) return;
    data.sections.splice(index, 1);
    touch();
    render();
  }));

  return make("section", {},
    make("h2", { textContent: section.title || "New page" }),
    field("Page heading", section, "title"),
    field("Short name for the menu", section, "menu"),
    ...rows,
    button("+ Add a line", () => { section.rows.push(["", ""]); touch(); render(); }),
    tools);
}

function render() {
  byId("top-fields").replaceChildren(
    field("Full name", data, "name"),
    field("Line under the name", data, "intro"),
    field("About", data, "about", true),
    field("Shloka at the top", data, "shloka"));
  byId("contact-fields").replaceChildren(
    field("Contact person", data.contact, "person"),
    field("Phone, with country code", data.contact, "phone"));
  byId("page-list").replaceChildren(...data.sections.map(pageCard));

  const preview = byId("photo-preview");
  const photo = newPhoto || data.photo;
  preview.hidden = !photo;
  if (photo) preview.src = photo;
  byId("photo-remove").hidden = !photo;
}

// Shrinks the photo. Redrawing it also drops hidden data such as where it was taken.
async function shrink(file) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(image.width, image.height));
  const canvas = make("canvas", { width: image.width * scale, height: image.height * scale });
  const pen = canvas.getContext("2d");
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

// ----- details.js in and out -----

const toFile = (details) =>
  "// Change these details with edit.html, or by hand between the quotes.\n" +
  '// Keep the double quotes and commas as they are. Use "" to hide a line.\n' +
  `const biodata = ${JSON.stringify(details, null, 2)};\n`;

function fromFile(text) {
  const start = text.indexOf("const biodata =");
  return JSON.parse(text.slice(text.indexOf("{", start), text.lastIndexOf("}") + 1));
}

const encode = (text) =>
  btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(""));
const decode = (base64) =>
  new TextDecoder().decode(Uint8Array.from(atob(base64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

// ----- GitHub -----

async function github(path, token, body) {
  const url = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`;
  const response = await fetch(body ? url : `${url}?ref=${BRANCH}`, {
    method: body ? "PUT" : "GET",
    cache: "no-store",
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}` },
    body: body && JSON.stringify({ ...body, branch: BRANCH }),
  });
  if (response.ok) return response.json();
  if (response.status === 404 && !body) return null; // the file is not there yet
  const reasons = {
    401: "GitHub did not accept the token. Check it or make a new one.",
    403: "This token cannot write here. Give it Contents: Read and write.",
    404: "This token cannot write here. Check that it includes this repository.",
    409: "The website changed while you were saving. Reload this page and try again.",
  };
  throw new Error(reasons[response.status] || `GitHub answered with error ${response.status}.`);
}

async function publish() {
  const token = byId("token").value.trim();
  if (!token) return say("Paste your GitHub token first.");
  byId("publish").disabled = true;
  say("Saving…");
  try {
    const current = await github("details.js", token);
    if (current && JSON.stringify(fromFile(decode(current.content))) !== saved &&
        !confirm("The saved details differ from the ones you opened. Replace them with yours?")) {
      return say("Not saved. Reload this page to get the latest details.");
    }
    if (newPhoto) {
      const old = await github("photo.jpg", token);
      await github("photo.jpg", token, { message: "Update photo", content: newPhoto.split(",")[1], sha: old?.sha });
      data.photo = `photo.jpg?v=${Date.now()}`; // the number makes phones load the new one
    }
    await github("details.js", token, { message: "Update biodata details", content: encode(toFile(data)), sha: current?.sha });
    saved = JSON.stringify(data);
    newPhoto = "";
    changed = false;
    try {
      if (byId("remember").checked) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch { /* storage is turned off */ }
    render();
    say("Saved. The website updates in a minute or two.");
  } catch (error) {
    say(error instanceof TypeError ? "Could not reach GitHub. Check your internet." : error.message);
  } finally {
    byId("publish").disabled = false;
  }
}

function download(name, href) {
  make("a", { href, download: name }).click();
}

function downloadFiles() {
  if (newPhoto) {
    data.photo = "photo.jpg";
    download("photo.jpg", newPhoto);
  }
  download("details.js", `data:text/javascript;charset=utf-8,${encodeURIComponent(toFile(data))}`);
  changed = false;
  say("Downloaded. On GitHub choose Add file, then Upload files.");
}

byId("photo-file").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    newPhoto = await shrink(file);
    touch();
    render();
  } catch {
    say("That picture could not be opened. Try a JPG or PNG.");
  }
});
byId("photo-remove").addEventListener("click", () => {
  newPhoto = "";
  data.photo = "";
  byId("photo-file").value = "";
  touch();
  render();
});
byId("add-page").addEventListener("click", () => {
  data.sections.push({ title: "", menu: "", rows: [["", ""]] });
  touch();
  render();
  byId("page-list").lastElementChild.scrollIntoView();
});
byId("publish").addEventListener("click", publish);
byId("download").addEventListener("click", downloadFiles);
byId("forget").addEventListener("click", () => {
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage is turned off */ }
  byId("token").value = "";
  byId("remember").checked = false;
  say("Token removed from this phone.");
});
addEventListener("beforeunload", (event) => { if (changed) event.preventDefault(); });

// If the token was remembered, start from the newest saved details.
async function start() {
  let token = "";
  try { token = localStorage.getItem(TOKEN_KEY) || ""; } catch { /* storage is turned off */ }
  byId("token").value = token;
  byId("remember").checked = Boolean(token);
  render();
  if (!token) return;
  try {
    const current = await github("details.js", token);
    if (current && !changed) {
      data = fromFile(decode(current.content));
      saved = JSON.stringify(data);
      render();
    }
  } catch (error) {
    say(error.message);
  }
}
start();
