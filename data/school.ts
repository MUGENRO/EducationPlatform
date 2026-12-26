// Fictional school for product demonstrations. For a client, replace every value here;
// courses live in lib/registration.ts and in the submit_registration database function.
const name = 'Учебный центр «Пример»';

export const school = {
  name,
  pageTitle: `${name} — запись на пробное занятие`,
  pageDescription: `Подберите направление обучения и запишитесь на бесплатное пробное занятие. ${name}.`,
  // Shown above the form. Set to an empty string for a real client.
  demoNotice: 'Демо-версия. Школа вымышленная, не вводите настоящие имя и телефон.',
  welcomeText: `👋 Здравствуйте!\n\nВас приветствует ${name}.\n\nЯ помогу подобрать подходящее направление и записаться на бесплатное пробное занятие.`,
  successText: '🎉 Спасибо! Ваша заявка принята.\n\nАдминистратор свяжется с вами, чтобы подобрать подходящее время и подтвердить пробное занятие.\n\nДо встречи на занятии!',
  consentText: `Согласен передать указанные данные для связи по этой заявке (${name}), в том числе администраторам через Telegram.`,
  contactPhone: '+998 00 000 00 00',
};
