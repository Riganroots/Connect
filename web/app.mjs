import { firebaseConfig } from "./firebase-config.mjs";
import { connectFirebase } from "./firebase.mjs";
import { categories, dateLabel, demoPlans, openSpots, startDate, timeLabel, today } from "./model.mjs";

const view = document.querySelector("#view");
const notice = document.querySelector("#mode");
const status = document.querySelector("#status");
const account = document.querySelector("#account");
const signIn = document.querySelector("#signin");
const signInForm = document.querySelector("#signin-form");
const signInError = document.querySelector("#signin-error");
const demoKey = "connect-web-pilot-v1";
const demo = !firebaseConfig;
const demoId = "demo-member";
const photo = "https://raw.githubusercontent.com/Riganroots/Connect/b1d645d4f48ff3b3bfd4e80eaa4a5fb414d6f67a/app/src/main/res/drawable/connect_explore.webp";

let backend;
let user = demo ? { uid: demoId } : null;
let loading = !demo;
let appError = "";
let feedError = "";
let readNumber = 0;
let category = "";
let plans = [];
let joined = new Set();
let created = [];

const escape = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]));
const activityHash = id => "#activity/" + encodeURIComponent(id);
const meta = plan => [plan.date, plan.time, plan.location].filter(Boolean).map(escape).join(" · ");

function currentPage() {
  const hash = location.hash.slice(1);
  if (hash.startsWith("activity/")) {
    let id = "";
    try { id = decodeURIComponent(hash.slice(9)); } catch { /* Malformed shared link. */ }
    if (!id || id.includes("/") || id === "." || id === ".." || id.length > 200) return { page: "invalid" };
    return { page: "activity", id };
  }
  return { page: ["create", "mine"].includes(hash) ? hash : "discover" };
}

function loadDemo() {
  try {
    const saved = JSON.parse(localStorage.getItem(demoKey));
    joined = new Set(Array.isArray(saved?.joined) ? saved.joined : []);
    created = Array.isArray(saved?.created) ? saved.created : [];
  } catch { /* The preview still works with in-memory data. */ }
  plans = [
    ...demoPlans().map(plan => ({ ...plan, joinedCount: joined.has(plan.id) ? 2 : 1 })),
    ...created,
  ];
}

function saveDemo() {
  try {
    localStorage.setItem(demoKey, JSON.stringify({ joined: [...joined], created }));
  } catch {
    status.textContent = "This browser will keep your preview changes until you reload.";
  }
}

function cards(items, empty) {
  if (!items.length) return '<p class="empty">' + escape(empty) + "</p>";
  return '<ul class="plan-list">' + items.map(plan =>
    '<li><a class="plan-card" href="' + escape(activityHash(plan.id)) + '">' +
    '<span class="tag">' + escape(categories[plan.category] || "Activity") + '</span>' +
    '<strong>' + escape(plan.title) + '</strong><span class="plan-meta">' + meta(plan) + '</span>' +
    '<span class="arrow" aria-hidden="true">↗</span></a></li>'
  ).join("") + "</ul>";
}

function discoveryResults() {
  const results = document.querySelector("#results");
  if (!demo && !user) {
    results.innerHTML = '<div class="empty"><p>Sign in to see upcoming activities.</p>' +
      '<div class="actions"><button class="primary" type="button" data-signin>Sign in</button></div></div>';
    return;
  }
  const now = today();
  const upcoming = plans.filter(plan => (!category || plan.category === category) &&
    (!startDate(plan) || startDate(plan) >= now));
  upcoming.sort((a, b) => (startDate(a) || "9999").localeCompare(startDate(b) || "9999"));
  results.innerHTML = cards(upcoming, "No upcoming plans in this category.");
}

