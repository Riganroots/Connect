export const categories = {
  Play: "Sports",
  Explore: "Outdoors",
  Meet: "Social",
  Learn: "Learning",
  Experience: "Local experiences",
};

export const provinces = {
  Koshi: ["Biratnagar", "Dharan", "Itahari", "Ilam", "Damak", "Birtamod", "Dhankuta", "Jhapa", "Sunsari", "Solukhumbu"],
  Madhesh: ["Janakpur", "Janakpurdham", "Birgunj", "Birganj", "Rajbiraj", "Jaleshwar", "Lahan", "Sarlahi", "Bara", "Parsa"],
  Bagmati: ["Kathmandu", "KTM", "Lalitpur", "Patan", "Bhaktapur", "Hetauda", "Chitwan", "Bharatpur", "Dhulikhel", "Nagarkot", "Kavre", "Rasuwa", "Sindhupalchok", "Nuwakot"],
  Gandaki: ["Pokhara", "Kaski", "Bandipur", "Tanahun", "Baglung", "Beni", "Gorkha", "Manang", "Mustang", "Lamjung", "Syangja"],
  Lumbini: ["Butwal", "Bhairahawa", "Siddharthanagar", "Nepalgunj", "Nepalganj", "Tansen", "Palpa", "Dang", "Ghorahi", "Tulsipur", "Rupandehi", "Banke", "Bardiya"],
  Karnali: ["Surkhet", "Birendranagar", "Jumla", "Dolpa", "Dunai", "Mugu", "Rara", "Dailekh", "Humla", "Salyan"],
  Sudurpashchim: ["Sudurpaschim", "Dhangadhi", "Dhangadi", "Mahendranagar", "Bhimdatta", "Kailali", "Kanchanpur", "Dadeldhura", "Achham", "Baitadi", "Doti"],
};

export function planProvince(plan) {
  if (Object.hasOwn(provinces, plan.province)) return plan.province;
  const parts = String(plan.location ?? "").split(",").map(part => part.trim().toLowerCase());
  const explicit = parts.at(-1)?.replace(/ province$/, "");
  for (const name of Object.keys(provinces)) {
    if (explicit === name.toLowerCase() || (name === "Sudurpashchim" && explicit === "sudurpaschim")) return name;
  }
  const words = parts.join(" ").split(/[^a-z]+/);
  return Object.keys(provinces).find(name => provinces[name].some(place => words.includes(place.toLowerCase()))) ?? "";
}

export function matchesDiscovery(plan, { province, category, query }) {
  const region = planProvince(plan);
  if ((province && region !== province) || (category && plan.category !== category)) return false;
  const searchable = [plan.title, plan.location, region, categories[plan.category], plan.description].join(" ").toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(word => searchable.includes(word));
}

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kathmandu", year: "numeric", month: "2-digit", day: "2-digit",
});
const labelFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric",
});

export function today() {
  const fields = Object.fromEntries(dayFormat.formatToParts().map(part => [part.type, part.value]));
  return [fields.year, fields.month, fields.day].join("-");
}

export function dateLabel(iso) {
  const [weekday, date] = labelFormat.format(new Date(iso + "T00:00:00Z")).split(", ");
  return weekday + ", " + date.replace("Sept", "Sep");
}

export function timeLabel(value) {
  if (!value) return "";
  const [hours, minutes] = value.split(":").map(Number);
  return (hours % 12 || 12) + ":" + String(minutes).padStart(2, "0") + (hours < 12 ? " AM" : " PM");
}

export function startDate(plan) {
  const value = String(plan.date ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const match = /^(?:\w{3},\s*)?(\d{1,2}) ([A-Za-z]{3,4}) (\d{4})$/.exec(value);
  if (!match) return "";
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const month = months.indexOf(match[2].slice(0, 3).toLowerCase()) + 1;
  if (!month) return "";
  return [match[3], String(month).padStart(2, "0"), match[1].padStart(2, "0")].join("-");
}

export function openSpots(plan) {
  if (!Number.isInteger(plan.participantsNeeded) || plan.participantsNeeded < 1) return null;
  return Math.max(0, plan.participantsNeeded + 1 - (plan.joinedCount ?? 1));
}

const demoDetails = [
  ["shivapuri", "Morning hike in Shivapuri", "Explore", "Budhanilkantha, Kathmandu", "06:45",
    "Free · park entry separate", 8, "Meet at the park entrance for a steady morning walk. Bring water and shoes with grip."],
  ["futsal", "Casual futsal in Baluwatar", "Play", "Baluwatar, Kathmandu", "17:00",
    "NPR 300 per person", 9, "A friendly one-hour game. All levels are welcome. Bring indoor shoes and a water bottle."],
  ["coffee", "Coffee and conversation", "Meet", "Jhamsikhel, Lalitpur", "10:30",
    "Buy your own coffee", 5, "Meet a few people over coffee. The group is small so everyone gets a chance to talk."],
  ["pokhara-photo", "Lakeside photo walk", "Explore", "Lakeside, Pokhara", "07:00",
    "Free", 7, "Bring a camera or phone for an easy walk and a few photo stops beside Phewa Lake."],
  ["dharan-run", "Easy-paced group run", "Play", "Dharan", "06:30",
    "Free", 9, "Join a relaxed group run with a coffee stop afterwards. Beginners are welcome."],
  ["janakpur-walk", "Old town heritage walk", "Experience", "Janaki Mandir area, Janakpur", "08:00",
    "Free", 8, "Walk through the old town together and leave time for tea and conversation."],
  ["butwal-design", "Sketch together", "Learn", "Butwal", "15:30",
    "Bring your own supplies", 6, "Bring a notebook and practice simple observational sketches with the group."],
  ["surkhet-coffee", "Weekend coffee meetup", "Meet", "Birendranagar, Surkhet", "10:00",
    "Buy your own coffee", 6, "Meet people from the area over coffee and share ideas for future activities."],
  ["dhangadhi-futsal", "Evening futsal", "Play", "Dhangadhi", "16:00",
    "NPR 250 per person", 9, "Join a one-hour friendly for mixed skill levels. Bring shoes suitable for the court."],
];

function sampleDate(daysAhead) {
  const date = new Date(today() + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + daysAhead);
  return dateLabel(date.toISOString().slice(0, 10));
}

export function demoPlans() {
  return demoDetails.map(([id, title, category, location, time, pricePerPerson, participantsNeeded, description], index) => ({
    id, title, category, location, time: timeLabel(time), pricePerPerson, participantsNeeded, description,
    date: sampleDate([2, 5, 7, 2, 3, 4, 5, 6, 7][index]), organizerId: "sample-host", organizerName: "Sample host", joinedCount: 1,
  }));
}
