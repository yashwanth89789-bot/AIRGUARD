import React from 'react';
import { MessageSquare } from 'lucide-react';

export type NavTabId = 'command' | 'lifestyle' | 'defense' | 'timemachine' | 'community';

interface TopNavProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onOpenChat: () => void;
}

const NAV_ITEMS: Array<{ id: NavTabId; label: string }> = [
  { id: 'command', label: 'Command' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'defense', label: 'Indoor & Family' },
  { id: 'timemachine', label: 'Time Machine' },
  { id: 'community', label: 'Community' },
];

export const TopNav: React.FC<TopNavProps> = ({ activeTab, onSelectTab, onOpenChat }) => {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#080C12]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        <button
          type="button"
          onClick={() => onSelectTab('command')}
          className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 hover:text-cyan-300 transition-colors cursor-pointer"
        >
          AIRGUARD AI
        </button>

        <nav aria-label="Primary sections" className="hidden md:flex items-center gap-6">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-cyan-300'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-cyan-400" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenChat}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
          >
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            Ask City AI
          </button>
        </div>
      </div>

      <nav
        aria-label="Mobile sections"
        className="flex md:hidden items-center justify-between gap-2 overflow-x-auto border-t border-slate-800/70 px-3 py-2"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`text-[11px] font-medium whitespace-nowrap shrink-0 py-1 cursor-pointer ${
                active ? 'text-cyan-300 border-b border-cyan-400' : 'text-slate-400'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
