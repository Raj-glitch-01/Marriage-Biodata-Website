// The admin page. Sign in, change the details, save them to Firebase.
const SESSION_KEY = "biodata-session";

const byId = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

let data = structuredClone(biodata);
let version = null;     // when the saved record last changed
let refreshToken = ""; // proves who is signed in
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
  const photo = data.photo;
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
  let quality = 0.85;
  let picture = canvas.toDataURL("image/jpeg", quality);
  // One database record holds up to 1 MB, so keep the photo well under that.
  while (picture.length > 600000 && quality > 0.4) picture = canvas.toDataURL("image/jpeg", (quality -= 0.1));
  return picture;
}

// ----- Signing in -----

const reasons = {
  INVALID_LOGIN_CREDENTIALS: "Wrong email or password.",
  INVALID_PASSWORD: "Wrong email or password.",
  EMAIL_NOT_FOUND: "Wrong email or password.",
  TOO_MANY_ATTEMPTS_TRY_LATER: "Too many tries. Wait a few minutes.",
  USER_DISABLED: "This account is turned off.",
};

async function ask(url, options) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (response.ok) return body;
  const code = String(body.error?.message || "").split(" ")[0];
  const error = new Error(reasons[code] || `Something went wrong (error ${response.status}).`);
  error.status = response.status;
  error.kind = body.error?.status;
  throw error;
}

async function signIn(email, password) {
  const body = await ask(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(backend.apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
  return body.refreshToken;
}

// A sign-in pass lasts an hour, so fetch a new one each time it is needed.
async function freshPass() {
  const body = await ask(
    `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(backend.apiKey)}`,
    { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }) });
  return body.id_token;
}

function keepSession(longTerm) {
  try {
    sessionStorage.setItem(SESSION_KEY, refreshToken);
    if (longTerm) localStorage.setItem(SESSION_KEY, refreshToken);
    else localStorage.removeItem(SESSION_KEY);
  } catch { /* storage is turned off */ }
}

function show(part) {
  for (const id of ["setup", "login", "editor"]) byId(id).hidden = id !== part;
}

async function openEditor() {
  say("Loading…");
  const saved = await readSaved();
  data = saved ? saved.details : structuredClone(biodata);
  version = saved ? saved.version : null;
  changed = false;
  render();
  show("editor");
  say("");
}

async function publish() {
  byId("publish").disabled = true;
  say("Saving…");
  try {
    const pass = await freshPass();
    // Only write if nobody else has saved since this page loaded.
    const only = version
      ? `currentDocument.updateTime=${encodeURIComponent(version)}`
      : "currentDocument.exists=false";
    const record = await ask(`${recordUrl()}?${only}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${pass}` },
      body: JSON.stringify({ fields: { json: { stringValue: JSON.stringify(data) } } }),
    });
    version = record.updateTime;
    changed = false;
    say("Saved. Reload the biodata page to see it.");
  } catch (error) {
    if (error.status === 403) say("This account is not allowed to save. Check the user ID in the security rules.");
    else if (error.status === 409 || error.kind === "FAILED_PRECONDITION")
      say("Not saved: the details changed on another device. Reload this page and try again.");
    else say(error instanceof TypeError ? "Could not connect. Check your internet." : error.message);
  } finally {
    byId("publish").disabled = false;
  }
}

byId("login").addEventListener("submit", async (event) => {
  event.preventDefault();
  say("Signing in…");
  try {
    refreshToken = await signIn(byId("email").value.trim(), byId("password").value);
    byId("password").value = "";
    keepSession(byId("remember").checked);
    await openEditor();
  } catch (error) {
    say(error instanceof TypeError ? "Could not connect. Check your internet." : error.message);
  }
});
byId("sign-out").addEventListener("click", () => {
  if (changed && !confirm("Sign out without saving your changes?")) return;
  try {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
  } catch { /* storage is turned off */ }
  changed = false;
  location.reload();
});
byId("photo-file").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    data.photo = await shrink(file);
    touch();
    render();
  } catch {
    say("That picture could not be opened. Try a JPG or PNG.");
  }
});
byId("photo-remove").addEventListener("click", () => {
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
addEventListener("beforeunload", (event) => { if (changed) event.preventDefault(); });

async function start() {
  if (!connected()) return show("setup");
  try {
    refreshToken = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY) || "";
  } catch { /* storage is turned off */ }
  if (!refreshToken) return show("login");
  try {
    await freshPass();
    await openEditor();
  } catch (error) {
    show("login");
    say(error instanceof TypeError ? "Could not connect. Check your internet." : "Please sign in again.");
  }
}
start();