function discover() {
  const filters = demo || user ? '<div class="filters" role="group" aria-label="Activity categories">' +
    [["", "All"], ...Object.entries(categories)].map(([value, label]) =>
      '<button type="button" data-category="' + value + '" aria-pressed="' + (category === value) + '">' + label + '</button>'
    ).join("") + "</div>" : "";
  view.innerHTML = '<section class="hero" aria-labelledby="page-heading"><div class="hero-copy">' +
    '<h1 id="page-heading">Find your next plan in Kathmandu.</h1>' +
    '<p>Join a local hike, futsal game, or coffee meetup.</p></div>' +
    '<figure><img src="' + photo + '" alt="" fetchpriority="high"><figcaption>Trail photography · Poon Hill</figcaption></figure></section>' +
    '<h2 class="section-heading">Upcoming activities</h2>' + filters + '<div id="results" aria-live="polite"></div>';
  discoveryResults();
}

function detail(id) {
  const back = '<a class="back" href="#">← Discover activities</a>';
  if (!demo && !user) {
    view.innerHTML = back + '<h1>Open this activity</h1><p class="description">Sign in to see the plan.</p>' +
      '<button class="primary" type="button" data-signin>Sign in</button>';
    return;
  }
  const plan = plans.find(row => row.id === id);
  if (!plan) {
    view.innerHTML = back + '<h1>Activity unavailable</h1><p class="description">Check the link or browse upcoming plans.</p>';
    return;
  }
  const isHost = plan.organizerId === user?.uid;
  const isJoined = joined.has(id);
  const spots = openSpots(plan);
  const date = startDate(plan);
  const passed = date && date < today();
  const details = [
    ["When", [plan.date, plan.time].filter(Boolean).join(" · ") || "Ask the host"],
    ["Meeting point", plan.location || "Ask the host"],
    ["Cost per person", plan.pricePerPerson || "Ask the host"],
    ["Host", plan.organizerName || "Connect member"],
    ["Group", (plan.joinedCount ?? 1) + " joined" + (spots === null ? "" : " · " + spots + (spots === 1 ? " spot left" : " spots left"))],
  ];
  let join = "";
  if (isHost) join = "<p>You’re hosting this plan.</p>";
  else if (isJoined) join = '<button class="quiet" type="button" data-join="leave">Leave plan</button>';
  else if (passed || spots === 0) join = "<p>" + (passed ? "This activity has passed." : "This activity is full.") + "</p>";
  else join = '<button class="primary" type="button" data-join="join">' + (demo ? "Try joining" : "Join plan") + "</button>";
  const share = demo && isHost ? "" : '<button class="quiet" type="button" data-share>Copy activity link</button>';
  view.innerHTML = '<article class="detail">' + back + '<p>' + escape(categories[plan.category] || "Activity") + '</p>' +
    '<h1>' + escape(plan.title) + '</h1><dl class="summary">' +
    details.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + escape(value) + '</dd></div>').join("") +
    '</dl><h2>About the plan</h2><p class="description">' + escape(plan.description || "Ask the host for more details.") +
    '</p><div class="actions">' + join + share + '</div></article>';
}

function create() {
  if (!user) {
    view.innerHTML = '<h1>Create a plan</h1><p class="description">Sign in to host an activity.</p>' +
      '<button class="primary" type="button" data-signin>Sign in</button>';
    return;
  }
  view.innerHTML = '<section class="editor"><h1>Create a plan</h1><form id="plan-form">' +
    '<label>Activity title<input name="title" maxlength="200" placeholder="e.g. Saturday futsal in Baluwatar" required></label>' +
    '<label>Category<select name="category">' + Object.entries(categories).map(([value, label]) =>
      '<option value="' + value + '">' + label + '</option>').join("") +
    '</select></label><label>Meeting point<input name="location" maxlength="200" placeholder="Area or venue in Kathmandu Valley" required></label>' +
    '<div class="field-row"><label>Date<input type="date" name="date" min="' + today() + '" required></label>' +
    '<label>Time (Nepal time)<input type="time" name="time" required></label></div>' +
    '<div class="field-row"><label>Cost per person<input name="pricePerPerson" maxlength="80" placeholder="Free or e.g. NPR 300"></label>' +
    '<label>Spots for guests<input type="number" name="participantsNeeded" min="1" max="10000" value="4" required></label></div>' +
    '<label>About the plan<textarea name="description" maxlength="5000" required></textarea></label>' +
    '<p class="error" role="alert" id="create-error"></p><div class="actions"><button class="primary">' +
    (demo ? "Create sample plan" : "Publish plan") + '</button></div></form></section>';
}

