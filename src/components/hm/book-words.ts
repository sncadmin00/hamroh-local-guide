import type { Lang } from "@/lib/i18n";

const W = {
  title: ["Путеводитель", "Kaşf eting", "Explore"],
  map: ["Карта Узбекистана", "Özbekiston xaritasi", "Map of Uzbekistan"],
  toTrip: ["В мою поездку", "Safarimga qöşiş", "Add to my trip"],
  inTrip: ["В моей поездке", "Safarimda", "In my trip"],
  undoCity: ["Убрать последний город", "Oxirgi şaharni oliş", "Remove the last city"],
  wipe: ["Очистить", "Tozalaş", "Clear"],
  zoomIn: ["Приблизить", "Yaqinlaştiriş", "Zoom in"],
  zoomOut: ["Отдалить", "Uzoqlaştiriş", "Zoom out"],
  via: [", через ¤", ", ¤ orqali", ", via ¤"],
  both: ["поезд и машина", "poyezd va maşina", "train and car"],
  rail: ["поезд", "poyezd", "train"],
  car: ["машина", "maşina", "car"],
  fly: ["или самолётом ¤", "yoki samolyotda ¤", "or by plane ¤"],
  km: ["¤ км", "¤ km", "¤ km"],
  m: ["¤ м", "¤ m", "¤ m"],
  h: ["¤ ч", "¤ soat", "¤ h"],
  min: ["¤ мин", "¤ daq", "¤ min"],
  facts: ["Факты", "Faktlar", "Facts"],
  fact: ["Факт", "Fakt", "Fact"],
  nextFact: ["Следующий факт", "Keyingi fakt", "Next fact"],
  other: ["Другие города", "Boşqa şaharlar", "Other cities"],
  articles: ["Статьи", "Maqolalar", "Articles"],
  places: ["Места", "Joylar", "Places"],
  near: ["Рядом с туром", "Tur yaqinida", "Near your tour"],
  after: ["После тура, ¤ от встречи", "Turdan keyin, uçraşuv joyidan ¤", "After the tour, ¤ from the meeting point"],
  before: ["До тура, ¤ от встречи", "Turdan oldin, uçraşuv joyidan ¤", "Before the tour, ¤ from the meeting point"],
  more: ["Подробнее", "Batafsil", "More"],
  toFav: ["В избранное", "Sevimlilarga", "Add to favourites"],
  inFav: ["В избранном", "Sevimlilarda", "In favourites"],
  been: ["Я здесь был", "Men bu yerda bölganman", "I've been here"],
  wasHere: ["Вы здесь были", "Siz bu yerda bölgansiz", "You've been here"],
  noMore: ["Больше не предложим", "Endi taklif qilmaymiz", "We won't suggest it again"],
  again: ["Вернули в советы", "Tavsiyalarga qaytarildi", "Back in suggestions"],
  google: ["Google Карты", "Google Xarita", "Google Maps"],
  yandex: ["Яндекс Карты", "Yandex Xarita", "Yandex Maps"],
  lost: ["Страница не найдена", "Sahifa topilmadi", "Page not found"],
} satisfies Record<string, [string, string, string]>;
export type BookWord = keyof typeof W;
export const bookWord = (lang: Lang, key: BookWord, x?: string | number) => W[key][{ ru: 0, uz: 1, en: 2 }[lang]]!.replace("¤", String(x ?? "¤"));
/** "2 ч 20 мин". */
export const lasts = (m: number, lang: Lang) => [m >= 60 ? bookWord(lang, "h", Math.floor(m / 60)) : "", m % 60 ? bookWord(lang, "min", m % 60) : ""].filter(Boolean).join(" ");
