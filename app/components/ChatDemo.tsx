"use client";
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { school } from '../../data/school';
import { getChoices, getSteps, validateAnswer, type Draft, type Step } from '../../lib/registration';

const prompts: Record<Step, string> = {
  audience: 'Для кого подбираем обучение?', direction: 'Какое направление вас интересует?',
  goal: 'Какая цель обучения вам подходит?', level: 'Какой у вас сейчас уровень?',
  age: 'Сколько лет ребёнку?', time: 'Когда вам удобно заниматься?',
  name: 'Как зовут будущего ученика?', parent: 'Как зовут родителя?',
  phone: 'Оставьте телефон, чтобы администратор подтвердил пробное занятие.',
};
const placeholders: Partial<Record<Step, string>> = { name: 'Имя ученика', parent: 'Имя родителя', phone: '+998 90 123 45 67' };

export default function ChatDemo() {
  const [started, setStarted] = useState(false);
  const [draft, setDraft] = useState<Draft>({});
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [consent, setConsent] = useState(false);
  const requestId = useRef('');
  const busy = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const steps = getSteps(draft);
  const step = steps[index];
  const review = started && !step;
  const options = step ? getChoices(step, draft) : [];
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    inputRef.current?.focus();
  }, [index, started, success, error]);
  function answer(value: string) {
    if (busy.current || !step) return;
    try {
      const cleaned = validateAnswer(step, value, draft);
      setDraft({ ...draft, [step]: cleaned }); setIndex(index + 1); setInput(''); setError('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Проверьте введённые данные.'); }
  }
  function back() {
    if (busy.current) return;
    const previous = Math.max(0, index - 1);
    setInput(draft[steps[previous]] ?? '');
    setDraft(Object.fromEntries(steps.slice(0, previous).map(key => [key, draft[key]])));
    setIndex(previous); setError(''); setConsent(false); requestId.current = '';
  }
  async function send() {
    if (busy.current || !consent || success) return;
    busy.current = true; setSending(true); setError('');
    try {
      requestId.current ||= crypto.randomUUID();
      const response = await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: requestId.current, draft }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error('Registration was not accepted');
      setSuccess(true);
    } catch {
      setError('Не удалось отправить заявку. Ответы сохранены на этой странице. Попробуйте ещё раз или позвоните в школу.');
    } finally { busy.current = false; setSending(false); }
  }
  function reset() {
    setDraft({}); setIndex(0); setInput(''); setError(''); setConsent(false); setSuccess(false); setStarted(false); requestId.current = '';
  }
  const label = (key: Step) => getChoices(key, draft).find(item => item.id === draft[key])?.label ?? draft[key];
  return (
    <section aria-label="Запись на пробное занятие" className="flex h-[min(820px,calc(100dvh-2rem))] min-h-[440px] w-full max-w-[500px] flex-col overflow-hidden rounded-[28px] border border-[#253342] bg-[#0B1420] shadow-2xl">
      <header className="flex shrink-0 items-center gap-3 border-b border-[#253342] bg-[#1F2C38] px-5 py-4">
        <Image src="/mugenro-header.png" alt="MUGENRO" width={64} height={64} priority className="h-14 w-14 rounded-xl object-contain" />
        <div><h1 className="text-lg font-bold text-white">{school.name}</h1><p className="text-sm text-[#AFC0D0]">Запись на бесплатное пробное занятие</p></div>
      </header>
      {school.demoNotice && <p className="shrink-0 border-b border-amber-500/40 bg-amber-950/60 px-5 py-2 text-center text-xs text-amber-100">{school.demoNotice}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5" role="log" aria-live="polite" aria-relevant="additions text">
        <div className="space-y-4">
          <p className="chat-bubble">{school.welcomeText}</p>
          {started && steps.slice(0, index).map(key => (
            <div key={key} className="space-y-2"><p className="chat-bubble">{prompts[key]}</p><p className="ml-auto max-w-[85%] break-words rounded-2xl bg-[#2E5D89] px-4 py-3 text-sm text-white">{label(key)}</p></div>
          ))}
          {started && step && <p className="chat-bubble">{prompts[step]}</p>}
          {review && !success && <p className="chat-bubble">Проверьте ответы выше. Отправьте заявку — администратор свяжется с вами и подтвердит время занятия.</p>}
          {success && <p className="chat-bubble" role="status">{school.successText}</p>}
          <div ref={end} />
        </div>
      </div>
      <div className="max-h-[48dvh] shrink-0 overflow-y-auto border-t border-[#253342] bg-[#111D29] p-4">
        {error && <p role="alert" className="mb-3 rounded-lg bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
        {!started && <button className="primary-button w-full" onClick={() => setStarted(true)}>Записаться на пробное</button>}
        {started && !success && step && options.length > 0 && <div className="grid grid-cols-2 gap-2">{options.map(option => <button className="choice-button" key={option.id} onClick={() => answer(option.id)}>{option.label}</button>)}</div>}
        {started && !success && step && options.length === 0 && <form className="flex gap-2" onSubmit={event => { event.preventDefault(); answer(input); }}>
          <label htmlFor="chat-answer" className="sr-only">{prompts[step]}</label>
          <input id="chat-answer" ref={inputRef} value={input} onChange={event => setInput(event.target.value)} type={step === 'phone' ? 'tel' : 'text'} autoComplete={step === 'phone' ? 'tel' : 'name'} maxLength={step === 'phone' ? 32 : 100} placeholder={placeholders[step]} aria-invalid={Boolean(error)} className="min-w-0 flex-1 rounded-xl border border-[#526579] bg-[#0B1420] px-3 py-3 text-white placeholder:text-slate-400" />
          <button className="primary-button" type="submit">Далее</button>
        </form>}
        {review && !success && <div className="space-y-3">
          <label className="flex items-start gap-3 text-sm leading-5 text-slate-200"><input type="checkbox" checked={consent} disabled={sending} onChange={event => setConsent(event.target.checked)} className="mt-1 h-4 w-4 shrink-0" />{school.consentText}</label>
          <button className="primary-button w-full" disabled={!consent || sending} onClick={send}>{sending ? 'Отправляем…' : 'Отправить заявку'}</button>
        </div>}
        {started && !success && index > 0 && <button onClick={back} disabled={sending} className="mt-3 px-2 py-2 text-sm text-slate-300 underline underline-offset-4 disabled:opacity-50">Назад — изменить ответ</button>}
        {success && <button className="primary-button w-full" onClick={reset}>Новая заявка</button>}
        <p className="mt-3 text-center text-xs text-slate-400">Нужна помощь? <a className="text-slate-200 underline" href={'tel:' + school.contactPhone.replace(/\s/g, '')}>{school.contactPhone}</a></p>
      </div>
    </section>
  );
}

