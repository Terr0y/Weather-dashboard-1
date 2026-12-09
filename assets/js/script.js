
"use strict";
const field = document.querySelector("#search-input");
const today = document.querySelector("#today");
const forecast = document.querySelector("#forecast");
const history = document.querySelector("#search-history");
const status = document.querySelector("#weather-status");
const historyKey = "weather-dashboard-v1-history";
let saved = [], active;
try { saved = JSON.parse(localStorage.getItem(historyKey) || "[]"); if (!Array.isArray(saved)) saved = []; } catch {}
const el = (tag, text, cls) => {
  const item = document.createElement(tag);
  if (text != null) item.textContent = text;
  if (cls) item.className = cls;
  return item;
};
const date = iso => new Date(iso.slice(0,10)+"T12:00:00").toDateString();
function iconFor(code, daytime = true) {
  const groups = {
    "01":[0], "02":[1,2], "04":[3], "50":[45,48],
    "09":[51,53,55,56,57,80,81,82], "10":[61,63,65,66,67],
    "13":[71,73,75,77,85,86], "11":[95,96,99]
  };
  const names = {"01":"Clear", "02":"Partly cloudy", "04":"Overcast", "50":"Fog",
    "09":"Drizzle or showers", "10":"Rain", "13":"Snow", "11":"Thunderstorms"};
  const codePrefix = Object.keys(groups).find(prefix => groups[prefix].includes(code));
  if (!codePrefix) return el("span","Weather icon unavailable");
  const img=el("img");
  img.src="https://openweathermap.org/img/wn/"+codePrefix+(daytime ? "d" : "n")+".png";
  img.alt=names[codePrefix];
  img.width=50; img.height=50;
  return img;
}
const number = (v,unit) => Number.isFinite(v) ? String(Math.round(v*10)/10)+unit : "Unavailable";
const get = async (base, params, signal) => {
  const response = await fetch(base+"?"+new URLSearchParams(params), {signal});
  if (!response.ok) throw new Error("Weather service unavailable");
  return response.json();
};
function renderHistory() {
  history.replaceChildren();
  for (const city of saved.filter(s => typeof s === "string").slice(0,8)) {
    const button = el("button",city,"btn btn-secondary btn-block my-1 city-button");
    button.type = "button";
    button.addEventListener("click", () => { field.value = city; search(city); });
    history.append(button);
  }
}
async function search(query) {
  active?.abort();
  const controller = new AbortController();
  active = controller;
  today.replaceChildren(); forecast.replaceChildren();
  if (query.length < 2) { status.textContent = "Enter a city name."; return; }
  status.textContent = "Looking up " + query + "…";
  try {
    const parts = query.split(",").map(s => s.trim());
    const geo = await get("https://geocoding-api.open-meteo.com/v1/search",
      {name:parts[0],count:10,language:"en",format:"json",...(parts[1] && /^[a-z]{2}$/i.test(parts[1]) ? {countryCode:parts[1].toUpperCase()} : {})}, controller.signal);
    const places = geo.results || [];
    const place = parts[1] && !/^[a-z]{2}$/i.test(parts[1]) ?
      places.find(p => [p.country,p.admin1].some(s => s?.toLowerCase() === parts[1].toLowerCase())) : places[0];
    if (!place) { if (active === controller) status.textContent = "No matching city. Try another name or add a country code, like London, GB."; return; }
    const w = await get("https://api.open-meteo.com/v1/forecast",{
      latitude:place.latitude, longitude:place.longitude, timezone:"auto", forecast_days:6,
      current:"temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
      hourly:"temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
      wind_speed_unit:"kmh", temperature_unit:"celsius"
    },controller.signal);
    if (active !== controller) return;
    const c=w.current, h=w.hourly;
    if (!c?.time || !h?.time) throw new Error("Incomplete forecast");
    const nine = h.time.map((t,i)=>[t,i]).filter(([t])=>t.slice(0,10)>c.time.slice(0,10)&&t.endsWith("T09:00")).slice(0,5);
    if (nine.length !== 5) throw new Error("Incomplete forecast");
    const picture=el("div");
    picture.append(iconFor(c.weather_code,c.is_day !== 0));
    today.append(el("h2",place.name+" ("+date(c.time)+")"),picture,
      el("div","Temperature: "+number(c.temperature_2m," °C")),
      el("div","Wind Speed: "+number(c.wind_speed_10m," KPH")),
      el("div","Humidity: "+number(c.relative_humidity_2m,"%")));
    forecast.append(el("h3","5-Day Forecast:"));
    for (const [time,i] of nine) {
      const outer=el("div",null,"col forecast-card");
      const card=el("div",null,"card text-center card-height");
      const body=el("div",null,"card-body");
      body.append(el("h5",date(time),"card-title"),iconFor(h.weather_code[i]),
        el("p","Temp: "+number(h.temperature_2m[i],"°C"),"card-text"),
        el("p","Wind: "+number(h.wind_speed_10m[i]," KPH"),"card-text"),
        el("p","Humidity: "+number(h.relative_humidity_2m[i],"%"),"card-text"));
      card.append(body); outer.append(card); forecast.append(outer);
    }
    const credit=el("small",null,"col-12 mt-2");
    const provider=el("a","Open-Meteo"); provider.href="https://open-meteo.com/";
    const license=el("a","CC BY 4.0"); license.href="https://creativecommons.org/licenses/by/4.0/";
    credit.append(provider,document.createTextNode(" · "),license);
    forecast.append(credit);
    status.textContent = "";
    saved = [query, ...saved.filter(s => typeof s === "string" && s.toLowerCase() !== query.toLowerCase())].slice(0,8);
    try { localStorage.setItem(historyKey,JSON.stringify(saved)); } catch {}
    renderHistory();
  } catch(e) {
    if (active === controller && e.name !== "AbortError") status.textContent = "Weather is unavailable right now. Please try again.";
  }
}
document.querySelector("#search-form").addEventListener("submit",event => { event.preventDefault(); search(field.value.trim()); });
renderHistory();

