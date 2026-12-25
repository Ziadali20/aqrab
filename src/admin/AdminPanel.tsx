// The admin panel: every device's totals and how the app is used, read from
// Supabase after sign-in. English only. In the test version phones also send
// their day-by-day log, from onboarding on (Prayer log section).

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Ring } from '../components/Ring';
import { MARK } from '../components/mark';
import { AdminError, configFrom, fetchDevices, fetchInsights, fetchSummary, signIn, withFreshSession, type AdminConfig, type Session } from './api';
import { TABS, TAB_ABOUT, TAB_LABEL, TabBody, type Answers, type Tab } from './Insights';
import { loadSession, saveSession } from './session';
import type { DeviceList, Insights as InsightsData, Summary } from './summary';
import { Note } from './ui';

const RANGES = [7, 30, 90] as const;
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export function AdminPanel() {
  // Memoised: a new object each render would reload the data each render.
  const cfg = useMemo(() => configFrom(window.AQRAB_ENDPOINT, window.AQRAB_KEY), []);
  const [session, setSession] = useState<Session | null>(loadSession);

  const update = useCallback((s: Session | null) => {
    saveSession(s);
    setSession(s);
  }, []);

  if (!cfg || !session) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-10 font-latin">
        <div className="flex w-full max-w-[380px] flex-col">
          <div className="mb-7 flex flex-col items-center gap-4 text-center">
            <Ring log={MARK} size={72} thickness={13} gap={5} track="var(--color-line)" draw />
            <div>
              <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.3px]">Aqrab admin</h1>
              <p className="mt-1 text-[14px] text-muted">Sign in to see how people use Aqrab.</p>
            </div>
          </div>
          {!cfg ? <NotConfigured /> : <SignIn cfg={cfg} onIn={update} />}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1120px] px-4 py-6 font-latin">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Ring log={MARK} size={26} thickness={15} gap={7} track="var(--color-line)" />
          <h1 className="text-[19px] font-semibold">Aqrab admin</h1>
        </div>
        <div className="flex items-center gap-3 text-[12.5px] text-faint">
          <span className="hidden sm:inline">{session.email}</span>
          <button type="button" onClick={() => update(null)} className="rounded-[11px] bg-card px-3 py-1.5 text-ink">
            Sign out
          </button>
        </div>
      </div>
      <Dashboard cfg={cfg} session={session} onSession={update} />
    </main>
  );
}

function NotConfigured() {
  return (
    <Note>
      Not connected yet. Put the Supabase endpoint and key in <code>config.js</code> (<code>AQRAB_ENDPOINT</code> and{' '}
      <code>AQRAB_KEY</code>), then reload.
    </Note>
  );
}

