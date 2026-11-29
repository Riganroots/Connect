import { firebaseConfig } from "./firebase-config.mjs";
import { connectFirebase } from "./firebase.mjs";
import { categories, dateLabel, demoPlans, matchesDiscovery, openSpots, planProvince, provinces, startDate, timeLabel, today } from "./model.mjs";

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
let province = "";
let query = "";
let plans = [];
let joined = new Set();
let blockedIds = new Set();
let created = [];
let demoThreads = new Map();
let chat = null;

const messageTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kathmandu", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
});

const escape = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]));
const activityHash = id => "#activity/" + encodeURIComponent(id);
const when = plan => [plan.date, plan.time].filter(Boolean).map(escape).join(" · ");
const provinceOptions = selected => Object.keys(provinces).map(name =>
  '<option value="' + name + '"' + (name === selected ? " selected" : "") + ">" + name + "</option>"
).join("");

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
    demoThreads = new Map(Array.isArray(saved?.messages) ? saved.messages : []);
  } catch { /* The preview still works with in-memory data. */ }
  plans = [
    ...demoPlans().map(plan => ({ ...plan, joinedCount: joined.has(plan.id) ? 2 : 1 })),
    ...created,
  ];
}

function saveDemo() {
  try {
    localStorage.setItem(demoKey, JSON.stringify({ joined: [...joined], created, messages: [...demoThreads] }));
  } catch {
    status.textContent = "This browser will keep your preview changes until you reload.";
  }
}

function cards(items, empty) {
  if (!items.length) return '<p class="empty">' + escape(empty) + "</p>";
  return '<ul class="plan-list">' + items.map(plan => {
    const region = planProvince(plan);
    const spots = openSpots(plan);
    const availability = spots === null ? "" : spots ? spots + (spots === 1 ? " spot left" : " spots left") : "Full";
    const categoryClass = Object.hasOwn(categories, plan.category) ? plan.category.toLowerCase() : "";
    return '<li><a class="plan-card" href="' + escape(activityHash(plan.id)) + '">' +
      '<span class="card-labels"><span class="tag ' + categoryClass + '">' + escape(categories[plan.category] || "Activity") +
      '</span>' + (region ? '<span class="region">' + escape(region) + '</span>' : "") + '</span>' +
      '<strong>' + escape(plan.title) + '</strong><span class="plan-meta">' + escape(plan.location || "Ask the host") +
      '</span><span class="plan-meta card-time">' + when(plan) + '</span><span class="card-footer">' +
      '<span>' + escape(plan.pricePerPerson || "Ask the host") + '</span><span>' + availability + '</span></span></a></li>';
  }).join("") + "</ul>";
}

function discoveryResults() {
  const results = document.querySelector("#results");
  if (!demo && !user) {
    results.innerHTML = '<div class="empty"><p>Sign in to see upcoming activities.</p>' +
      '<div class="actions"><button class="primary" type="button" data-signin>Sign in</button></div></div>';
    return;
  }
  const now = today();
  const upcoming = plans.filter(plan => (!startDate(plan) || startDate(plan) >= now) &&
    matchesDiscovery(plan, { province, category, query }));
  upcoming.sort((a, b) => (startDate(a) || "9999").localeCompare(startDate(b) || "9999"));
  document.querySelector("#result-count").textContent = upcoming.length + (upcoming.length === 1 ? " plan" : " plans");
  results.innerHTML = cards(upcoming, "No plans match your filters. Try a different search or province.");
}

function discover() {
  const filters = demo || user ? '<div class="filter-panel"><div class="search-row">' +
    '<label for="discovery-search">Search activities<input id="discovery-search" type="search" placeholder="Try Pokhara or futsal" value="' + escape(query) + '"></label>' +
    '<label for="discovery-province">Province<select id="discovery-province"><option value="">All Nepal</option>' +
    provinceOptions(province) + '</select></label></div><div class="filters" role="group" aria-label="Activity categories">' +
    [["", "All"], ...Object.entries(categories)].map(([value, label]) =>
      '<button type="button" data-category="' + value + '" aria-pressed="' + (category === value) + '">' + label + '</button>'
    ).join("") + "</div></div>" : "";
  view.innerHTML = '<section class="hero" aria-labelledby="page-heading"><div class="hero-copy">' +
    '<h1 id="page-heading">Make plans across Nepal.</h1>' +
    '<p>Find a game, a hike or a meetup. Join a local group or start one of your own.</p>' +
    '<button class="hero-action" type="button" data-browse>Explore activities</button></div>' +
    '<figure><img src="' + photo + '" alt="" fetchpriority="high"><figcaption>Poon Hill, Gandaki</figcaption></figure></section>' +
    '<section class="discovery" aria-labelledby="upcoming"><div class="section-title">' +
    '<h2 id="upcoming" tabindex="-1">Upcoming activities</h2><span id="result-count" role="status"></span></div>' +
    filters + '<div id="results"></div></section>';
  discoveryResults();
}

