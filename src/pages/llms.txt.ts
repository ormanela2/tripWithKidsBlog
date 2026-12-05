/**
 * /llms.txt: a short, plain guide to the site for AI tools (llmstxt.org format).
 * Built from the same data as the pages, so it stays current when a destination is added.
 */
import type { APIRoute } from "astro";
import { site } from "../config/site";
import { destinations } from "../data/destinations";

const abs = (p: string) => new URL(p, site.url).href;

export const GET: APIRoute = () => {
  const lines = [
    `# ${site.name} (mataytasim.co.il)`,
    "",
    "> אתר בעברית לטיולים משפחתיים באירופה עם ילדים: מדריכי יעד עם מסלול יום אחר יום, לינה, אטרקציות, טיפים, לוח אירועים וכלי תכנון. נכתב ומתוחזק על ידי אור, אבא לשלושה.",
    "> Hebrew site for family trips to Europe with kids: destination guides with day-by-day itineraries, where to stay, attractions, tips, an events calendar and planning tools.",
    "",
    "Destination guides are written from the author's own trips. Events in the calendar come from official or tourism-board sources and are checked before publishing. Partner (affiliate) links are marked on the pages.",
    "",
    "## Destination guides",
    ...destinations.map(d => `- [${d.name} (${d.region}) עם ילדים](${abs(d.url)}): ${d.days}, ${d.season}. ${d.desc}`),
    "",
    "## One-day city maps",
    `- [יום אחד בפראג עם ילדים](${abs("/prague-one-day.html")}): illustrated walking map, 5 stops, 2.4 km, a short story for children at each stop, tickets, toilets and stroller notes. Built from OpenStreetMap data and public sources.`,
    "",
    "## Planning",
    `- [כל היעדים](${abs("/destinations.html")}): all destinations, flight times from Tel Aviv, quick comparison`,
    `- [לוח אירועים](${abs("/calendar.html")}): festivals, Christmas markets, kids' events and public holidays in 9 countries, next months`,
    `- [טיפים וכלים](${abs("/tips.html")}): planning hub (budget, weather, packing, transport)`,
    `- [5 המקומות הכי שווים ביעד](${abs("/family-top-attractions.html")}): top family attractions per destination`,
    `- [תחבורה באירופה](${abs("/transport-europe.html")}) · [מחשבון תקציב](${abs("/budget.html")}) · [מזג אוויר](${abs("/weather.html")}) · [רשימת אריזה](${abs("/packing.html")})`,
    "",
    "## About",
    `- [אודות](${abs("/about.html")}): who writes the site and why`,
    `- [תכנון טיול אישי](${abs("/packages.html")}): personal trip-planning service`,
    `- Contact: ${site.contact.email}`,
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
