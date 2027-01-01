"use client";

import { useEffect, useState } from "react";

const DEADLINE = new Date(2027, 4, 20, 23, 59, 59, 999);

export default function MayDeadline() {
  const [days, setDays] = useState<number | null>(null);
  const [arrived, setArrived] = useState(false);

  useEffect(() => {
    const update = () => {
      const remaining = DEADLINE.getTime() - Date.now();
      setArrived(remaining <= 0);
      setDays(Math.max(0, Math.floor(remaining / 86_400_000)));
    };
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section
      aria-labelledby="may-deadline-title"
      className="relative isolate overflow-hidden rounded-[22px] border px-5 py-4 sm:px-6"
      style={{
        borderColor: "rgba(184,135,54,.48)",
        background: "radial-gradient(circle at 80% 0%, rgba(230,201,130,.18), transparent 36%), linear-gradient(120deg, #fff9ed, #f4e4c4)",
        color: "#4a2319",
        boxShadow: "0 12px 28px -22px rgba(75,16,24,.45)",
      }}
    >
      <div aria-hidden="true" className="pointer-events-none absolute -right-8 -bottom-14 h-44 w-44 rounded-full border opacity-40" style={{ borderColor: "#b88736", background: "repeating-conic-gradient(from 0deg, rgba(184,135,54,.13) 0deg 1deg, transparent 1deg 15deg)" }} />
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold tracking-[.16em] text-[#a92b1f] uppercase">॥ श्री गणेशाय नमः ॥ <span className="ml-2 text-[#d97716]">शुभम्</span></p>
          <h2 id="may-deadline-title" className="mt-1 text-lg font-bold tracking-wide text-[#4b1018]">May 20 deadline</h2>
          <p className="mt-0.5 text-xs text-[#8b6954]"><strong className="text-[#a92b1f]">Vaisakha 30, 2084</strong> · Thursday · 20 May 2027</p>
        </div>
        <div className="shrink-0 sm:text-right">
          <p className="font-serif text-4xl leading-none font-bold tracking-tight text-[#a92b1f] tabular-nums" role="timer" aria-live="off" aria-label={days === null ? "Loading days remaining" : `${days} days remaining until May 20, 2027`}>
            {days === null ? "—" : days}
          </p>
          <p className="mt-1 text-[9px] font-extrabold tracking-[.2em] text-[#4b1018] uppercase">{arrived ? "Deadline reached" : "Days remaining"}</p>
        </div>
      </div>
    </section>
  );
}