function detail(id) {
  const back = '<a class="back" href="#">Back to Discover</a>';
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
  const canChat = isHost || isJoined;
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
  view.innerHTML = '<article class="detail">' + back + '<p class="detail-category">' +
    escape([categories[plan.category] || "Activity", planProvince(plan)].filter(Boolean).join(" · ")) + '</p>' +
    '<h1>' + escape(plan.title) + '</h1><dl class="summary">' +
    details.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + escape(value) + '</dd></div>').join("") +
    '</dl><h2>About the plan</h2><p class="description">' + escape(plan.description || "Ask the host for more details.") +
    '</p><div class="actions">' + join +
    (canChat ? '<button class="primary" type="button" data-open-chat>Open activity chat</button>' : "") +
    share + '</div>' + chatSection(canChat) + '</article>';
  if (canChat) openThread(plan);
}

function chatSection(canChat) {
  const locked = "<p>Join this plan to message the host and other participants.</p>";
  const thread = '<div class="chat-thread" id="chat-thread"></div>' +
    '<form id="chat-form"><label for="chat-message">Your message</label>' +
    '<textarea id="chat-message" name="message" rows="2" maxlength="1000" required></textarea>' +
    '<div class="actions"><button class="primary" type="submit">Send message</button></div>' +
    '<p id="chat-error" class="error" role="alert"></p></form>';
  return '<section class="activity-chat" aria-labelledby="chat-heading"><h2 id="chat-heading" tabindex="-1">Activity chat</h2>' +
    (canChat ? thread : locked) + "</section>";
}

function closeThread() {
  chat?.unsubscribe?.();
  chat = null;
}

function showMessages() {
  const thread = document.querySelector("#chat-thread");
  if (!chat || !thread) return;
  if (chat.error) {
    thread.innerHTML = '<p role="status">Couldn’t load messages.</p><button class="quiet" type="button" data-chat-retry>Retry chat</button>';
    return;
  }
  const messages = chat.messages.filter(message => message.text && !blockedIds.has(message.senderId));
  if (!messages.length) {
    thread.innerHTML = '<p role="status">' + (chat.loading ? "Loading messages…" : "No messages yet. Say hello!") + "</p>";
    return;
  }
  const pinned = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 40;
  thread.innerHTML = '<ol aria-label="Messages">' + messages.map(message => {
    const mine = message.senderId === chat.uid;
    const date = Number.isFinite(message.timestamp) ? messageTime.format(message.timestamp) : "";
    return '<li class="message' + (mine ? " own-message" : "") + '"><div><strong>' +
      escape(mine ? "You" : message.senderName || "Connect Member") + '</strong>' +
      (date ? '<span>' + escape(date) + '</span>' : "") + '</div><p>' + escape(message.text) + '</p></li>';
  }).join("") + "</ol>";
  if (pinned) thread.scrollTop = thread.scrollHeight;
}

function openThread(plan) {
  if (chat?.id === plan.id && chat.uid === user.uid) {
    showMessages();
    return;
  }
  closeThread();
  const thread = { id: plan.id, uid: user.uid, messages: [], loading: !demo };
  chat = thread;
  if (demo) {
    thread.messages = [
      ...(plan.organizerId === demoId ? [] : [{ senderId: plan.organizerId, senderName: plan.organizerName,
        text: "Welcome! If you have a question about the plan or meeting point, ask here." }]),
      ...(demoThreads.get(plan.id) ?? []),
    ];
  } else {
    thread.unsubscribe = backend.watchMessages(plan.id, messages => {
      if (chat !== thread) return;
      thread.messages = messages;
      thread.loading = false;
      showMessages();
    }, () => {
      if (chat !== thread) return;
      thread.error = true;
      showMessages();
    });
  }
  showMessages();
}