function SignIn({ cfg, onIn }: { cfg: AdminConfig; onIn: (s: Session) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [show, setShow] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onIn(await signIn(cfg, email.trim(), password));
    } catch (err) {
      setError(err instanceof AdminError ? err.message : 'Sign-in failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-[24px] bg-card p-6 shadow-[0_1px_1px_rgb(21_23_26/0.03),0_12px_32px_rgb(21_23_26/0.06)]">
      <div>
        <label htmlFor="email" className="mb-1.5 block text-[13.5px] font-medium">Email</label>
        <input
          id="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoFocus
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={!!error}
          className={`${FIELD} px-4`}
        />
      </div>
      <div>
        <label htmlFor="password" className="mb-1.5 block text-[13.5px] font-medium">Password</label>
        <div className="relative">
          <input
            id="password"
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!error}
            className={`${FIELD} ps-4 pe-16`}
          />
          <button
            type="button"
            aria-pressed={show}
            aria-label={show ? 'Hide password' : 'Show password'}
            onClick={() => setShow(!show)}
            className="absolute inset-y-1 end-1 rounded-[11px] px-3 text-[13px] font-medium text-accent"
          >
            {show ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>
      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-[14px] bg-[#fbeae5] px-3.5 py-3 text-[13.5px] leading-snug text-[#8f3218]">
          <span aria-hidden className="mt-px flex size-[18px] flex-none items-center justify-center rounded-full bg-[#b64625] text-[11px] leading-none font-semibold text-white">!</span>
          {error}
        </div>
      )}
      <button type="submit" disabled={busy} className="mt-1 h-[52px] rounded-[16px] bg-accent text-[15.5px] font-semibold text-white transition-opacity disabled:opacity-60">
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}

// 16px text: anything smaller makes an iPhone zoom in on focus.
const FIELD =
  'h-[50px] w-full rounded-[14px] border border-[#dcd8d0] bg-white text-[16px] text-ink !outline-none transition-shadow focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-soft)] aria-invalid:border-[#b64625]';

function Dashboard({ cfg, session, onSession }: { cfg: AdminConfig; session: Session; onSession: (s: Session | null) => void }) {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [data, setData] = useState<Summary | null>(null);
  const [devices, setDevices] = useState<DeviceList | null>(null);
  const [insights, setInsights] = useState<InsightsData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState<Date | null>(null);
  // Always the newest session: a refresh replaces the refresh token too.
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const asked = useRef(0); // only the newest request may fill the page

  const load = useCallback(async () => {
    const mine = ++asked.current;
    setLoading(true);
    setError('');
    try {
      const fresh = await withFreshSession(cfg, sessionRef.current);
      if (fresh !== sessionRef.current) {
        sessionRef.current = fresh;
        onSession(fresh);
      }
      // The devices list and the insights are extra: if one fails, still show the totals.
      const [summary, list, more] = await Promise.all([
        fetchSummary(cfg, fresh, days, TZ),
        fetchDevices(cfg, fresh, days).catch((e: unknown) => e),
        fetchInsights(cfg, fresh, days).catch((e: unknown) => e),
      ]);
      if (mine !== asked.current) return;
      setData(summary);
      const problems: string[] = [];
      if (list instanceof Error) {
        setDevices(null);
        problems.push(`Devices list: ${list instanceof AdminError ? list.message : 'could not load.'}`);
      } else {
        setDevices(list as DeviceList);
      }
      if (more instanceof Error) {
        setInsights(null);
        problems.push(`How the app is used: ${more instanceof AdminError ? more.message : 'could not load.'}`);
      } else {
        setInsights(more as InsightsData);
      }
      if (problems.length) setError(problems.join(' '));
      setUpdated(new Date());
    } catch (err) {
      if (err instanceof AdminError && err.kind === 'expired') return onSession(null);
      if (mine === asked.current) setError(err instanceof AdminError ? err.message : 'Something went wrong. Try again.');
    } finally {
      if (mine === asked.current) setLoading(false);
    }
  }, [cfg, days, onSession]);

  useEffect(() => {
    void load();
  }, [load]);

  const answers = data ? { s: data, ins: insights, devices, days: data.days } : null;
  const tools = (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Period" className="flex gap-1 rounded-[14px] bg-card p-1">
        {RANGES.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={r === days}
            onClick={() => setDays(r)}
            className={`rounded-[10px] px-3 py-1.5 text-[13px] ${r === days ? 'bg-accent text-white' : 'text-muted'}`}
          >
            {r} days
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => void load()}
        disabled={loading}
        title={updated ? `Updated ${updated.toLocaleTimeString('en-GB')}, times in ${TZ}` : undefined}
        className="min-w-[84px] rounded-[14px] bg-card px-3.5 py-2.5 text-[13px] disabled:opacity-60"
      >
        {loading ? 'Loading…' : 'Refresh'}
      </button>
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      {error && <Note role="alert">{error}</Note>}
      {answers ? <Report a={answers} tools={tools} busy={loading} /> : loading ? <Waiting /> : tools}
    </div>
  );
}

// Grey shapes in place of the first load, so the page does not jump.
function Waiting() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[104px] rounded-[18px] bg-card" />
        ))}
      </div>
      <div className="h-64 rounded-[18px] bg-card" />
    </div>
  );
}

const tabFromHash = (): Tab => {
  const h = (typeof location === 'undefined' ? '' : location.hash).slice(1) as Tab;
  return (TABS as readonly string[]).includes(h) ? h : 'overview';
};

export function Report({ a, start, tools, busy = false }: { a: Answers; start?: Tab; tools?: ReactNode; busy?: boolean }) {
  const [tab, setTab] = useState<Tab>(start ?? tabFromHash);
  // On a phone the menu is wider than the screen: keep the open section in view.
  useEffect(() => {
    document.getElementById(`tab-${tab}`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [tab]);
  const pick = (t: Tab) => {
    setTab(t);
    try {
      history.replaceState(null, '', `#${t}`);
      window.scrollTo(0, 0);
    } catch {
      /* not in a browser */
    }
  };

  if (a.s.devices_all_time === 0) {
    return (
      <>
        {tools}
        <Note>No data yet. Rows appear here once the app, with config.js filled in, is opened on a phone.</Note>
      </>
    );
  }

  return (
    // A side menu on a computer; a row that scrolls sideways on a phone.
    <div className="lg:grid lg:grid-cols-[172px_minmax(0,1fr)] lg:items-start lg:gap-8">
      <nav aria-label="Sections" className="-mx-4 mb-5 overflow-x-auto px-4 lg:sticky lg:top-6 lg:mx-0 lg:mb-0 lg:px-0">
        <div role="tablist" className="flex min-w-max gap-1 lg:min-w-0 lg:flex-col">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`tab-${t}`}
              aria-selected={t === tab}
              aria-controls="tab-panel"
              onClick={() => pick(t)}
              className={`rounded-xl px-3.5 py-2 text-start text-[13.5px] whitespace-nowrap ${t === tab ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:bg-card2'}`}
            >
              {TAB_LABEL[t]}
            </button>
          ))}
        </div>
      </nav>
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[20px] leading-tight font-semibold">{TAB_LABEL[tab]}</h2>
            <p className="mt-0.5 text-[13px] text-muted">{TAB_ABOUT[tab]}</p>
          </div>
          {tools}
        </div>
        <div
          id="tab-panel"
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
          aria-busy={busy}
          className={`flex flex-col gap-4 transition-opacity ${busy ? 'opacity-60' : ''}`}
        >
          <TabBody tab={tab} a={a} go={pick} />
        </div>
      </div>
    </div>
  );
}
