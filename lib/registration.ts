export type Draft = Partial<Record<Step, string>>;
export type Step = 'audience' | 'direction' | 'goal' | 'level' | 'age' | 'time' | 'name' | 'parent' | 'phone';
export type Choice = { id: string; label: string };
const choices = (items: [string, string][]): Choice[] => items.map(([id, label]) => ({ id, label }));
export const audiences = choices([['adult','Для себя'],['child','Для ребёнка'],['teen','Для подростка']]);
export const directions = [
  { id: 'english', label: 'Английский язык', audiences: ['adult','child','teen'], kind: 'english' },
  { id: 'russian', label: 'Русский язык', audiences: ['adult','child','teen'], kind: 'language' },
  { id: 'uzbek', label: 'Узбекский язык', audiences: ['adult','child','teen'], kind: 'language' },
  { id: 'korean', label: 'Корейский язык', audiences: ['adult','child','teen'], kind: 'language' },
  { id: 'ielts', label: 'IELTS', audiences: ['adult','teen'], kind: 'exam' },
  { id: 'cefr', label: 'CEFR', audiences: ['adult','teen'], kind: 'exam' },
  { id: 'business', label: 'Бизнес-английский', audiences: ['adult'], kind: 'exam' },
  { id: 'speaking', label: 'Разговорный клуб', audiences: ['adult','teen'], kind: 'exam' },
  { id: 'math', label: 'Математика на английском', audiences: ['adult','teen'], kind: 'other' },
  { id: 'admission', label: 'Подготовка к поступлению', audiences: ['teen'], kind: 'other' },
  { id: 'mental', label: 'Ментальная арифметика', audiences: ['child'], kind: 'other' },
  { id: 'chess', label: 'Шахматы', audiences: ['child'], kind: 'other' },
  { id: 'drawing', label: 'Рисование', audiences: ['child'], kind: 'other' },
  { id: 'preschool', label: 'Подготовка к школе', audiences: ['child'], kind: 'other' },
];
export const englishGoals = choices([['general','Общий английский'],['ielts','IELTS'],['cefr','CEFR'],['speaking','Разговорный английский'],['business','Бизнес-английский'],['admission','Подготовка к поступлению']]);
export const languageGoals = choices([['from-zero','Начинаю с нуля'],['continuing','Уже изучаю язык'],['speaking','Хочу улучшить разговорную речь'],['unsure','Пока не знаю']]);
export const levels = choices(['Beginner','Elementary','Pre-Intermediate','Intermediate','Upper-Intermediate','Advanced','unsure'].map(value => [value, value === 'unsure' ? 'Пока не знаю' : value]));
export const ages = choices([['3-4','3–4 года'],['5-6','5–6 лет'],['7-9','7–9 лет'],['10-12','10–12 лет'],['13-17','13–17 лет']]);
export const times = choices([['morning','Утром'],['afternoon','Днём'],['evening','Вечером'],['flexible','Гибкий график']]);

export function getChoices(step: Step, draft: Draft): Choice[] {
  switch (step) {
    case 'audience': return audiences;
    case 'direction': return directions.filter(item => item.audiences.includes(draft.audience ?? ''));
    case 'goal': return directions.find(item => item.id === draft.direction)?.kind === 'english' ? englishGoals : languageGoals;
    case 'level': return levels;
    case 'age': return ages;
    case 'time': return times;
    default: return [];
  }
}
export function getSteps(draft: Draft): Step[] {
  const kind = directions.find(item => item.id === draft.direction)?.kind;
  const steps: Step[] = ['audience','direction'];
  if (kind === 'english' || kind === 'language') steps.push('goal');
  if (kind === 'english' || kind === 'exam' || (kind === 'language' && ['continuing','speaking'].includes(draft.goal ?? ''))) steps.push('level');
  if (draft.audience === 'child') steps.push('age');
  steps.push('time','name');
  if (draft.audience === 'child') steps.push('parent');
  steps.push('phone');
  return steps;
}
export function normalizePhone(raw: string): string {
  if (!/^[+\d\s().-]+$/.test(raw) || raw.length > 32) throw new Error('Введите корректный номер телефона, например +998 90 123 45 67.');
  let value = raw.replace(/[\s().-]/g, '');
  if (/^\d{9}$/.test(value)) value = '+998' + value;
  if (/^998\d{9}$/.test(value)) value = '+' + value;
  if (!/^\+[1-9]\d{7,14}$/.test(value)) throw new Error('Укажите номер с кодом страны, например +998 90 123 45 67.');
  return value;
}
export function validateAnswer(step: Step, value: string, draft: Draft): string {
  value = value.trim().replace(/\s+/g, ' ');
  if (step === 'phone') return normalizePhone(value);
  if (step === 'name' || step === 'parent') {
    if (value.length < 2 || value.length > 100 || /[\u0000-\u001f\u007f]/.test(value)) throw new Error('Введите имя: от 2 до 100 символов.');
    return value;
  }
  if (!getChoices(step, draft).some(item => item.id === value)) throw new Error('Выберите один из предложенных вариантов.');
  return value;
}
export function buildRegistration(draft: Draft, requestId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)) throw new Error('Не удалось создать заявку. Обновите страницу.');
  const clean: Draft = {};
  const steps = getSteps(draft);
  for (const step of steps) clean[step] = validateAnswer(step, draft[step] ?? '', draft);
  const direction = directions.find(item => item.id === clean.direction)!;
  return {
    request_id: requestId, audience: clean.audience!, direction: direction.id,
    course: direction.label, goal: clean.goal ?? null, level: clean.level ?? null,
    child_age_group: clean.age ?? null, preferred_time: clean.time!, name: clean.name!,
    parent_name: clean.parent ?? null, phone: clean.phone!, email: null,
  };
}
export type Registration = ReturnType<typeof buildRegistration>;
// Contains personal data: send it only to the private administrators' chat and never log it.
export function notificationText(registration: Registration): string {
  const label = (items: Choice[], id: string | null) => items.find(item => item.id === id)?.label;
  const age = label(ages, registration.child_age_group);
  return [
    '📥 Новая заявка на пробное занятие', '',
    `Ученик: ${registration.name}`,
    ...(registration.parent_name ? [`Родитель: ${registration.parent_name}`] : []),
    `Телефон: ${registration.phone}`, '',
    `Направление: ${registration.course}`,
    `Для кого: ${label(audiences, registration.audience)}${age ? `, ${age}` : ''}`,
    `Удобное время: ${label(times, registration.preferred_time)}`,
    `Номер заявки: ${registration.request_id.slice(0, 8)}`,
  ].join('\n');
}
