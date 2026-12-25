import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send, ShieldCheck, ShieldAlert, RefreshCw, MessageSquare, CheckCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatPhoneDisplay, formatTimeIN } from '../lib/format';
import type { WhatsAppLogItem } from '../types';

interface SimMessage {
  id: string;
  sender: 'owner' | 'bot' | 'system';
  text: string;
  time: string;
  status?: string;
}

const QUICK_COMMANDS = [
  'paid Rahul',
  'paid Rahul 2233',
  'paid Rahul 4455',
  'report',
  'report today',
  'help',
];

export function WhatsAppSimulatorPage() {
  const { owner, gym } = useAuth();
  const [messages, setMessages] = useState<SimMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text:
        `Connected to ${gym?.name ?? 'FitKhata'} Owner Bot!\n` +
        `Try typing:\n• paid Rahul (tests multi-Rahul disambiguation!)\n• paid Rahul 2233 (records cash renewal)\n• report (computes live Hisab)`,
      time: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [useUnauthorized, setUseUnauthorized] = useState(false);
  const [waLogs, setWaLogs] = useState<WhatsAppLogItem[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  const loadLogs = async () => {
    try {
      const res = await apiFetch<{ logs: WhatsAppLogItem[] }>('/api/admin/whatsapp/logs');
      setWaLogs(res.logs);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadLogs();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendCommand = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;

    const activePhone = useUnauthorized ? '+919900000099' : owner?.phone || '+919820011223';

    setMessages((prev) => [
      ...prev,
      { id: `in_${Date.now()}`, sender: 'owner', text, time: new Date().toISOString() },
    ]);
    setInput('');
    setSending(true);

    try {
      const res = await apiFetch<{
        ok: boolean;
        result: {
          authorized: boolean;
          commandType: string;
          status: string;
          reply: string;
        };
      }>('/api/admin/whatsapp/simulate', {
        method: 'POST',
        body: JSON.stringify({ text, fromPhone: activePhone }),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `out_${Date.now()}`,
          sender: res.result.authorized ? 'bot' : 'system',
          text: res.result.reply,
          status: res.result.status,
          time: new Date().toISOString(),
        },
      ]);
      await loadLogs();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: 'system',
          text: err instanceof Error ? err.message : 'Command failed',
          time: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendCommand(input);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">WhatsApp Command Simulator</h1>
          <p className="text-sm text-slate-500">
            Test <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold">POST /api/webhooks/whatsapp</code> live with owner phone auth &amp; disambiguation.
          </p>
        </div>

        <button
          onClick={() => setUseUnauthorized((v) => !v)}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            useUnauthorized
              ? 'border-rose-300 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {useUnauthorized ? <ShieldAlert className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
          {useUnauthorized ? 'Sender: Stranger (+91 99000 00099)' : `Sender: Owner (${formatPhoneDisplay(owner?.phone ?? '')})`}
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* WhatsApp Chat Mockup */}
        <div className="flex h-[620px] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-elevated lg:col-span-6">
          {/* WhatsApp Header */}
          <div className="flex items-center justify-between bg-[#075e54] px-5 py-3.5 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-400/25 font-extrabold text-sm">
                FK
              </div>
              <div>
                <div className="text-sm font-bold">FitKhata Owner Bot</div>
                <div className="text-[11px] text-emerald-100/90">
                  {gym?.name} · {sending ? 'typing...' : 'online'}
                </div>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase">
              Sandbox
            </span>
          </div>

          {/* Chat Messages */}
          <div className="wa-bg flex-1 space-y-3 overflow-y-auto p-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.sender === 'owner' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-xs ${
                    m.sender === 'owner'
                      ? 'rounded-tr-sm bg-[#d9fdd3] text-slate-900'
                      : m.sender === 'system'
                        ? 'rounded-tl-sm border border-rose-200 bg-rose-50 text-rose-800'
                        : 'rounded-tl-sm bg-white text-slate-800'
                  }`}
                >
                  {m.status === 'ambiguous' && (
                    <div className="mb-1 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                      <Sparkles className="h-2.5 w-2.5" /> Disambiguation Required
                    </div>
                  )}
                  <div>{m.text}</div>
                  <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-400">
                    <span>{formatTimeIN(m.time)}</span>
                    {m.sender === 'owner' && <CheckCheck className="h-3.5 w-3.5 text-sky-500" />}
                  </div>
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>

          {/* Quick Chips */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-200 bg-slate-50 px-3 py-2">
            {QUICK_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => void sendCommand(cmd)}
                className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800"
              >
                {cmd}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-slate-200 bg-[#f0f2f5] p-3">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='Type "paid Rahul" or "report"...'
              className="flex-1 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#00a884] text-white shadow-xs transition hover:bg-[#008f70] disabled:opacity-50"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>

        {/* Live WhatsApp Message Log Inspector */}
        <div className="flex h-[620px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-bold text-slate-900">
                WhatsApp Message Ledger ({waLogs.length})
              </h2>
            </div>
            <button
              onClick={() => void loadLogs()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className="h-3 w-3" /> Refresh
            </button>
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {waLogs.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">No messages logged yet.</div>
            ) : (
              waLogs.map((log) => (
                <div key={log.id} className="p-4 text-xs hover:bg-slate-50/70">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          log.direction === 'inbound'
                            ? 'bg-sky-50 text-sky-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {log.direction}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                        {log.messageType}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums">{formatTimeIN(log.createdAt)}</span>
                  </div>
                  <div className="mt-1.5 font-mono text-[11px] text-slate-500">
                    {log.fromPhone} → {log.toPhone}
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap rounded-lg bg-slate-50 p-2.5 text-slate-700 leading-relaxed">
                    {log.body}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
