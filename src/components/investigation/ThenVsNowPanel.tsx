import { ArrowRight, BookCheck, Clock, Sparkles, Terminal } from 'lucide-react';
import type { ThawDiagnosticResult } from '../../types/diagnostic.ts';

interface ThenVsNowPanelProps {
  diagnostic: ThawDiagnosticResult;
}

export function ThenVsNowPanel({ diagnostic }: ThenVsNowPanelProps) {
  const { then_vs_now } = diagnostic;

  const panels = [
    {
      kicker: 'THEN',
      subtitle: 'When development paused',
      body: then_vs_now.then_state,
      icon: Clock,
      accentClass: 'text-slate-300',
    },
    {
      kicker: 'NOW',
      subtitle: 'What the ecosystem supports today',
      body: then_vs_now.now_state,
      icon: Sparkles,
      accentClass: 'text-sky-300',
    },
    {
      kicker: 'PROOF',
      subtitle: 'Grounded documentation & releases',
      body: then_vs_now.proof_summary,
      icon: BookCheck,
      accentClass: 'text-indigo-300',
    },
    {
      kicker: 'NEXT',
      subtitle: 'Proposed technical modification',
      body: then_vs_now.next_action,
      icon: Terminal,
      accentClass: 'text-emerald-300',
    },
  ];

  return (
    <div className="frost-surface-thawed rounded-xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-4">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight text-slate-100">
            Blocker-to-Breakthrough Comparison
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Evidence-backed timeline comparing the original limitation against current ecosystem capabilities.
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs text-slate-300">
          <span>THEN</span>
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 text-sky-400" />
          <span>NOW</span>
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 text-sky-400" />
          <span>PROOF</span>
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 text-sky-400" />
          <span className="text-sky-300">NEXT</span>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {panels.map((panel) => {
          const Icon = panel.icon;
          return (
            <div
              key={panel.kicker}
              className="rounded-lg border border-slate-800/90 bg-[#090D16]/65 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`font-mono text-xs font-semibold tracking-wider ${panel.accentClass}`}>
                  {panel.kicker}
                </span>
                <Icon aria-hidden="true" className={`h-4 w-4 ${panel.accentClass}`} />
              </div>
              <div className="mt-0.5 text-xs text-slate-500">{panel.subtitle}</div>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-200">{panel.body}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