async function sendChat(form) {
  const thread = chat;
  const text = form.elements.message.value.trim();
  if (!thread || !user || thread.uid !== user.uid) return;
  const button = form.querySelector("button[type=submit]");
  const error = form.querySelector("#chat-error");
  if (button.disabled) return;
  if (!text || text.length > 1000) {
    error.textContent = "Enter a message between 1 and 1,000 characters.";
    return;
  }
  button.disabled = true;
  error.textContent = "";
  try {
    if (demo) {
      const message = { senderId: thread.uid, text, timestamp: Date.now() };
      demoThreads.set(thread.id, [...(demoThreads.get(thread.id) ?? []), message].slice(-200));
      thread.messages = [...thread.messages, message].slice(-200);
      saveDemo();
      showMessages();
    } else {
      await backend.sendMessage(user, thread.id, text);
    }
    if (chat === thread && form.isConnected) {
      if (form.elements.message.value.trim() === text) form.reset();
      form.elements.message.focus();
    }
  } catch {
    error.textContent = "Couldn’t send your message. Check your connection and try again.";
  } finally {
    button.disabled = false;
  }
}

function create() {
  if (!user) {
    view.innerHTML = '<h1>Create a plan</h1><p class="description">Sign in to host an activity.</p>' +
      '<button class="primary" type="button" data-signin>Sign in</button>';
    return;
  }
  view.innerHTML = '<section class="editor"><h1>Create a plan</h1><form id="plan-form">' +
    '<label>Activity title<input name="title" maxlength="200" placeholder="e.g. Saturday futsal" required></label>' +
    '<label>Category<select name="category">' + Object.entries(categories).map(([value, label]) =>
      '<option value="' + value + '">' + label + '</option>').join("") +
    '</select></label><div class="field-row"><label>Province<select name="province" required><option value="">Select a province</option>' +
    provinceOptions(province) + '</select></label><label>Meeting point<input name="location" maxlength="180" placeholder="Venue and city or district" required></label></div>' +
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
  const activity = page === "activity" && plans.find(plan => plan.id === id);
  if (chat && (loading || feedError || !activity || !user || user.uid !== chat.uid ||
      !(activity.organizerId === user.uid || joined.has(id)))) closeThread();
  document.querySelectorAll("[data-page]").forEach(link => {
    if (link.dataset.page === (page === "activity" ? "discover" : page)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  account.hidden = !backend;
  account.textContent = user ? "Sign out" : "Sign in";
  notice.hidden = !demo;
  notice.textContent = demo ? "Demo · Sample activities. Changes stay in this browser." : "";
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
    ({ plans, joined, blockedIds } = result);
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
  else if (button.hasAttribute("data-open-chat")) document.querySelector("#chat-message")?.focus();
  else if (button.hasAttribute("data-chat-retry")) {
    closeThread();
    render();
  }
  else if (button.hasAttribute("data-browse")) document.querySelector("#upcoming").focus();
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

view.addEventListener("input", event => {
  if (event.target.id !== "discovery-search") return;
  query = event.target.value;
  discoveryResults();
});

view.addEventListener("change", event => {
  if (event.target.id !== "discovery-province") return;
  province = event.target.value;
  discoveryResults();
});

view.addEventListener("submit", async event => {
  if (event.target.id === "chat-form") {
    event.preventDefault();
    await sendChat(event.target);
    return;
  }
  if (event.target.id !== "plan-form" || !user) return;
  event.preventDefault();
  const form = event.target;
  const values = new FormData(form);
  const field = name => String(values.get(name) ?? "").trim();
  const error = form.querySelector("#create-error");
  const date = field("date");
  const selectedProvince = field("province");
  if (!field("title") || !field("location") || !field("description") || !Object.hasOwn(provinces, selectedProvince) || date < today()) {
    error.textContent = "Enter a title, province, meeting point, description and a date from today onward.";
    return;
  }
  const details = {
    title: field("title"), category: field("category"), location: field("location") + ", " + selectedProvince,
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
      blockedIds = new Set();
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
