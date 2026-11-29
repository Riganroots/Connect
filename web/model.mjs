export const categories = {
  Play: "Sports",
  Explore: "Outdoors",
  Meet: "Social",
  Learn: "Learning",
  Experience: "Local experiences",
};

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
];

function sampleDate(daysAhead) {
  const date = new Date(today() + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + daysAhead);
  return dateLabel(date.toISOString().slice(0, 10));
}

export function demoPlans() {
  return demoDetails.map(([id, title, category, location, time, pricePerPerson, participantsNeeded, description], index) => ({
    id, title, category, location, time: timeLabel(time), pricePerPerson, participantsNeeded, description,
    date: sampleDate([3, 5, 7][index]), organizerId: "sample-host", organizerName: "Sample host", joinedCount: 1,
  }));
}
