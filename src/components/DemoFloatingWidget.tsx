import { useState } from 'react';
import { Calendar, ChevronDown, Pizza, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const CALENDAR_URL =
  'https://calendar.google.com/calendar/appointments/schedules/AcZssZ3-8N4PV5O6DpzCCiuU4QQN7hmWItzvrLE9Ko2itn7T8XGJipKMx_JJo1BeKpRJj-D0n-FGkjyP?gv=true';
const PIZZA_URL = 'https://buymeacoffee.com/augsmachado';

export function DemoFloatingWidget() {
  const { health } = useAuth();
  const [minimized, setMinimized] = useState(false);

  const isDevOrDemo =
    import.meta.env.DEV ||
    Boolean(health?.allowDevLogin) ||
    health?.storageMode === 'demo';

  if (!isDevOrDemo) return null;

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="fixed bottom-4 right-4 z-40 no-print inline-flex items-center gap-2 rounded-full surface-card border border-amber-500/40 px-4 py-2 text-base font-semibold text-amber-400 shadow-xl hover:border-amber-400 transition-colors"
      >
        <Sparkles className="w-4 h-4" />
        Versão Demo
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 no-print w-[calc(100vw-2rem)] max-w-sm rounded-2xl surface-card border border-amber-500/35 p-4 shadow-2xl space-y-2.5 text-base">
      <div className="flex items-start justify-between gap-2">
        <p className="text-primary-theme leading-snug">
          Versão meramente demonstrativa.{' '}
          <a
            href={CALENDAR_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-cyan-400 font-semibold underline hover:text-cyan-300"
          >
            <Calendar className="w-4 h-4 shrink-0" />
            Agende uma reunião
          </a>
          .
        </p>
        <button
          type="button"
          onClick={() => setMinimized(true)}
          title="Minimizar aviso"
          className="p-1 rounded-lg text-secondary-theme hover:text-primary-theme hover:bg-slate-800/40 shrink-0"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      </div>

      <p className="text-secondary-theme leading-snug">
        Caso deseje apoiar-nos{' '}
        <a
          href={PIZZA_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-amber-400 font-semibold underline hover:text-amber-300"
        >
          <Pizza className="w-4 h-4 shrink-0" />
          Buy me a pizza
        </a>
      </p>
    </div>
  );
}
