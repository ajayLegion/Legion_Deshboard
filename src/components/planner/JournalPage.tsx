"use client";

import { useMemo, useState } from "react";
import { Activity, ChevronLeft, ChevronRight, Flame, Grid3X3, Heart, PenLine, Search, X } from "lucide-react";
import { collectTags, daysAgo, iso, journalStore, MOOD_COLOR, MOOD_SOFT, MOOD_WORDS, moodLast30Days, yearMoodCounts, type Entry } from "./data/journal";

const dateLabel = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
const shortDate = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export default function JournalPage() {
  const journal = journalStore.use() ?? journalStore.get();
  const today = iso(new Date());
  const [selected, setSelected] = useState(today);
  const [editingGratitude, setEditingGratitude] = useState(false);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("");
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [entryMood, setEntryMood] = useState(4);
  const day = journal.days[selected] ?? { mood: 0, grat: ["", "", ""] };
  const streak = useMemo(() => {
    let n = 0, d = new Date();
    while (journal.days[iso(d)]?.grat.some(x => x.trim())) { n++; d.setDate(d.getDate() - 1); }
    if (!n) { d = new Date(); d.setDate(d.getDate() - 1); while (journal.days[iso(d)]?.grat.some(x => x.trim())) { n++; d.setDate(d.getDate() - 1); } }
    return n;
  }, [journal]);
  const history = moodLast30Days(journal);
  const counts = yearMoodCounts(journal);
  const tags = collectTags(journal);
  const entries = [...journal.entries].sort((a,b) => b.date.localeCompare(a.date)).filter(e => (!query || `${e.title} ${e.text} ${e.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase())) && (!tag || e.tags.includes(tag)));
  const setMood = (mood: number) => journalStore.update(s => ({ ...s, days: { ...s.days, [selected]: { ...(s.days[selected] ?? { grat: ["", "", ""] }), mood } } }));
  const setGrat = (i: number, value: string) => journalStore.update(s => {
    const grat = [...(s.days[selected]?.grat ?? ["", "", ""])]; grat[i] = value;
    return { ...s, days: { ...s.days, [selected]: { ...(s.days[selected] ?? { mood: 0 }), grat } } };
  });
  const jump = (key: string) => { setSelected(key); document.getElementById("journal-gratitude")?.scrollIntoView({ behavior: "smooth", block: "center" }); };
  const saveEntry = () => {
    if (!title.trim() || !body.trim()) return;
    const entry: Entry = { id: crypto.randomUUID(), date: today, title: title.trim(), text: body.trim(), mood: entryMood, tags: tagsText.split(/[ ,#]+/).map(x=>x.trim().toLowerCase()).filter(Boolean) };
    journalStore.update(s => ({ ...s, entries: [entry, ...s.entries] }));
    setTitle(""); setBody(""); setTagsText(""); setWriting(false);
  };
  const coords = history.points.map((p,i) => p.mood == null ? null : { x: 14 + i * 972 / 29, y: 170 - (p.mood - 1) * 47, key: p.key, mood: p.mood }).filter(Boolean) as {x:number;y:number;key:string;mood:number}[];
  const line = coords.map((p,i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ");
  const area = coords.length ? `${line} L${coords[coords.length-1].x},210 L${coords[0].x},210 Z` : "";
  const year = new Date().getFullYear();

  return <div className="space-y-5 pb-8">
    <header className="flex flex-wrap items-end justify-between gap-5 py-4"><div><p className="dl-eyebrow text-[var(--dl-tone-coral)]">JOURNAL</p><h1 className="dl-display mt-2 text-4xl sm:text-5xl">Notes to future you</h1><p className="mt-2 max-w-3xl text-sm text-[var(--dl-ink-2)] sm:text-base">How you feel, three good things, a few lines for future you. The year of moods and the focus garden fill themselves in.</p></div><div className="dl-card flex items-center gap-3 px-5 py-3 font-semibold"><Flame className="h-5 w-5 text-rose-500"/>{streak} day gratitude streak</div></header>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,.88fr)_minmax(0,1.2fr)]">
      <section id="journal-gratitude" className="dl-card p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><Head icon={<Heart/>} title="Three good things" sub="A small daily habit that adds up"/><div className="flex items-center gap-1"><button className="circle-btn" aria-label="Previous day" onClick={()=>setSelected(daysAgo(Math.round((Date.now()-new Date(`${selected}T12:00:00`).getTime())/86400000)+1))}><ChevronLeft/></button><span className="rounded-full border px-4 py-2 text-sm font-semibold">{selected===today?"Today":shortDate(selected)}</span><button className="circle-btn" aria-label="Next day" disabled={selected>=today} onClick={()=>{const d=new Date(`${selected}T12:00:00`);d.setDate(d.getDate()+1);setSelected(iso(d));}}><ChevronRight/></button></div></div>
        <div className="relative mt-5 overflow-hidden rounded-3xl border bg-white px-5 py-4 sm:px-8"><div className="absolute bottom-0 left-12 top-0 w-0.5 bg-rose-200"/><div className="flex items-start justify-between gap-2 border-b pb-4 pl-8"><div><h3 className="dl-display text-2xl">{selected===today?"Today":new Date(`${selected}T12:00:00`).toLocaleDateString(undefined,{weekday:"long"})}</h3><p className="mt-1 text-sm text-[var(--dl-ink-3)]">{dateLabel(selected)}</p></div><span className="rounded-full px-3 py-1 text-xs font-semibold" style={{color:MOOD_COLOR[Math.max(0,day.mood-1)],background:day.mood?MOOD_SOFT[day.mood-1]:"#f1f3f8"}}>{day.mood?MOOD_WORDS[day.mood-1]:"Add mood"}</span></div>
          <div className="pl-8">{[0,1,2].map(i=><div key={i} className="flex min-h-[54px] items-center gap-3 border-b"><span className="dl-display w-3 text-lg text-rose-400">{i+1}</span>{editingGratitude?<input autoFocus={i===0} value={day.grat[i]??""} onChange={e=>setGrat(i,e.target.value)} placeholder="One good thing…" className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-slate-300"/>:<p className="py-3 text-sm">{day.grat[i]||<span className="text-slate-300">A good thing from today…</span>}</p>}</div>)}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
            <div className="flex gap-1.5">{MOOD_WORDS.map((m,i)=>
              <button key={m} title={m} aria-label={`Mood: ${m}`} onClick={()=>setMood(i+1)} className="h-5 w-5 rounded-full transition-transform hover:scale-125" style={{background:MOOD_COLOR[i],outline:day.mood===i+1?`2px solid ${MOOD_COLOR[i]}`:undefined,outlineOffset:2}}/>
            )}</div>


              <button className="rounded-xl border px-3 py-2 text-sm font-semibold hover:bg-slate-50" onClick={()=>setEditingGratitude(v=>!v)}>
                <PenLine className="mr-1.5 inline h-4 w-4"/>{editingGratitude?"Done":"Edit"}
                </button>
              </div>
              </div>
        </div>
      </section>
      <section className="dl-card min-w-0 p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><Head icon={<Activity/>} title="Mood, last 30 days" sub="Tap a day to open it."/><div className="flex gap-2"><Stat label="Average" value={history.average.toFixed(1)} color="#2196e8"/><Stat label="Good days" value={history.goodDays} color="#0e9f6e"/></div></div><div className="mt-6 overflow-x-auto"><svg viewBox="0 0 1000 250" className="h-[230px] min-w-[600px] w-full" role="img" aria-label="Mood over the last 30 days"><defs><linearGradient id="mood-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7c5cff" stopOpacity=".24"/><stop offset="100%" stopColor="#7c5cff" stopOpacity="0"/></linearGradient></defs>{[28,75,122,170,210].map(y=><line key={y} x1="14" x2="986" y1={y} y2={y} stroke="#e5e8f1"/>)}{area&&<path d={area} fill="url(#mood-fill)"/>}{line&&<path d={line} fill="none" stroke="#6248ee" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>}{coords.map(p=><circle key={p.key} cx={p.x} cy={p.y} r="5" fill={MOOD_COLOR[p.mood-1]} stroke="white" strokeWidth="2" onClick={()=>jump(p.key)} className="cursor-pointer"/>)}<text x="14" y="239" fill="#8b94b2" fontSize="13">{history.points[0].date.toLocaleDateString(undefined,{day:"numeric",month:"short"})}</text><text x="340" y="239" fill="#8b94b2" fontSize="13">{history.points[10].date.toLocaleDateString(undefined,{day:"numeric",month:"short"})}</text><text x="670" y="239" fill="#8b94b2" fontSize="13">{history.points[20].date.toLocaleDateString(undefined,{day:"numeric",month:"short"})}</text><text x="950" y="239" textAnchor="end" fill="#8b94b2" fontSize="13">Today</text></svg></div></section>
    </div>
    <section className="dl-card p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><Head icon={<PenLine/>} title="Entries" sub={`${journal.entries.length} entries · search by word or #tag`}/><button onClick={()=>setWriting(v=>!v)} className="rounded-xl bg-[var(--dl-primary)] px-4 py-2.5 text-sm font-semibold text-white"><PenLine className="mr-2 inline h-4 w-4"/>{writing?"Close":"Write"}</button></div>
      {writing&&<div className="mt-5 rounded-2xl border bg-slate-50 p-4"><div className="grid gap-3 sm:grid-cols-2"><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Entry title" className="rounded-xl border bg-white px-3 py-2 text-sm"/><input value={tagsText} onChange={e=>setTagsText(e.target.value)} placeholder="Tags, separated by spaces" className="rounded-xl border bg-white px-3 py-2 text-sm"/></div><textarea value={body} onChange={e=>setBody(e.target.value)} placeholder="Write a few lines…" rows={4} className="mt-3 w-full resize-y rounded-xl border bg-white p-3 text-sm"/><div className="mt-3 flex items-center justify-between"><div className="flex gap-1">{MOOD_COLOR.map((c,i)=><button key={c} onClick={()=>setEntryMood(i+1)} className="h-5 w-5 rounded-full" style={{background:c,outline:entryMood===i+1?`2px solid ${c}`:undefined,outlineOffset:2}} aria-label={MOOD_WORDS[i]}/>)}</div><button onClick={saveEntry} disabled={!title.trim()||!body.trim()} className="rounded-xl bg-[var(--dl-primary)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Save entry</button></div></div>}
      <div className="mt-5 flex flex-wrap items-center gap-2"><label className="flex min-w-[230px] flex-1 items-center gap-2 rounded-xl border px-3 py-2.5"><Search className="h-4 w-4 text-slate-400"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search entries or #tags" className="min-w-0 flex-1 text-sm outline-none"/>{query&&<button onClick={()=>setQuery("")} aria-label="Clear search"><X className="h-4 w-4"/></button>}</label>{tags.map(t=><button key={t} onClick={()=>setTag(tag===t?"":t)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${tag===t?"bg-violet-100 text-violet-700":"bg-slate-100 text-[var(--dl-ink-2)]"}`}>#{t}</button>)}</div>
      {entries.length?<div className="mt-4 grid gap-3 md:grid-cols-2">{entries.map(e=><article key={e.id} className="relative rounded-2xl border p-4 pl-6"><span className="absolute bottom-4 left-3 top-4 w-1 rounded-full" style={{background:MOOD_COLOR[Math.max(0,e.mood-1)]}}/><time className="float-right text-xs font-semibold text-[var(--dl-ink-3)]">{shortDate(e.date)}</time><h3 className="dl-display pr-12 text-xl">{e.title}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--dl-ink-2)]">{e.text}</p><p className="mt-3 text-xs font-semibold" style={{color:MOOD_COLOR[Math.max(0,e.mood-1)]}}>{MOOD_WORDS[Math.max(0,e.mood-1)]} {e.tags.map(t=><button key={t} className="ml-2 text-[var(--dl-ink-3)]" onClick={()=>setTag(t)}>#{t}</button>)}</p></article>)}</div>:<p className="py-8 text-center text-sm text-[var(--dl-ink-3)]">No entries match that search.</p>}</section>
    <section className="dl-card overflow-hidden p-5 sm:p-6"><Head icon={<Grid3X3/>} title={`${year} in pixels`} sub={`${counts.total} days logged · one square a day, coloured by mood`}/><div className="mt-5 overflow-x-auto pb-2"><div className="min-w-[850px] space-y-1">{Array.from({length:12},(_,mi)=>{const length=new Date(year,mi+1,0).getDate();return <div key={mi} className="flex items-center gap-3"><span className="w-8 text-xs font-semibold text-[var(--dl-ink-3)]">{new Date(year,mi,1).toLocaleDateString(undefined,{month:"short"})}</span><div className="flex gap-1">{Array.from({length},(_,di)=>{const key=iso(new Date(year,mi,di+1));const mood=journal.days[key]?.mood;return <button key={key} title={`${dateLabel(key)}${mood?` · ${MOOD_WORDS[mood-1]}`:" · No mood"}`} onClick={()=>jump(key)} className={`h-7 w-[clamp(12px,2.1vw,25px)] shrink-0 rounded-[5px] transition-transform hover:scale-110 ${mood?"":"border border-dashed border-slate-300"}`} style={mood?{background:MOOD_COLOR[mood-1]}:{background:"transparent"}}/>})}</div></div>})}</div></div><div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t pt-4">{MOOD_WORDS.map((m,i)=><div key={m} className="flex items-center gap-2 text-xs text-[var(--dl-ink-2)]"><span className="h-3 w-3 rounded" style={{background:MOOD_COLOR[i]}}/>{m}<strong className="text-[var(--dl-ink)]">{counts.counts[i]}</strong></div>)}</div></section>
  </div>;
}

function Head({icon,title,sub}:{icon:React.ReactNode;title:string;sub:string}) { return <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">{icon}</span><div><h2 className="dl-display text-2xl">{title}</h2><p className="mt-1 text-sm text-[var(--dl-ink-2)]">{sub}</p></div></div>; }
function Stat({label,value,color}:{label:string;value:string|number;color:string}) { return <div className="min-w-[82px] rounded-2xl bg-slate-50 px-3 py-2"><p className="text-[11px] font-semibold text-[var(--dl-ink-3)]"><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{background:color}}/>{label}</p><p className="dl-display mt-1 text-2xl">{value}</p></div>; }
