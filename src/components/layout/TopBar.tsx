import { cn } from '../../lib/utils.ts';

export type WorkspaceSection = 'discovery' | 'cold-storage' | 'investigation' | 'remix';

interface TopBarProps {
  activeSection: WorkspaceSection;
  hasScanResults: boolean;
  hasActiveInvestigation: boolean;
  onNavigate: (section: WorkspaceSection) => void;
  onStartDemo: () => void;
}

export function TopBar({
  activeSection,
  hasScanResults,
  hasActiveInvestigation,
  onNavigate,
  onStartDemo,
}: TopBarProps) {
  const navItems: Array<{ id: WorkspaceSection; label: string; enabled: boolean }> = [
    { id: 'discovery', label: 'Discovery', enabled: true },
    { id: 'cold-storage', label: 'Cold Storage', enabled: hasScanResults },
    { id: 'investigation', label: 'Investigation', enabled: hasActiveInvestigation },
    { id: 'remix', label: 'Remix', enabled: hasScanResults },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#090D16]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        <a
          href="#discovery"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('discovery');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
        >
          THAW
        </a>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={!item.enabled}
              onClick={() => onNavigate(item.id)}
              className={cn(
                'text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-t',
                activeSection === item.id
                  ? 'border-sky-400 text-slate-100'
                  : item.enabled
                    ? 'border-transparent text-slate-400 hover:text-slate-100 hover:border-slate-600'
                    : 'border-transparent text-slate-600 cursor-not-allowed',
              )}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onStartDemo}
            className="rounded-lg bg-sky-400 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-300 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090D16]"
          >
            Explore Demo
          </button>
        </div>
      </div>

      {/* Compact mobile nav strip */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center gap-4 overflow-x-auto border-t border-slate-800/70 px-4 py-2"
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={!item.enabled}
            onClick={() => onNavigate(item.id)}
            className={cn(
              'text-xs font-medium whitespace-nowrap shrink-0 py-1 px-1.5 rounded transition-colors',
              activeSection === item.id
                ? 'text-sky-300 bg-sky-400/10'
                : item.enabled
                  ? 'text-slate-400 hover:text-slate-100'
                  : 'text-slate-600 cursor-not-allowed',
            )}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </header>
  );
}
