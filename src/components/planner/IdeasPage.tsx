"use client";

import { useMemo, useState } from "react";
import { Archive, Lightbulb, Plus, Search, Trash2 } from "lucide-react";
import { ideasStore } from "./data/ideas";
import { uid } from "./store";

export default function IdeasPage() {
  const state = ideasStore.use() ?? ideasStore.get();
  const [text, setText] = useState("");
  const [project, setProject] = useState("");
  const [query, setQuery] = useState("");
  const projects = useMemo(() => [...new Set(state.ideas.map((idea) => idea.project.trim()).filter(Boolean))].sort(), [state.ideas]);
  const filtered = state.ideas.filter((idea) => `${idea.text} ${idea.project}`.toLowerCase().includes(query.toLowerCase()));

  const addIdea = () => {
    if (!text.trim()) return;
    ideasStore.update((current) => ({
      ...current,
      ideas: [{ id: uid(), text: text.trim(), project: project.trim(), createdAt: new Date().toISOString() }, ...current.ideas],
    }));
    setText("");
    setProject("");
  };

  const assignProject = (id: string, nextProject: string) => ideasStore.update((current) => ({
    ...current,
    ideas: current.ideas.map((idea) => idea.id === id ? { ...idea, project: nextProject } : idea),
  }));

  const removeIdea = (id: string) => ideasStore.update((current) => ({ ...current, ideas: current.ideas.filter((idea) => idea.id !== id) }));

  return <div className="space-y-5 pb-8">
    <header className="dl-card flex items-center gap-4 p-5 sm:p-7">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary)]"><Lightbulb className="h-6 w-6" /></span>
      <div><p className="dl-eyebrow">Catch it while it’s fresh</p><h1 className="dl-display mt-1 text-[32px] leading-none sm:text-[38px]">Ideas inbox</h1><p className="mt-2 text-[13px] text-[var(--dl-ink-2)]">Save a thought now, then connect it to a project when you’re ready.</p></div>
    </header>

    <section className="dl-card p-4 sm:p-5" aria-label="Capture an idea">
      <label htmlFor="idea-text" className="dl-eyebrow">New idea</label>
      <textarea id="idea-text" value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter") addIdea(); }} placeholder="What just came to mind?" rows={3} className="dl-input mt-2 w-full resize-y text-sm" />
      <div className="mt-3 flex flex-wrap gap-2">
        <input aria-label="Project (optional)" value={project} onChange={(event) => setProject(event.target.value)} list="idea-projects" placeholder="Project (optional)" className="dl-input min-w-0 flex-1 text-sm" />
        <datalist id="idea-projects">{projects.map((name) => <option key={name} value={name} />)}</datalist>
        <button type="button" onClick={addIdea} disabled={!text.trim()} className="dl-btn dl-btn-primary h-10 px-4 text-sm disabled:cursor-not-allowed disabled:opacity-40"><Plus className="h-4 w-4" /> Save idea</button>
      </div>
    </section>

    <section className="dl-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="dl-display text-xl">Your ideas</h2><p className="mt-1 text-xs text-[var(--dl-ink-2)]">{state.ideas.length} saved · {state.ideas.filter((idea) => !idea.project).length} in inbox · {projects.length} projects</p></div>
        <label className="flex min-w-[200px] items-center gap-2 rounded-xl border px-3 py-2"><Search className="h-4 w-4 text-[var(--dl-ink-3)]" /><input aria-label="Search ideas" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search ideas" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>
      </div>
      {filtered.length ? <div className="mt-4 grid gap-3 md:grid-cols-2">{filtered.map((idea) => <article key={idea.id} className="rounded-2xl border border-[var(--dl-line)] p-4">
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{idea.text}</p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dl-line)] pt-3">
          <label className="flex items-center gap-2 text-xs text-[var(--dl-ink-3)]"><Archive className="h-3.5 w-3.5" /><span className="sr-only">Project</span><input aria-label={`Project for idea: ${idea.text.slice(0, 40)}`} value={idea.project} onChange={(event) => assignProject(idea.id, event.target.value)} list="idea-projects" placeholder="Move to a project…" className="min-w-0 max-w-52 bg-transparent font-semibold text-[var(--dl-ink-2)] outline-none placeholder:font-normal" /></label>
          <div className="flex items-center gap-2"><time className="text-[10px] text-[var(--dl-ink-3)]">{new Date(idea.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</time><button type="button" onClick={() => removeIdea(idea.id)} aria-label={`Delete idea: ${idea.text.slice(0, 40)}`} className="rounded-lg p-1.5 text-[var(--dl-ink-3)] hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></div>
        </div>
      </article>)}</div> : <p className="py-10 text-center text-sm text-[var(--dl-ink-3)]">{query ? "No ideas match that search." : "Your inbox is clear. Add an idea above whenever one comes to mind."}</p>}
    </section>
  </div>;
}