function mine() {
  if (!user) {
    view.innerHTML = '<h1>My plans</h1><p class="description">Sign in to see plans you’ve joined or hosted.</p>' +
      '<button class="primary" type="button" data-signin>Sign in</button>';
    return;
  }
  view.innerHTML = '<h1>My plans</h1><h2 class="section-heading">Joined</h2>' +
    cards(plans.filter(plan => plan.organizerId !== user.uid && joined.has(plan.id)), "You haven’t joined any plans yet.") +
    '<h2 class="section-heading">Hosting</h2>' +
    cards(plans.filter(plan => plan.organizerId === user.uid), "You haven’t created any plans yet.");
}

function render() {
  const { page, id } = currentPage();
  document.querySelectorAll("[data-page]").forEach(link => {
    if (link.dataset.page === (page === "activity" ? "discover" : page)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  account.hidden = !backend;
  account.textContent = user ? "Sign out" : "Sign in";
  notice.hidden = !demo;
  notice.textContent = demo ? "Demo · Sample plans and changes stay in this browser." : "";
  view.setAttribute("aria-busy", String(loading));
  if (appError) view.innerHTML = "<h1>Connect is unavailable</h1><p class='description'>" + escape(appError) + "</p>";
  else if (loading) view.innerHTML = "<p>Loading Connect…</p>";
  else if (feedError) view.innerHTML = '<h1>Couldn’t load plans</h1><p class="description">Check your connection and try again.</p><button type="button" class="primary" data-retry>Retry</button>';
  else if (page === "activity") detail(id);
  else if (page === "create") create();
  else if (page === "mine") mine();
  else if (page === "invalid") view.innerHTML = '<h1>Invalid activity link</h1><a class="back" href="#">Browse activities</a>';
  else discover();
}

async function refresh() {
  const number = ++readNumber;
  if (!user || demo) return;
  const uid = user.uid;
  loading = true;
  feedError = "";
  render();
  try {
    const result = await backend.readFeed(uid, currentPage().id);
    if (number !== readNumber || uid !== user?.uid) return;
    ({ plans, joined } = result);
  } catch {
    if (number === readNumber) feedError = "Unable to load plans.";
  } finally {
    if (number === readNumber) {
      loading = false;
      render();
    }
  }
}

function openSignIn() {
  signInError.textContent = "";
  signIn.showModal();
}

async function changeMembership(button) {
  const { id } = currentPage();
  const uid = user?.uid;
  if (!id || !uid) return;
  const shouldJoin = button.dataset.join === "join";
  button.disabled = true;
  status.textContent = "";
  try {
    if (demo) {
      if (shouldJoin) joined.add(id);
      else joined.delete(id);
      plans = plans.map(plan => plan.id === id ? { ...plan, joinedCount: shouldJoin ? 2 : 1 } : plan);
      status.textContent = shouldJoin ? "Joined the sample plan." : "Left the sample plan.";
      saveDemo();
      render();
      document.querySelector("[data-join]")?.focus();
    } else {
      const joinedCount = await backend.setJoined(uid, id, shouldJoin);
      if (user?.uid !== uid) return;
      const onActivity = currentPage().id === id;
      if (onActivity) status.textContent = shouldJoin ? "You joined the plan." : "You left the plan.";
      if (shouldJoin) joined.add(id);
      else joined.delete(id);
      plans = plans.map(plan => plan.id === id ? { ...plan, joinedCount } : plan);
      if (currentPage().page !== "create") await refresh();
      if (onActivity && currentPage().id === id) document.querySelector("[data-join]")?.focus();
    }
  } catch (error) {
    if (currentPage().id === id && user?.uid === uid) {
      status.textContent = error.code ? "Couldn’t update your spot. Try again." : error.message;
    }
  } finally {
    button.disabled = false;
  }
}

view.addEventListener("click", async event => {
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  if (button.hasAttribute("data-signin")) openSignIn();
  else if (button.hasAttribute("data-retry")) await refresh();
  else if (button.hasAttribute("data-join")) await changeMembership(button);
  else if (button.hasAttribute("data-share")) {
    const url = location.href;
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = "Activity link copied.";
    } catch {
      status.replaceChildren(document.createTextNode("Copy this link "), Object.assign(document.createElement("input"), {
        value: url, readOnly: true, ariaLabel: "Activity link",
      }));
      const input = status.querySelector("input");
      input.focus();
      input.select();
    }
  } else if (button.hasAttribute("data-category")) {
    category = button.dataset.category;
    view.querySelectorAll("[data-category]").forEach(option => option.setAttribute("aria-pressed", String(option === button)));
    discoveryResults();
  }
});

view.addEventListener("submit", async event => {
  if (event.target.id !== "plan-form" || !user) return;
  event.preventDefault();
  const form = event.target;
  const values = new FormData(form);
  const field = name => String(values.get(name) ?? "").trim();
  const error = form.querySelector("#create-error");
  const date = field("date");
  if (!field("title") || !field("location") || !field("description") || date < today()) {
    error.textContent = "Enter a title, meeting point, description and a date from today onward.";
    return;
  }
  const details = {
    title: field("title"), category: field("category"), location: field("location"),
    date: dateLabel(date), time: timeLabel(field("time")), pricePerPerson: field("pricePerPerson") || "Free",
    participantsNeeded: Number(field("participantsNeeded")), description: field("description"),
  };
  const submit = form.querySelector("button");
  const creatingUser = user;
  submit.disabled = true;
  error.textContent = "";
  try {
    let id;
    if (demo) {
      id = "preview-" + (crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"));
      const plan = { ...details, id, organizerId: demoId, organizerName: "You (demo)", joinedCount: 1 };
      created.unshift(plan);
      plans.unshift(plan);
      saveDemo();
    } else {
      id = await backend.publish(creatingUser, details);
    }
    if (user?.uid === creatingUser.uid && currentPage().page === "create") location.hash = activityHash(id);
  } catch {
    error.textContent = "Couldn’t create the plan. Try again.";
  } finally {
    submit.disabled = false;
  }
});

account.addEventListener("click", async () => {
  if (!user) {
    openSignIn();
    return;
  }
  try { await backend.signOut(); } catch { status.textContent = "Couldn’t sign out. Try again."; }
});

signInForm.addEventListener("submit", async event => {
  event.preventDefault();
  const values = new FormData(signInForm);
  const button = signInForm.querySelector('button[type="submit"]');
  button.disabled = true;
  signInError.textContent = "";
  try {
    await backend.signIn(String(values.get("email")).trim(), String(values.get("password")));
    signIn.close();
  } catch (error) {
    signInError.textContent = error.code === "auth/network-request-failed" ?
      "Check your connection and try again." : "Couldn’t sign in. Check your email and password.";
  } finally { button.disabled = false; }
});
document.querySelector("#dismiss-signin").addEventListener("click", () => signIn.close());
signIn.addEventListener("close", () => signInForm.reset());

window.addEventListener("hashchange", () => {
  if (location.hash === "#main") return;
  status.textContent = "";
  if (!demo && user && currentPage().page === "activity") refresh();
  else render();
  document.querySelector("main").focus();
  window.scrollTo(0, 0);
});

if (demo) {
  loadDemo();
  render();
} else {
  try {
    backend = await connectFirebase(firebaseConfig);
    backend.watchUser(nextUser => {
      ++readNumber;
      user = nextUser;
      plans = [];
      joined = new Set();
      status.textContent = "";
      feedError = "";
      loading = false;
      if (user) refresh();
      else render();
    });
  } catch {
    loading = false;
    appError = "Couldn’t connect to the activity service. Reload to try again.";
    render();
  }
}
