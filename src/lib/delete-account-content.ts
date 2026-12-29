/** How an account is deleted: the page the app stores ask for. */
export const ERASE = {
  en: {
    h: "Delete your Hamroh account",
    intro:
      "This page explains how to delete your account in Hamroh: Guides & Tours (by Ark Labs MChJ) and the data linked to it.",
    appH: "Delete it in the app",
    appSteps: [
      "Open the Hamroh app and sign in.",
      "Go to Profile.",
      "Tap Delete account and confirm.",
    ],
    formH: "Or send a request",
    formSub:
      "If you can't open the app, fill in this form. Use the email address of your Hamroh account so we can find it.",
    email: "Account email",
    reason: "Reason (optional)",
    send: "Request deletion",
    sent: "Your request has been sent. We will delete the account within 30 days.",
    failed: "Could not send the request. Please try again.",
    deletedH: "What is deleted",
    deleted: [
      "Your profile (name, email, phone, photo)",
      "Your messages",
      "Your bookings",
      "Photos you uploaded",
    ],
    keptH: "What is kept",
    kept: "Payment records are kept for as long as the law requires for accounting and tax purposes. They are not used for anything else.",
    timeH: "How long it takes",
    time: "Your account and the data listed above are deleted within 30 days of your request.",
  },
  ru: {
    h: "Удаление аккаунта Hamroh",
    intro:
      "На этой странице описано, как удалить аккаунт в приложении Hamroh: Guides & Tours (Ark Labs MChJ) и связанные с ним данные.",
    appH: "Удалить в приложении",
    appSteps: [
      "Откройте приложение Hamroh и войдите в аккаунт.",
      "Перейдите в Профиль.",
      "Нажмите «Удалить аккаунт» и подтвердите.",
    ],
    formH: "Или отправьте запрос",
    formSub:
      "Если вы не можете открыть приложение, заполните форму. Укажите email вашего аккаунта Hamroh, чтобы мы могли его найти.",
    email: "Email аккаунта",
    reason: "Причина (необязательно)",
    send: "Запросить удаление",
    sent: "Запрос отправлен. Мы удалим аккаунт в течение 30 дней.",
    failed: "Не удалось отправить запрос. Попробуйте ещё раз.",
    deletedH: "Что удаляется",
    deleted: [
      "Профиль (имя, email, телефон, фото)",
      "Сообщения",
      "Бронирования",
      "Загруженные вами фото",
    ],
    keptH: "Что сохраняется",
    kept: "Платёжные записи хранятся столько, сколько требует закон для бухгалтерского и налогового учёта. Для других целей они не используются.",
    timeH: "Срок удаления",
    time: "Аккаунт и перечисленные выше данные удаляются в течение 30 дней с момента запроса.",
  },
  uz: {
    h: "Hamroh hisobini o'chirish",
    intro:
      "Bu sahifada Hamroh: Guides & Tours (Ark Labs MChJ) ilovasidagi hisobingizni va unga bog'liq ma'lumotlarni qanday o'chirish tushuntirilgan.",
    appH: "Ilovada o'chirish",
    appSteps: [
      "Hamroh ilovasini oching va hisobingizga kiring.",
      "Profil bo'limiga o'ting.",
      "«Hisobni o'chirish» tugmasini bosing va tasdiqlang.",
    ],
    formH: "Yoki so'rov yuboring",
    formSub:
      "Agar ilovani ocha olmasangiz, shu shaklni to'ldiring. Hisobingizni topishimiz uchun Hamroh hisobingizning email manzilini kiriting.",
    email: "Hisob emaili",
    reason: "Sabab (ixtiyoriy)",
    send: "O'chirishni so'rash",
    sent: "So'rovingiz yuborildi. Hisobni 30 kun ichida o'chiramiz.",
    failed: "So'rovni yuborib bo'lmadi. Qayta urinib ko'ring.",
    deletedH: "Nima o'chiriladi",
    deleted: [
      "Profil (ism, email, telefon, rasm)",
      "Xabarlar",
      "Bronlar",
      "Siz yuklagan rasmlar",
    ],
    keptH: "Nima saqlanadi",
    kept: "To'lov yozuvlari buxgalteriya va soliq hisobi uchun qonun talab qilgan muddat davomida saqlanadi. Ular boshqa maqsadlarda ishlatilmaydi.",
    timeH: "O'chirish muddati",
    time: "Hisob va yuqorida sanab o'tilgan ma'lumotlar so'rov yuborilgan kundan boshlab 30 kun ichida o'chiriladi.",
  },
} as const;
