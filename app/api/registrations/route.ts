import { getSupabase } from "../../../lib/supabase";

// Поля заявки и подписи для Telegram
const FIELDS = {
  audience: "Для кого",
  course: "Направление",
  goal: "Цель / формат",
  level: "Уровень",
  child_name: "Ребёнок",
  child_age: "Возраст",
  preferred_time: "Время",
  name: "Контактное лицо",
  phone: "Телефон",
} as const;

type Field = keyof typeof FIELDS;
type Lead = Record<Field, string>;

async function saveToDatabase(lead: Lead) {
  const supabase = getSupabase();

  if (!supabase) {
    console.error("Supabase is not configured");
    return false;
  }

  const { error } = await supabase
    .from("registrations")
    .insert({ ...lead, email: null });

  if (error) {
    console.error("Supabase insert failed:", error.code, error.message);
    return false;
  }

  return true;
}

async function notifyTelegram(lead: Lead, saved: boolean) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    console.warn("Telegram is not configured");
    return false;
  }

  const lines = (Object.keys(FIELDS) as Field[])
    .filter((key) => lead[key])
    .map((key) => `${FIELDS[key]}: ${lead[key]}`);

  if (!saved) {
    lines.push("", "⚠️ Заявка НЕ сохранилась в базе. Запишите её вручную.");
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // без parse_mode: текст пользователя не разбирается как разметка
        body: JSON.stringify({
          chat_id: chatId,
          text: ["📥 Новая заявка", "", ...lines].join("\n"),
        }),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!response.ok) {
      console.error("Telegram send failed:", response.status);
    }

    return response.ok;
  } catch {
    // сам объект ошибки не логируем: в нём может оказаться адрес с токеном
    console.error("Telegram request failed");
    return false;
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return Response.json({ ok: false }, { status: 400 });
  }

  const lead = {} as Lead;

  for (const key of Object.keys(FIELDS) as Field[]) {
    const value = (body as Record<string, unknown>)[key];
    lead[key] = typeof value === "string" ? value.trim().slice(0, 100) : "";
  }

  if (!lead.name || lead.phone.replace(/\D/g, "").length < 9) {
    return Response.json({ ok: false }, { status: 400 });
  }

  const saved = await saveToDatabase(lead);
  const notified = await notifyTelegram(lead, saved);

  // Заявка не потеряна, если сработал хотя бы один из двух каналов
  const ok = saved || notified;

  return Response.json({ ok }, { status: ok ? 200 : 502 });
}
