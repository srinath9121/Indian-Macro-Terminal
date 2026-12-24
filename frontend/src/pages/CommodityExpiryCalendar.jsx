import { useState } from "react";
import { ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import { MCX_EXPIRIES, COMMODITY_GROUPS, CHECKED_ON } from "../services/mcxExpiries";
import "./CommodityExpiryCalendar.css";

const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const monthFormat = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const weekdayFormat = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
const fullDateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "UTC" });
const iso = (year, month, day) => [year, String(month + 1).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
const dateValue = date => new Date(date + "T12:00:00Z");
const material = {"Crude Oil": "crude", "Natural Gas": "gas", Gold: "gold", Silver: "silver", Copper: "copper", Aluminium: "aluminium", Zinc: "zinc", Electricity: "electricity", Nickel: "nickel"};
const tone = group => group === "Gold" ? "gold" : group === "Silver" ? "silver" : ["Crude Oil", "Natural Gas"].includes(group) ? "energy" : group === "Electricity" ? "electric" : "metal";

export default function CommodityExpiryCalendar({ Symbol }) {
  const today = dayFormat.format(new Date());
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [type, setType] = useState("Options");
  const [selected, setSelected] = useState(null);
  const [filters, setFilters] = useState(COMMODITY_GROUPS);
  const [pending, setPending] = useState(COMMODITY_GROUPS);
  const [showFilters, setShowFilters] = useState(false);
  const [year, monthNumber] = month.split("-").map(Number);
  const m = monthNumber - 1;
  const first = new Date(Date.UTC(year, m, 1)).getUTCDay();
  const last = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
  const monthLabel = monthFormat.format(new Date(Date.UTC(year, m, 1)));
  const entries = MCX_EXPIRIES.filter(item => item.type === type && item.date.startsWith(month) && filters.includes(item.group));
  const entriesFor = date => entries.filter(item => item.date === date);
  let agendaDates = [...new Set(entries.map(item => item.date))].sort();
  if (selected) agendaDates = [selected];
  else if (month === currentMonth) agendaDates = [...new Set([today, ...agendaDates.filter(date => date >= today)])];
  const shiftMonth = delta => {
    const next = new Date(Date.UTC(year, m + delta, 1));
    setMonth(iso(next.getUTCFullYear(), next.getUTCMonth(), 1).slice(0, 7));
    setSelected(null);
  };
  const reset = () => { setMonth(currentMonth); setType("Options"); setSelected(null); setFilters(COMMODITY_GROUPS); setPending(COMMODITY_GROUPS); setShowFilters(false); };
  return (
    <section className="mcx-expiry" aria-labelledby="mcx-expiry-title">
      <h2 id="mcx-expiry-title">Commodities Expiry Calendar</h2>
      <div className="mcx-expiry-controls">
        <div className="mcx-month">
          <button type="button" aria-label="Previous month" onClick={() => shiftMonth(-1)}><ChevronLeft size={16} /></button>
          <span>{monthLabel}</span>
          <button type="button" aria-label="Next month" onClick={() => shiftMonth(1)}><ChevronRight size={16} /></button>
        </div>
        <select aria-label="Contract type" value={type} onChange={e => { setType(e.target.value); setSelected(null); }}>
          <option>Options</option><option>Futures</option>
        </select>
        <span className="mcx-exchange">MCX</span>
        <div className="mcx-filter-wrap">
          <button type="button" className="mcx-filter" aria-expanded={showFilters} onClick={() => { setPending(filters); setShowFilters(open => !open); }}>
            {filters.length === COMMODITY_GROUPS.length ? "All Commodities" : filters.length + " Commodities"} <ChevronDown size={14} />
          </button>
          {showFilters && <div className="mcx-filter-menu">
            {COMMODITY_GROUPS.map(group => <label key={group}><input type="checkbox" checked={pending.includes(group)} onChange={event => setPending(old => event.target.checked ? [...old, group] : old.filter(item => item !== group))} />{group}</label>)}
            <div className="mcx-filter-actions"><button type="button" onClick={() => setPending([])}>Clear all</button><button type="button" onClick={() => {setFilters(pending); setSelected(null); setShowFilters(false);}}>Apply</button></div>
          </div>}
        </div>
        <button type="button" className="mcx-reset" onClick={reset}>Reset</button>
      </div>
      <div className="mcx-expiry-frame">
        <div className="mcx-month-calendar" aria-label="Month calendar">
          <div className="mcx-weekdays">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => <span key={day}>{day}</span>)}</div>
          <div className="mcx-days">
            {Array.from({length: Math.ceil((first + last) / 7) * 7}, (_, index) => {
              const day = index - first + 1;
              if (day < 1 || day > last) return <span className="mcx-day mcx-blank" key={"blank-" + index} />;
              const date = iso(year, m, day), items = entriesFor(date);
              return <button type="button" key={date} className="mcx-day" data-today={date === today} data-has={items.length > 0} aria-pressed={selected === date} aria-label={fullDateFormat.format(dateValue(date)) + ", " + items.length + (items.length === 1 ? " recorded expiry" : " recorded expiries")} onClick={() => setSelected(previous => previous === date ? null : date)}>
                <span className="mcx-number">{day}</span>
                <span className="mcx-tags">{items.slice(0, 3).map(item => <span key={item.name} className={"mcx-tag " + tone(item.group)}>{item.name}</span>)}{items.length > 3 && <span className="mcx-tag">+{items.length - 3} more</span>}</span>
              </button>;
            })}
          </div>
        </div>
        <aside className="mcx-agenda" aria-label="Expiry dates">
          <div className="mcx-agenda-title">{monthLabel}{selected && " · " + Number(selected.slice(-2))}</div>
          <div className="mcx-agenda-body" aria-live="polite">
            {!agendaDates.length && <p className="mcx-empty">No recorded expiry dates for this selection.</p>}
            {agendaDates.map(date => <div className="mcx-agenda-row" key={date}>
              <div className="mcx-agenda-date" data-today={date === today}><time dateTime={date}>{Number(date.slice(-2))}<small>{weekdayFormat.format(dateValue(date))}</small></time></div>
              <div className="mcx-agenda-items">{entriesFor(date).length ? entriesFor(date).map(item => <a key={item.name} href={item.source} target="_blank" rel="noopener noreferrer" title="Open exchange contract notice"><Symbol id={material[item.group]} /><span>{item.name}</span></a>) : <p className="mcx-empty">No recorded expiries</p>}</div>
            </div>)}
          </div>
        </aside>
      </div>
      <div className="mcx-source-note"><span>Selected published contract dates. Checked <time dateTime={CHECKED_ON}>24 Dec 2026</time>; not automatically updated. Missing dates do not mean no expiry.</span><a href="https://www.mcxindia.com/circulars/all-circulars" target="_blank" rel="noopener noreferrer">MCX circulars</a></div>
    </section>
  );
}
