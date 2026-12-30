import { useRouter } from "@tanstack/react-router";
import { hlOf } from "@/lib/head";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Lang = "en" | "uz" | "ru";

type Dict = Record<string, { en: string; uz: string; ru: string }>;

export const translations: Dict = {
  "nav.findGuide": { en: "Guides", uz: "Hamrohlar", ru: "Гиды" },
  "home.explore": { en: "Explore", uz: "Kaşf eting", ru: "Обзор" },
  "home.budgetCalculator": { en: "Budget calculator", uz: "Byudjet kalkulyatori", ru: "Калькулятор бюджета" },
  "budget.days": { en: "Days", uz: "Kunlar", ru: "Дней" },
  "budget.travelers": { en: "Travelers", uz: "Sayohatçilar", ru: "Путешественников" },
  "budget.stay": { en: "Stay", uz: "Turar joy", ru: "Проживание" },
  "budget.food": { en: "Food", uz: "Ovqat", ru: "Еда" },
  "budget.transport": { en: "Transport", uz: "Transport", ru: "Транспорт" },
  "budget.guide": { en: "Guide", uz: "Hamroh", ru: "Гид" },
  "budget.activities": { en: "Activities", uz: "Faoliyatlar", ru: "Активности" },
  "budget.estimated": { en: "Estimated total", uz: "Taxminiy jami", ru: "Итого примерно" },
  "home.spotlightGuide.title": { en: "Meet companions", uz: "Hamrohlar bilan tanişing", ru: "Познакомьтесь со спутниками" },
  "home.spotlightGuide.cta": { en: "View profile", uz: "Profilni köriş", ru: "Смотреть профиль" },
  "home.categories.title": { en: "Popular categories", uz: "Maşhur toifalar", ru: "Популярные категории" },
  "home.categories.viewAll": { en: "View all", uz: "Hammasi", ru: "Все" },
  "home.categories.guidesCount": { en: "guides", uz: "hamroh", ru: "гидов" },
  "home.spotlightGuide.tours": { en: "tours", uz: "sayohat", ru: "туров" },
  "home.spotlightGuide.licensed": { en: "Licensed guide", uz: "Litsenziyali hamroh", ru: "Лицензированный гид" },
  "home.spotlightTour.title": { en: "Tours", uz: "Sayohatlar", ru: "Туры" },
  "home.spotlightTour.cta": { en: "View tour", uz: "Sayohatni köriş", ru: "Подробнее" },
  "home.spotlightTour.by": { en: "by", uz: "—", ru: "от" },
  "home.bookingCta.title": { en: "Ready to book your trip?", uz: "Sayohatni bron qilişga tayyormisiz?", ru: "Готовы забронировать поездку?" },
  "home.bookingCta.subtitle": { en: "Pick a date, choose a guide, and travel with confidence.", uz: "Sanani tanlang, hamrohni tanlang va xotirjam sayohat qiling.", ru: "Выберите дату, гида и отправляйтесь в путь с уверенностью." },
  "home.bookingCta.button": { en: "Book now", uz: "Bron qiliş", ru: "Забронировать" },
  "nav.cities": { en: "Cities", uz: "Şaharlar", ru: "Города" },
  "nav.tours": { en: "Tours", uz: "Sayohatlar", ru: "Туры" },
  "nav.guides": { en: "Guides", uz: "Hamrohlar", ru: "Гиды" },
  "search.places": { en: "Places", uz: "Joylar", ru: "Места" },

  "nav.explore": { en: "Explore", uz: "Kaşf eting", ru: "Обзор" },
  "nav.howItWorks": { en: "How it works", uz: "Qanday işlaydi", ru: "Как это работает" },
  "nav.becomeGuide": { en: "Become a guide", uz: "Hamroh böling", ru: "Стать гидом" },
  "nav.faq": { en: "FAQ", uz: "FAQ", ru: "FAQ" },
  "nav.guideDashboard": { en: "Guide Dashboard", uz: "Gid kabineti", ru: "Кабинет гида" },
 "nav.wishlist": { en: "Wishlist", uz: "Saralangan", ru: "Избранное" },
 "nav.myAccount": { en: "My account", uz: "Mening hisobim", ru: "Личный кабинет" },
 "nav.myBookings": { en: "My bookings", uz: "Bronlarim", ru: "Мои бронирования" },
  "wishlist.title": { en: "My wishlist", uz: "Saralanganlarim", ru: "Моё избранное" },
  "wishlist.empty": { en: "Tap the heart on any guide, tour or city to save it here.", uz: "Saralaş uçun gid, sayohat yoki şahar yonidagi yurakni bosing.", ru: "Нажмите на сердечко у гида, тура или города, чтобы сохранить его сюда." },
  "wishlist.tabs.guides": { en: "Guides", uz: "Hamrohlar", ru: "Гиды" },
  "wishlist.tabs.tours": { en: "Tours", uz: "Sayohatlar", ru: "Туры" },
  "wishlist.tabs.cities": { en: "Cities", uz: "Şaharlar", ru: "Города" },
  "wishlist.saved": { en: "Saved to wishlist", uz: "Saralanganlarga qöşildi", ru: "Добавлено в избранное" },
  "wishlist.removed": { en: "Removed from wishlist", uz: "Saralanganlardan öçirildi", ru: "Удалено из избранного" },
  "common.menu": { en: "Menu", uz: "Menyu", ru: "Меню" },
  "common.findUs": { en: "Find us:", uz: "Bizni toping:", ru: "Найти нас:" },
  "common.contactUs": { en: "Contact us:", uz: "Aloqa:", ru: "Связаться:" },
  "common.signIn": { en: "Sign in", uz: "Kiriş", ru: "Войти" },
  "common.signOut": { en: "Sign out", uz: "Çiqiş", ru: "Выйти" },
  "common.messages": { en: "Messages", uz: "Xabarlar", ru: "Сообщения" },
  "common.settings": { en: "Account settings", uz: "Hisob sozlamalari", ru: "Настройки аккаунта" },
  "common.admin": { en: "Admin", uz: "Admin", ru: "Админ" },
  "hero.title": { en: "Find your local guide", uz: "Mahalliy hamrohizni toping", ru: "Найдите своего местного гида" },
  "hero.eyebrow": {
    en: "Uzbekistan's trusted guide network",
    uz: "Özbekistonning işonçli hamrohlar tarmoği",
    ru: "Надёжная сеть гидов Узбекистана",
  },
  "hero.scroll": { en: "Explore", uz: "Köriş", ru: "Смотреть" },
  "hero.badge.identity": { en: "Verified identity", uz: "Tasdiqlangan şaxs", ru: "Проверенная личность" },
  "hero.badge.language": { en: "Verified language", uz: "Tasdiqlangan til", ru: "Проверенный язык" },
  "hero.badge.chat": { en: "Direct chat", uz: "Töğridan-töğri çat", ru: "Прямой чат" },
  "hero.badge.booking": { en: "Secure booking", uz: "Xavfsiz bron", ru: "Безопасное бронирование" },
  "hero.badge.reviews": { en: "Trusted reviews", uz: "Işonçli şarhlar", ru: "Надёжные отзывы" },
  "hero.h1": {
    en: "Explore Uzbekistan with locals",
    uz: "Har bir safar uçun işonçli hamroh",
    ru: "Найдите своего надежного спутника",
  },
  "hero.h1sub": {
    en: "Verified guides, unique routes and authentic experiences.",
    uz: "Işonçli gidlar, noyob tajribalar va unutilmas xotiralar.",
    ru: "Увидьте Узбекистан глазами местных.",
  },
  "hero.subtitle": {
    en: "Describe the trip you want. Hamroh AI matches you with a verified local guide.",
    uz: "Qanday sayohat xohlayotganingizni yozing. Hamroh AI sizga tasdiqlangan mahalliy hamrohni topadi.",
    ru: "Опишите желаемую поездку. Hamroh AI подберёт вам проверенного местного гида.",
  },
  "hero.placeholder": {
    en: "e.g. English-speaking food guide for two days…",
    uz: "masalan, ikki kunlik ingliz tilida sözlaşuvçi taom hamrohi…",
    ru: "напр., англоговорящий гид по еде на два дня…",
  },
  "hero.tagline": {
    en: "Powered by Hamroh AI",
    uz: "Hamroh AI bilan işlaydi",
    ru: "Работает на Hamroh AI",
  },
  "hero.suggest.1": { en: "Korean-speaking food guide", uz: "Koreys tilida ovqat hamrohi", ru: "Гид по еде со знанием корейского" },
  "hero.suggest.2": { en: "Sunset photography tour", uz: "Quyoş botişi fotosessiyasi", ru: "Фототур на закате" },
  "hero.suggest.3": { en: "Family-friendly history walk", uz: "Oilaviy tarixiy sayohat", ru: "Историческая прогулка для семьи" },
  "hero.suggest.4": { en: "Half-day artisan workshop", uz: "Yarim kunlik hunarmandlar ustaxonasi", ru: "Мастер-класс на полдня" },

  "hero.bookGuide": { en: "Book a tour", uz: "Tur bron qiliş", ru: "Забронировать тур" },
  "hero.search.title": {
    en: "Find your local companion",
    uz: "Mahalliy hamrohingizni toping",
    ru: "Найдите местного спутника",
  },
  "hero.search.subtitle": {
    en: "Authentic people. Real stories. Unforgettable experiences.",
    uz: "Haqiqiy odamlar. Jonli hikoyalar. Unutilmas tajribalar.",
    ru: "Настоящие люди. Живые истории. Незабываемые впечатления.",
  },
  "hero.search.where": { en: "Where are you going?", uz: "Qayerga bormoqçisiz?", ru: "Куда вы едете?" },
  "hero.search.when": { en: "Select date", uz: "Sanani tanlang", ru: "Выберите дату" },
  "hero.search.guests": { en: "Guests", uz: "Mehmonlar", ru: "Гости" },
  "hero.search.guest_one": { en: "guest", uz: "mehmon", ru: "гость" },
  "hero.search.guest_other": { en: "guests", uz: "mehmon", ru: "гостей" },
  "hero.search.button": { en: "Search", uz: "Qidiriş", ru: "Найти" },
  "hero.search.describe": {
    en: "Describe your trip…",
    uz: "Sayohatingizni tasvirlang…",
    ru: "Опишите поездку…",
  },
  "hero.search.placeholder1": {
    en: "Find your local companion",
    uz: "Mahalliy hamroh toping",
    ru: "Найдите местного гида",
  },
  "hero.search.placeholder2": {
    en: "Travel with trusted locals",
    uz: "Işonçli hamroh bilan",
    ru: "С проверенным местным",
  },
  "hero.search.placeholder3": {
    en: "Describe your trip…",
    uz: "Sayohatingizni tasvirlang…",
    ru: "Опишите поездку…",
  },
  "hero.search.from": { en: "From", uz: "Dan", ru: "С" },
  "hero.search.to": { en: "To", uz: "Gaça", ru: "По" },

  "search.title": { en: "Find your guide", uz: "Hamrohingizni toping", ru: "Найдите своего гида" },
  "search.yourRequest": { en: "Your request", uz: "Sizning sörovingiz", ru: "Ваш запрос" },
  "search.askAi": { en: "Ask AI about this trip", uz: "AI'dan sörang", ru: "Спросить AI об этой поездке" },
  "search.noResults": { en: "No guides match your filters yet — try widening your search.", uz: "Filtrlaringizga mos hamroh topilmadi — qidiruvni kengaytiring.", ru: "По вашим фильтрам гидов пока нет — попробуйте расширить поиск." },
  "search.filters.dates": { en: "Dates", uz: "Sanalar", ru: "Даты" },
  "search.filters.guests": { en: "Guests", uz: "Mehmonlar", ru: "Гости" },
  "search.filters.language": { en: "Language", uz: "Til", ru: "Язык" },
  "search.filters.instant": { en: "Instant book", uz: "Tezkor bron", ru: "Мгновенное бронирование" },
  "search.filters.allCategories": { en: "All categories", uz: "Barça toifalar", ru: "Все категории" },
  "search.filters.allLanguages": { en: "All languages", uz: "Barça tillar", ru: "Все языки" },
  "search.mode.ai": { en: "AI answer", uz: "AI javobi", ru: "Ответ AI" },
  "search.mode.manual": { en: "Manual search", uz: "Qölda qidiruv", ru: "Ручной поиск" },
  "search.mode.hint": {
    en: "Prefer filters? Switch to manual search with cities, dates and categories.",
    uz: "Filtrlar yoqadimi? Şaharlar, sanalar va toifalar böyiça qölda qidiruvga öting.",
    ru: "Хотите фильтры? Переключитесь на ручной поиск по городам, датам и категориям.",
  },

  "ai.newSearch": { en: "New search", uz: "Yangi qidiruv", ru: "Новый поиск" },
  "ai.recent": { en: "Recent", uz: "Sönggi", ru: "Недавние" },
  "ai.noSearches": { en: "No searches yet", uz: "Hozirça qidiruvlar yöq", ru: "Пока нет поисков" },
  "ai.backToSite": { en: "Back to site", uz: "Saytga qaytiş", ru: "Вернуться на сайт" },
  "ai.home": { en: "Home", uz: "Boş sahifa", ru: "Главная" },
  "ai.loading": { en: "Loading…", uz: "Yuklanmoqda…", ru: "Загрузка…" },
  "ai.deleteThread": { en: "Delete thread", uz: "Suhbatni öçiriş", ru: "Удалить чат" },
  "ai.findGuide": { en: "Find your perfect guide", uz: "Özingizga mos hamrohni toping", ru: "Найдите идеального гида" },
  "ai.describeTrip": { en: "Describe the trip you want — language, city, vibe, budget.", uz: "Sayohatingizni tasvirlab bering — til, şahar, uslub, byudjet.", ru: "Опишите поездку — язык, город, стиль, бюджет." },
  "ai.thinking": { en: "Thinking…", uz: "Öylanmoqda…", ru: "Думаю…" },
  "ai.placeholder": { en: "Ask about guides, cities, languages…", uz: "Hamrohlar, şaharlar, tillar haqida sörang…", ru: "Спросите о гидах, городах, языках…" },
  "ai.send": { en: "Send", uz: "Yuboriş", ru: "Отправить" },
  "ai.footer": { en: "Hamroh AI · Recommendations from our verified guide catalog", uz: "Hamroh AI · Tasdiqlangan hamrohlar katalogidan tavsiyalar", ru: "Hamroh AI · Рекомендации из каталога проверенных гидов" },
  "ai.suggestion.1": { en: "Korean-speaking guide for food tours", uz: "Ovqat sayohatlari uçun koreys tilida sözlaşuvçi hamroh", ru: "Гид со знанием корейского для гастротуров" },
  "ai.suggestion.2": { en: "Sunset photography tour with a local", uz: "Mahalliy hamroh bilan quyoş botişi fotosayohati", ru: "Фототур на закате с местным гидом" },
  "ai.suggestion.3": { en: "Family-friendly history walking guide", uz: "Oilaviy tarix sayr hamrohi", ru: "Семейный гид по историческим прогулкам" },
  "ai.suggestion.4": { en: "Half-day artisan workshop with English-speaking guide", uz: "Ingliz tilida sözlaşuvçi hamroh bilan yarim kunlik hunarmandçilik ustaxonasi", ru: "Полдневный мастер-класс ремесленника с англоговорящим гидом" },


  "hero.search.aiHint": {
    en: "Powered by Hamroh AI — we'll match you with the perfect guide.",
    uz: "Hamroh AI yordamida — sizga eng mos hamrohni topamiz.",
    ru: "На базе Hamroh AI — подберём для вас идеального гида.",
  },
  "hero.becomeGuide": { en: "Become a guide", uz: "Hamroh böliş", ru: "Стать гидом" },
  "hero.stats.guides": { en: "verified guides", uz: "tasdiqlangan hamroh", ru: "проверенных гидов" },
  "hero.stats.cities": { en: "cities", uz: "şahar", ru: "городов" },
  "hero.stats.travelers": { en: "happy travelers", uz: "mamnun sayohatçi", ru: "довольных путешественников" },
  "hero.welcome": { en: "Welcome", uz: "Xuş kelibsiz", ru: "Добро пожаловать" },
  "hero.welcome.guest": { en: "Welcome, traveler", uz: "Xuş kelibsiz, sayohatçi", ru: "Добро пожаловать, путешественник" },
  "hero.welcome.sub": { en: "Your Silk Road begins here", uz: "Sizning Ipak yölingiz şu yerda boşlanadi", ru: "Ваш Шёлковый путь начинается здесь" },
  "weather.sunny": { en: "Sunny", uz: "Quyoşli", ru: "Солнечно" },
  "weather.cloudy": { en: "Cloudy", uz: "Bulutli", ru: "Облачно" },
  "weather.fog": { en: "Fog", uz: "Tuman", ru: "Туман" },
  "weather.rain": { en: "Rain", uz: "Yomğir", ru: "Дождь" },
  "weather.snow": { en: "Snow", uz: "Qor", ru: "Снег" },
  "weather.showers": { en: "Showers", uz: "Yomğirli", ru: "Ливень" },
  "weather.storm": { en: "Storm", uz: "Momoqaldiroq", ru: "Гроза" },
  "weather.humidity": { en: "Humidity", uz: "Namlik", ru: "Влажность" },


 "spot.whatsNew": { en: "Spotlight", uz: "Spotlight", ru: "Spotlight" },
 "spot.newExperience.label": { en: "New experience", uz: "Yangi tajriba", ru: "Новинка" },
 "spot.newGuide.label": { en: "New experience", uz: "Yangi tajriba", ru: "Новинка" },
 "spot.newRoute.label": { en: "New experience", uz: "Yangi tajriba", ru: "Новинка" },
 "spot.news.label": { en: "New experience", uz: "Yangi tajriba", ru: "Новинка" },
 "spot.newTour.label": { en: "New experience", uz: "Yangi tajriba", ru: "Новинка" },
 "spot.badge.new": { en: "New", uz: "Yangi", ru: "Новое" },
 "spot.badge.featured": { en: "Featured", uz: "Tanlangan", ru: "Рекомендуем" },
 "spot.badge.trending": { en: "Trending", uz: "Trendda", ru: "В тренде" },
 "spot.badge.limited": { en: "Limited availability", uz: "Çeklangan", ru: "Мест мало" },
 "spot.cta.view": { en: "View experience", uz: "Tajribani köriş", ru: "Смотреть" },
  "spot.aral.title": { en: "Aral Sea tours from Nukus", uz: "Nukusdan Orol dengiziga sayohatlar", ru: "Туры к Аральскому морю из Нукуса" },
  "spot.aral.desc": { en: "First guide covering the dried seabed and ship graveyard", uz: "Qurigan dengiz tubi va kemalar qabristoni böylab birinçi hamroh", ru: "Первый гид по высохшему дну и кладбищу кораблей" },
  "spot.samarkand.title": { en: "Sunset photography in Samarkand", uz: "Samarqandda quyoş botişi fotosessiyasi", ru: "Фототур на закате в Самарканде" },
  "spot.samarkand.desc": { en: "Three-hour route through Registan and rooftop viewpoints", uz: "Registon va tom usti manzaralari böylab uç soatlik yönaliş", ru: "Трёхчасовой маршрут по Регистану и крышам с видом" },
  "spot.aziz.title": { en: "Meet Aziz — local foodie from Bukhara", uz: "Buxorolik mahalliy oşpaz Aziz bilan tanişing", ru: "Знакомьтесь — Азиз, фуди из Бухары" },
  "spot.aziz.desc": { en: "Hidden plov spots and family-run teahouses", uz: "Yaşirin oş joylari va oilaviy çoyxonalar", ru: "Скрытые места с пловом и семейные чайханы" },

  "trust.verified": { en: "Verified identity", uz: "Tasdiqlangan şaxs", ru: "Проверенная личность" },
  "trust.language": { en: "Verified language", uz: "Tasdiqlangan til", ru: "Проверенный язык" },
  "trust.directChat": { en: "Direct chat", uz: "Töğridan-töğri çat", ru: "Чат напрямую" },
  "trust.secureBooking": { en: "Secure booking", uz: "Xavfsiz bron", ru: "Безопасная бронь" },
  "trust.trustedReviews": { en: "Only trusted reviews", uz: "Faqat işonçli şarhlar", ru: "Только проверенные отзывы" },
  "trust.rated": { en: "Rated by travelers", uz: "Sayohatçilar baholagan", ru: "Оценено путешественниками" },

  "how.title": { en: "How it works", uz: "Qanday işlaydi", ru: "Как это работает" },
  "how.subtitle": { en: "Three steps to your local guide", uz: "Hamrohingizgaça uç qadam", ru: "Три шага до вашего гида" },
  "how.step1.title": { en: "Tell us your trip", uz: "Sayohatingizni yozing", ru: "Опишите поездку" },
  "how.step1.desc": { en: "Describe what you want in your own words — Hamroh AI gets it.", uz: "Öz sözlaringiz bilan tuşuntiring — Hamroh AI tuşunadi.", ru: "Расскажите своими словами — Hamroh AI поймёт." },
  "how.step2.title": { en: "Get matched", uz: "Mos hamroh", ru: "Получите подбор" },
  "how.step2.desc": { en: "We hand-pick verified locals who fit your trip and language.", uz: "Sayohatingiz va tilingizga mos tasdiqlangan hamrohlarni tanlaymiz.", ru: "Подбираем проверенных гидов под вашу поездку и язык." },
  "how.step3.title": { en: "Book & chat", uz: "Bron qiling", ru: "Бронируйте и общайтесь" },
  "how.step3.desc": { en: "Confirm your dates and message your guide directly.", uz: "Sanani tasdiqlang va hamroh bilan boğlaning.", ru: "Подтвердите даты и пишите гиду напрямую." },

  "featured.title": { en: "Meet companions", uz: "Hamrohlar bilan tanişing", ru: "Познакомьтесь со спутниками" },
  "featured.subtitle": { en: "Hand-picked locals with the best reviews", uz: "Eng yaxşi şarhli mahalliylar", ru: "Локалы с лучшими отзывами" },
  "featured.viewAll": { en: "View all guides", uz: "Hammasini köriş", ru: "Все гиды" },
  "topTours.title": { en: "Top tours", uz: "Top sayohatlar", ru: "Топ туры" },
  "topTours.subtitle": { en: "Curated routes with verified local guides", uz: "Tasdiqlangan hamrohlar bilan tanlangan yönalişlar", ru: "Подборка маршрутов с проверенными гидами" },
 "topTours.viewAll": { en: "View all tours", uz: "Barça sayohatlar", ru: "Все туры" },
 "topTours.all": { en: "All", uz: "Hammasi", ru: "Все" },

  "cities.title": { en: "Popular cities", uz: "Maşhur şaharlar", ru: "Популярные города" },
  "cities.subtitle": { en: "Pick a destination and meet your guide", uz: "Yönalişni tanlang va hamroh toping", ru: "Выберите город и найдите гида" },


  "reviews.title": { en: "Loved by travelers", uz: "Sayohatçilar yaxşi köradi", ru: "Путешественники нас любят" },
  "reviews.subtitle": { en: "Real stories from real trips", uz: "Haqiqiy sayohatlardan haqiqiy hikoyalar", ru: "Реальные истории из реальных поездок" },
  "reviews.about": { en: "about", uz: "haqida", ru: "о гиде" },

  "cta.title": { en: "Got stories to tell?\nBecome a guide in 5 minutes", uz: "Aytadigan hikoyalaringiz bormi?\n5 daqiqada hamroh böling", ru: "Есть что рассказать?\nСтань гидом за 5 минут" },
  "cta.subtitle": { en: "Join Hamroh, explore yourself", uz: "Hamroh'ga qöşiling, özingizni kaşf eting", ru: "Присоединяйтесь к Hamroh, откройте себя" },
  "cta.button": { en: "Become a guide", uz: "Hamroh böliş", ru: "Стать гидом" },

  "banner.guide.title": { en: "Got stories to tell?\nBecome a guide in 5 minutes", uz: "Aytadigan hikoyalaringiz bormi?\n5 daqiqada hamroh böling", ru: "Есть что рассказать?\nСтань гидом за 5 минут" },
  "banner.guide.points": { en: "Share your city.\nEarn money.\nMeet travelers.", uz: "Şaharingizni ulaşing.\nPul toping.\nSayohatçilar bilan tanişing.", ru: "Делись своим городом.\nЗарабатывай.\nЗнакомься с путешественниками." },
  "banner.guide.button": { en: "Apply Now", uz: "Ariza topşiriş", ru: "Подать заявку" },

  "banner.bookTour.label": { en: "Find your trip", uz: "Sayohatingizni toping", ru: "Найдите свою поездку" },
  "banner.bookTour.title": { en: "Book a tour", uz: "Tur bron qiliş", ru: "Забронировать тур" },
  "banner.bookTour.subtitle": { en: "Search verified guides and tours by city, date and language.", uz: "Şahar, sana va til böyiça tasdiqlangan hamrohlar va sayohatlarni qidiring.", ru: "Ищите проверенных гидов и туры по городу, дате и языку." },

  "browse.title": { en: "Browse by interest", uz: "Qiziqiş böyiça izlaş", ru: "По интересам" },
  "browse.subtitle": { en: "Find a guide for what you love", uz: "Sevimli mavzuingiz böyiça hamroh toping", ru: "Найдите гида под ваши интересы" },

  "explore.section.title": { en: "Explore", uz: "Kaşf eting", ru: "Обзор" },
  "explore.section.subtitle": { en: "Everything you need — all in one place.", uz: "Sizga kerak bölgan hamma narsa — bir joyda.", ru: "Всё, что вам нужно — в одном месте." },
  "explore.tabs.guides": { en: "Guides", uz: "Hamrohlar", ru: "Гиды" },
  "explore.tabs.tours": { en: "Tours", uz: "Sayohatlar", ru: "Туры" },
  "explore.tabs.places": { en: "Places", uz: "Joylar", ru: "Места" },
  "explore.tabs.reels": { en: "Reels", uz: "Reels", ru: "Reels" },
  "explore.tabs.articles": { en: "Articles", uz: "Maqolalar", ru: "Статьи" },
  "explore.tabs.spotlight": { en: "Spotlight", uz: "Spotlight", ru: "Спотлайт" },
  "explore.tabs.cities": { en: "Popular cities", uz: "Maşhur şaharlar", ru: "Популярные города" },
  "explore.tabs.explore": { en: "Explore", uz: "Kaşf eting", ru: "Обзор" },


  "cat.locals-favourite": { en: "Local's favourite", uz: "Mahalliylar tanlovi", ru: "Выбор местных" },
  "cat.city-tours": { en: "City Tours", uz: "Şahar sayohatlari", ru: "Городские туры" },
  "cat.food-culture": { en: "Food & Culture", uz: "Taom va madaniyat", ru: "Еда и культура" },
  "cat.nature-adventure": { en: "Nature & Adventure", uz: "Tabiat va sarguzaşt", ru: "Природа и приключения" },
  "cat.local-life": { en: "Local Life", uz: "Mahalliy hayot", ru: "Местная жизнь" },
  "cat.history-heritage": { en: "History & Heritage", uz: "Tarix va meros", ru: "История и наследие" },

  "footer.about": { en: "About", uz: "Biz haqimizda", ru: "О нас" },
  "footer.contact": { en: "Contact", uz: "Aloqa", ru: "Контакты" },
  "footer.terms": { en: "Terms", uz: "Şartlar", ru: "Условия" },
  "footer.privacy": { en: "Privacy", uz: "Maxfiylik", ru: "Конфиденциальность" },
  "footer.refunds": { en: "Refunds", uz: "Pulni qaytariş", ru: "Возвраты" },
  "footer.deleteAccount": { en: "Delete account", uz: "Hisobni öçiriş", ru: "Удаление аккаунта" },
  "footer.tagline": { en: "Operated by Ark Labs MChJ", uz: "Ark Labs MChJ tomonidan boşqariladi", ru: "Оператор — Ark Labs MChJ" },
  "payments.accepted": { en: "We accept", uz: "Tölov qabul qilamiz", ru: "Принимаем к оплате" },

  "tours.title": { en: "Tours", uz: "Sayohatlar", ru: "Туры" },
  "tours.subtitle": { en: "Curated routes led by verified local guides", uz: "Tasdiqlangan mahalliy hamrohlar olib boradigan tanlangan yönalişlar", ru: "Подборка маршрутов с проверенными местными гидами" },
  "tours.priceFrom": { en: "from", uz: "boşlab", ru: "от" },
  "tours.pricePerLanguage": { en: "Price per language", uz: "Har bir til uçun narx", ru: "Цена по языкам" },
  "tours.person": { en: "person", uz: "kişi", ru: "чел." },
  "tours.priceForGroup": { en: "Price for the whole group", uz: "Butun guruh uçun narx", ru: "Цена за всю группу" },
  "tours.upTo": { en: "up to {n}", uz: "{n} kişigaça", ru: "до {n}" },
  "tours.wholeTour": { en: "Whole tour", uz: "Butun sayohat", ru: "Весь тур" },
  "tours.perPerson": { en: "per adult", uz: "har bir katta uçun", ru: "за взрослого" },
  "tours.people": { en: "people", uz: "kişi", ru: "человек" },
  "tours.upToGuests": { en: "Up to {n} guests", uz: "{n} mehmongaça", ru: "До {n} гостей" },
  "tours.languageSurcharge": { en: "+{p}% for {lang}", uz: "{lang} uçun +{p}%", ru: "+{p}% за {lang}" },
  "tours.duration": { en: "Duration", uz: "Davomiyligi", ru: "Длительность" },
  "tours.hours": { en: "h", uz: "soat", ru: "ч" },
  "tours.guides": { en: "Guides", uz: "Hamrohlar", ru: "Гиды" },
  "tours.yourGuide": { en: "Your guide", uz: "Sizning hamrohingiz", ru: "Ваш гид" },
  "tours.included": { en: "What's included", uz: "Nimani öz içiga oladi", ru: "Что включено" },
  "tours.notIncluded": { en: "Not included", uz: "Kirmaydi", ru: "Не включено" },
  "tours.highlights": { en: "Highlights", uz: "Asosiy joylari", ru: "Главное" },
  "tours.book": { en: "Book this tour", uz: "Sayohatni bron qiliş", ru: "Забронировать тур" },
  "tours.allCities": { en: "All cities", uz: "Barça şaharlar", ru: "Все города" },
  "tours.allCategories": { en: "All categories", uz: "Barça toifalar", ru: "Все категории" },
  "tours.allLanguages": { en: "All languages", uz: "Barça tillar", ru: "Все языки" },

  "tours.by": { en: "by", uz: "hamroh", ru: "гид" },
  "tours.transport": { en: "transport", uz: "transport", ru: "транспорт" },
  "tours.loading": { en: "Loading…", uz: "Yuklanmoqda…", ru: "Загрузка…" },
  "tours.empty": { en: "No tours yet. Check back soon.", uz: "Hozirça sayohatlar yöq.", ru: "Туров пока нет. Загляните позже." },
  "tours.backToList": { en: "← All tours", uz: "← Barça sayohatlar", ru: "← Все туры" },
  "tours.similar": { en: "Similar tours", uz: "Öxşaş sayohatlar", ru: "Похожие туры" },

  "book.cta": { en: "Book", uz: "Bron", ru: "Бронь" },

  "why.title": { en: "Why Hamroh", uz: "Nega Hamroh", ru: "Почему Hamroh" },
  "why.subtitle": { en: "Everything you need for a safe, memorable trip", uz: "Xavfsiz va esda qoladigan sayohat uçun kerakli barça narsa", ru: "Всё для безопасной и яркой поездки" },
  "why.verified.title": { en: "Verified locals", uz: "Tasdiqlangan mahalliylar", ru: "Проверенные местные" },
  "why.verified.desc": { en: "Every guide is ID-checked and reviewed by our team.", uz: "Har bir hamrohning hujjatlari va şarhlari tekşirilgan.", ru: "Каждый гид проходит проверку документов и отзывов." },
  "why.chat.title": { en: "Direct chat", uz: "Töğridan-töğri çat", ru: "Чат напрямую" },
  "why.chat.desc": { en: "Talk to your guide before you book — no middlemen.", uz: "Bron qilişdan oldin hamroh bilan suhbatlaşing — vositaçisiz.", ru: "Общайтесь с гидом до бронирования — без посредников." },
  "why.pay.title": { en: "Clear payment", uz: "Tuşunarli tölov", ru: "Понятная оплата" },
  "why.pay.desc": { en: "Pay the guide in cash on the day of the tour.", uz: "Hamrohga tur kuni naqd tölaysiz.", ru: "Платите гиду наличными в день тура." },
  "why.cancel.title": { en: "Free cancellation", uz: "Bepul bekor qiliş", ru: "Бесплатная отмена" },
  "why.cancel.desc": { en: "Plans change. Cancel for free up to 48 hours before your tour.", uz: "Rejalar özgaradi. Sayohatdan 48 soat oldin bepul bekor qiling.", ru: "Планы меняются. Отмените бесплатно за 48 часов до тура." },


  "book.eyebrow": { en: "Browse & book", uz: "Tanlang va bron qiling", ru: "Выберите и забронируйте" },
  "book.title": { en: "Book an experience", uz: "Tajribangizni bron qiling", ru: "Забронируйте свой опыт" },
  "book.subtitle": {
    en: "Pick a country, city or interest — we'll show matching guides and tours.",
    uz: "Mamlakat, şahar yoki qiziqişni tanlang — mos hamrohlar va sayohatlarni körsatamiz.",
    ru: "Выберите страну, город или интерес — покажем подходящих гидов и туры.",
  },
  "book.country": { en: "Country", uz: "Mamlakat", ru: "Страна" },
  "book.city": { en: "City", uz: "Şahar", ru: "Город" },
  "book.interest": { en: "Interest", uz: "Qiziqiş", ru: "Интерес" },
  "book.anyCountry": { en: "Any country", uz: "Har qanday mamlakat", ru: "Любая страна" },
  "book.anyCity": { en: "Any city", uz: "Har qanday şahar", ru: "Любой город" },
  "book.anyInterest": { en: "Any interest", uz: "Har qanday qiziqiş", ru: "Любой интерес" },
  "book.searchCity": { en: "Search cities…", uz: "Şaharlarni qidiriş…", ru: "Поиск города…" },
  "book.searchInterest": { en: "Search interests…", uz: "Qiziqişlarni qidiriş…", ru: "Поиск интереса…" },
  "book.noCity": { en: "No cities found.", uz: "Şaharlar topilmadi.", ru: "Города не найдены." },
  "book.noInterest": { en: "No interests found.", uz: "Qiziqişlar topilmadi.", ru: "Интересы не найдены." },
  "book.tab.all": { en: "All", uz: "Hammasi", ru: "Все" },
  "book.tab.guides": { en: "Guides", uz: "Hamrohlar", ru: "Гиды" },
  "book.tab.tours": { en: "Tours", uz: "Sayohatlar", ru: "Туры" },
  "book.noResults": {
    en: "Nothing matches yet — try a different city or interest.",
    uz: "Mos keladigan natija yöq — boşqa şahar yoki qiziqişni sinab köring.",
    ru: "Ничего не найдено — попробуйте другой город или интерес.",
  },
  "book.clearAll": { en: "Clear all filters", uz: "Filtrlarni tozalaş", ru: "Сбросить фильтры" },
  "book.autoDetected": { en: "Suggested by your location", uz: "Sizning joylaşuvingiz böyiça", ru: "Подобрано по вашему местоположению" },
  "book.change": { en: "change", uz: "özgartiriş", ru: "изменить" },

  // Language names — keyed by lowercased English name
  "lang.english": { en: "English", uz: "Ingliz", ru: "Английский" },
  "lang.russian": { en: "Russian", uz: "Rus", ru: "Русский" },
  "lang.uzbek": { en: "Uzbek", uz: "Özbek", ru: "Узбекский" },
  "lang.tajik": { en: "Tajik", uz: "Tojik", ru: "Таджикский" },
  "lang.kazakh": { en: "Kazakh", uz: "Qozoq", ru: "Казахский" },
  "lang.kyrgyz": { en: "Kyrgyz", uz: "Qirğiz", ru: "Киргизский" },
  "lang.turkish": { en: "Turkish", uz: "Turk", ru: "Турецкий" },
  "lang.arabic": { en: "Arabic", uz: "Arab", ru: "Арабский" },
  "lang.persian": { en: "Persian", uz: "Fors", ru: "Персидский" },
  "lang.french": { en: "French", uz: "Frantsuz", ru: "Французский" },
  "lang.german": { en: "German", uz: "Nemis", ru: "Немецкий" },
  "lang.spanish": { en: "Spanish", uz: "Ispan", ru: "Испанский" },
  "lang.italian": { en: "Italian", uz: "Italyan", ru: "Итальянский" },
  "lang.chinese": { en: "Chinese", uz: "Xitoy", ru: "Китайский" },
  "lang.japanese": { en: "Japanese", uz: "Yapon", ru: "Японский" },
  "lang.korean": { en: "Korean", uz: "Koreys", ru: "Корейский" },

  // Become a guide — onboarding
  "bg.toMain": { en: "Back to home", uz: "Boş sahifaga", ru: "На главную" },
  "bg.thanksTitle": { en: "Thanks for your application!", uz: "Arizangiz uçun rahmat!", ru: "Спасибо за заявку!" },
  "bg.step": { en: "Step", uz: "Qadam", ru: "Шаг" },
  "bg.of": { en: "of", uz: "/", ru: "из" },
  "bg.back": { en: "Back", uz: "Orqaga", ru: "Назад" },
  "bg.next": { en: "Next", uz: "Keyingi", ru: "Далее" },
  "bg.start": { en: "Start", uz: "Boşlaş", ru: "Начать" },
  "bg.submit": { en: "Submit application", uz: "Arizani yuboriş", ru: "Отправить заявку" },
  "bg.submitting": { en: "Sending…", uz: "Yuborilmoqda…", ru: "Отправка…" },
  "bg.applicationSent": { en: "Application sent", uz: "Ariza yuborildi", ru: "Заявка отправлена" },
  "bg.sthWrong": { en: "Something went wrong", uz: "Nimadir xato ketdi", ru: "Что-то пошло не так" },
  "bg.formCheck": { en: "Please check the form", uz: "Iltimos, formani tekşiring", ru: "Проверьте форму" },
  "bg.remove": { en: "Remove", uz: "Öçiriş", ru: "Убрать" },

  "bg.s0.title": { en: "Hi! Become a guide on Hamroh", uz: "Salom! Hamrohda hamroh böling", ru: "Привет! Станьте гидом на Hamroh" },
  "bg.s0.sub": { en: "It takes 3–5 minutes. Tell us about yourself and add photos — we'll help with the \"about\" text.", uz: "Bu 3–5 daqiqa oladi. Özingiz haqida gapiring va rasm qöşing — \"özim haqimda\" matnida yordam beramiz.", ru: "Это займёт 3–5 минут. Расскажите о себе и добавьте фото — мы поможем с текстом «о себе»." },
  "bg.s0.b1": { en: "A few simple questions", uz: "Bir neçta oddiy savollar", ru: "Несколько простых вопросов" },
  "bg.s0.b2": { en: "AI helps write your \"about\"", uz: "AI \"özim haqimda\" yozişga yordam beradi", ru: "AI поможет написать «о себе»" },
  "bg.s0.b3": { en: "Take photos right from your camera", uz: "Rasmlarni kameradan töğridan-töğri oling", ru: "Сделайте фото прямо с камеры" },
  "bg.s0.remTitle": { en: "Before you start", uz: "Boşlaşdan oldin", ru: "Прежде чем начать" },
  "bg.s0.rem1": { en: "Have your passport or ID ready", uz: "Pasport yoki ID-kartangiz tayyor bölsin", ru: "Имейте при себе паспорт или удостоверение личности" },
  "bg.s0.rem3": { en: "You will need a microphone for the language test", uz: "Til testi uçun mikrofon kerak böladi", ru: "Для языкового теста понадобится микрофон" },
  "bg.s0.rem4": { en: "Prepare a few photos of your city or tours", uz: "Şaharingiz yoki sayohatlaringizdan bir neçta rasm tayyorlang", ru: "Подготовьте несколько фотографий вашего города или туров" },

  "bg.s1.title": { en: "How can we reach you?", uz: "Siz bilan qanday boğlansak böladi?", ru: "Как с вами связаться?" },
  "bg.s1.hint": { en: "Fill in name, email and phone", uz: "Ism, email va telefonni töldiring", ru: "Заполните имя, email и телефон" },
  "bg.s1.fullName": { en: "Full name", uz: "Ism va familiya", ru: "Имя и фамилия" },
  "bg.s1.namePh": { en: "Alisher Karimov", uz: "Alişer Karimov", ru: "Алишер Каримов" },
  "bg.s1.email": { en: "Email", uz: "Email", ru: "Email" },
  "bg.s1.phone": { en: "Phone", uz: "Telefon", ru: "Телефон" },
  "bg.s1.telegram": { en: "Telegram (optional)", uz: "Telegram (ixtiyoriy)", ru: "Telegram (необязательно)" },

  "bg.s2.title": { en: "Where are you and how long have you been guiding?", uz: "Qayerdansiz va qança vaqtdan beri ekskursiya ötkazasiz?", ru: "Откуда вы и как давно водите?" },
  "bg.s2.hint": { en: "Pick a city and years of experience", uz: "Şahar va tajriba yillarini körsating", ru: "Укажите город и опыт" },
  "bg.s2.city": { en: "City", uz: "Şahar", ru: "Город" },
  "bg.s2.cityPick": { en: "Choose a city…", uz: "Şaharni tanlang…", ru: "Выберите город…" },
  "bg.s2.cityOther": { en: "Other", uz: "Boşqa", ru: "Другой" },
  "bg.s2.cityPh": { en: "Samarkand", uz: "Samarqand", ru: "Самарканд" },
  "bg.s2.years": { en: "Years of experience", uz: "Tajriba yillari", ru: "Лет опыта" },

  "bg.s3.title": { en: "What languages do you guide in?", uz: "Qaysi tillarda ekskursiya ötkazasiz?", ru: "На каких языках водите туры?" },
  "bg.s3.hint": { en: "Choose at least one language", uz: "Kamida bitta tilni tanlang", ru: "Выберите хотя бы один язык" },
  "bg.s3.loading": { en: "Loading…", uz: "Yuklanmoqda…", ru: "Загрузка…" },
  "bg.s3.addOwn": { en: "Don't see your language? Add your own", uz: "Tilingiz yöqmi? Özingizniki qöşing", ru: "Нет вашего языка? Добавьте свой" },
  "bg.s3.addOwnHint": { en: "Admin will add it to the shared list later", uz: "Admin keyinroq uni umumiy röyxatga qöşadi", ru: "Админ затем добавит его в общий список" },
  "bg.s3.otherPh": { en: "e.g. Türkçe, 한국어, Tojik…", uz: "Masalan: Türkçe, 한국어, Tojik…", ru: "Напр. Türkçe, 한국어, Tojik…" },
  "bg.s3.add": { en: "Add", uz: "Qöşiş", ru: "Добавить" },

  "bg.lt.title": { en: "Quick voice test", uz: "Tezkor ovozli test", ru: "Быстрый голосовой тест" },
  "bg.lt.sub": { en: "Record a short voice sample in each language you chose. Our AI will check your level — this helps travelers trust your profile.", uz: "Tanlagan har bir tilda qisqa ovozli namuna yozing. AI sizning darajangizni baholaydi — bu sayohatçilarga işonç beradi.", ru: "Запишите короткий голосовой ответ на каждом выбранном языке. AI оценит ваш уровень — это повысит доверие путешественникам." },
  "bg.lt.hint": { en: "Please record (or skip) every selected language to continue.", uz: "Davom etiş uçun har bir tanlangan tilda yozing yoki ötkazib yuboring.", ru: "Запишите или пропустите каждый язык, чтобы продолжить." },
  "bg.lt.prompt": { en: "Speak for ~30 seconds in {lang}: tell us who you are, your favourite place in your city, and why travelers love you.", uz: "{lang} tilida ~30 soniya gapiring: özingiz kimligingizni, şahringizdagi sevimli joyingizni va sayohatçilar nima uçun sizni yaxşi körişini ayting.", ru: "Говорите ~30 секунд на {lang}: расскажите кто вы, ваше любимое место в городе и за что вас любят путешественники." },
  "bg.lt.start": { en: "Start recording", uz: "Yozişni boşlaş", ru: "Начать запись" },
  "bg.lt.stop": { en: "Stop", uz: "Töxtatiş", ru: "Остановить" },
  "bg.lt.rerecord": { en: "Record again", uz: "Qayta yoziş", ru: "Перезаписать" },
  "bg.lt.submit": { en: "Submit for AI check", uz: "AI tekşiruviga yuboriş", ru: "Отправить на AI-проверку" },
  "bg.lt.checking": { en: "AI is listening…", uz: "AI tinglamoqda…", ru: "AI слушает…" },
  "bg.lt.recording": { en: "Recording…", uz: "Yozilmoqda…", ru: "Запись…" },
  "bg.lt.level": { en: "Level", uz: "Daraja", ru: "Уровень" },
  "bg.lt.skip": { en: "Skip this language", uz: "Bu tilni ötkazib yuboriş", ru: "Пропустить язык" },
  "bg.lt.tooShort": { en: "Recording is too short — speak for at least 5 seconds.", uz: "Yozuv juda qisqa — kamida 5 soniya gapiring.", ru: "Запись слишком короткая — говорите минимум 5 секунд." },
  "bg.lt.micFail": { en: "Couldn't access microphone. Please allow microphone access.", uz: "Mikrofonga kirib bölmadi. Iltimos, ruxsat bering.", ru: "Не удалось получить доступ к микрофону. Разрешите доступ." },
  "bg.lt.assessFail": { en: "AI check failed — try again", uz: "AI tekşiruvi bajarilmadi — qayta urinib köring", ru: "AI-проверка не удалась — попробуйте ещё раз" },
  "bg.lt.transcript": { en: "What AI heard", uz: "AI eşitgan matn", ru: "Что услышал AI" },
  "bg.rv.languageTests": { en: "Language tests", uz: "Til testlari", ru: "Языковые тесты" },


  "bg.s4.title": { en: "What do you specialise in?", uz: "Sizning mutaxassisligingiz nima?", ru: "Чем вы специализируетесь?" },
  "bg.s4.hint": { en: "Describe your specialisation", uz: "Mutaxassisligingizni yozing", ru: "Опишите вашу специализацию" },
  "bg.s4.categories": { en: "Categories (multiple)", uz: "Toifalar (bir neçta)", ru: "Категории (можно несколько)" },
  "bg.s4.specLabel": { en: "Short specialisation", uz: "Qisqaça mutaxassislik", ru: "Коротко о специализации" },
  "bg.s4.specPh": { en: "Food tours, history, architecture…", uz: "Gastro sayohatlar, tarix, me'morçilik…", ru: "Гастротуры, история, архитектура…" },

  "bg.s5.title": { en: "Tell us about yourself — AI will help", uz: "Özingiz haqida gapiring — AI yordam beradi", ru: "Расскажите о себе — AI поможет" },
  "bg.s5.sub": { en: "Answer 3 short questions and AI will draft your text. You can edit it after.", uz: "3 ta qisqa savolga javob bering va AI matn yozadi. Keyin uni tahrirlaşingiz mumkin.", ru: "Ответьте в двух словах на 3 вопроса, и AI составит черновик. Вы сможете его отредактировать." },
  "bg.s5.hint": { en: "Generate or write the \"about\" text (min 20 chars)", uz: "\"Özim haqimda\" matnini yarating yoki yozing (kamida 20 belgi)", ru: "Сгенерируйте или напишите текст «о себе» (минимум 20 символов)" },
  "bg.s5.q1": { en: "What will you definitely show guests?", uz: "Mehmonlarga nimani albatta körsatasiz?", ru: "Что вы обязательно покажете гостям?" },
  "bg.s5.q1ph": { en: "e.g. sunrise at Registan, grandpa's tea house…", uz: "Masalan: Registonda quyoş çiqişi, bobomning çoyxonasi…", ru: "Например: рассвет на Регистане, чайхану дедушки…" },
  "bg.s5.q2": { en: "How do you run your tours?", uz: "Ekskursiyalarni qanday ötkazasiz?", ru: "Как вы ведёте туры?" },
  "bg.s5.q2ph": { en: "Slowly, with stories, tastings…", uz: "Sokin, hikoyalar va tatib körişlar bilan…", ru: "Неспешно, с историями, дегустациями…" },
  "bg.s5.q3": { en: "Why do you love it?", uz: "Bu iş sizga nima uçun yoqadi?", ru: "Почему вам это нравится?" },
  "bg.s5.q3ph": { en: "I love showing people the real Uzbekistan…", uz: "Odamlarga haqiqiy Özbekistonni körsatişni yaxşi köraman…", ru: "Люблю знакомить людей с настоящим Узбекистаном…" },
  "bg.s5.writing": { en: "Writing…", uz: "Yozmoqda…", ru: "Пишу…" },
  "bg.s5.rewrite": { en: "Rewrite with AI", uz: "AI bilan qayta yoziş", ru: "Переписать с AI" },
  "bg.s5.compose": { en: "Compose with AI", uz: "AI bilan tuziş", ru: "Составить с AI" },
  "bg.s5.aboutLabel": { en: "\"About\" (editable)", uz: "\"Özim haqimda\" (tahrirlaş mumkin)", ru: "«О себе» (можно отредактировать)" },
  "bg.s5.aboutPh": { en: "Text will appear here after generation, or write your own.", uz: "Matn şu yerda paydo böladi yoki özingiz yozing.", ru: "Здесь появится текст после генерации, или напишите сами." },
  "bg.s5.chars": { en: "characters", uz: "belgi", ru: "символов" },
  "bg.s5.ok": { en: "Done! You can edit the text.", uz: "Tayyor! Matnni tahrirlaşingiz mumkin.", ru: "Готово! Можно отредактировать текст." },
  "bg.s5.fail": { en: "Couldn't generate", uz: "Yarata olmadik", ru: "Не получилось сгенерировать" },

  "bg.s6.title": { en: "Your portrait", uz: "Sizning portretingiz", ru: "Ваш портрет" },
  "bg.s6.sub": { en: "A friendly photo is the first thing travelers see.", uz: "Iliq rasm — sayohatçilar köradigan birinçi narsa.", ru: "Доброжелательное фото — это первое, что увидят путешественники." },
  "bg.s6.takeCamera": { en: "Take with camera", uz: "Kamera bilan oliş", ru: "Снять камерой" },
  "bg.s6.pickGallery": { en: "Pick from gallery", uz: "Galereyadan tanlaş", ru: "Выбрать из галереи" },
  "bg.s6.portraitTooBig": { en: "Portrait is too large", uz: "Portret juda katta", ru: "Портрет слишком большой" },

  "bg.sId.title": { en: "Passport or ID", uz: "Pasport yoki ID", ru: "Паспорт или ID" },
  "bg.sId.sub": { en: "Upload a clear photo of your passport or national ID. Used only for verification — never shown publicly.", uz: "Pasport yoki şaxsiy guvohnomangizning aniq rasmini yuklang. Faqat tekşiriş uçun — heç qaçon ommaviy körsatilmaydi.", ru: "Загрузите чёткое фото паспорта или ID. Используется только для проверки — публично не отображается." },
  "bg.sId.tooBig": { en: "Document is too large", uz: "Hujjat juda katta", ru: "Документ слишком большой" },
  "bg.rv.idDoc": { en: "ID document", uz: "Hujjat", ru: "Документ" },


  "bg.s7.title": { en: "Photos of your tours", uz: "Ekskursiyalaringiz rasmlari", ru: "Фото ваших туров" },
  "bg.s7.sub": { en: "Up to {n} photos. Show the vibe — places, people, moments.", uz: "{n} tagaça rasm. Atmosferani körsating — joylar, odamlar, lahzalar.", ru: "До {n} фотографий. Покажите атмосферу — места, людей, моменты." },
  "bg.s7.tooBig": { en: "{name} is over 8 MB", uz: "{name} 8 MB dan katta", ru: "{name} больше 8 MB" },
  "bg.s7.pickLeft": { en: "Pick ({n} left)", uz: "Tanlaş ({n} qoldi)", ru: "Выбрать ({n} осталось)" },


  "bg.s9.title": { en: "Review and submit", uz: "Tekşirib yuboring", ru: "Проверьте и отправьте" },

  "bg.rv.name": { en: "Name", uz: "Ism", ru: "Имя" },
  "bg.rv.email": { en: "Email", uz: "Email", ru: "Email" },
  "bg.rv.phone": { en: "Phone", uz: "Telefon", ru: "Телефон" },
  "bg.rv.telegram": { en: "Telegram", uz: "Telegram", ru: "Telegram" },
  "bg.rv.city": { en: "City", uz: "Şahar", ru: "Город" },
  "bg.rv.years": { en: "Experience (years)", uz: "Tajriba (yil)", ru: "Опыт (лет)" },
  "bg.rv.languages": { en: "Languages", uz: "Tillar", ru: "Языки" },
  "bg.rv.categories": { en: "Categories", uz: "Toifalar", ru: "Категории" },
  "bg.rv.specialization": { en: "Specialisation", uz: "Mutaxassislik", ru: "Специализация" },
  "bg.rv.about": { en: "About", uz: "Özim haqimda", ru: "О себе" },
  "bg.rv.portrait": { en: "Portrait", uz: "Portret", ru: "Портрет" },
  "bg.rv.photos": { en: "Photos", uz: "Rasmlar", ru: "Фото" },

  "badges.verified": { en: "Verified", uz: "Tasdiqlangan", ru: "Проверено" },
  "badges.activity": { en: "Activity", uz: "Faollik", ru: "Активность" },
  "badges.identity": { en: "Identity", uz: "Şaxs", ru: "Личность" },
  "badges.language": { en: "Language", uz: "Til", ru: "Язык" },
  "badges.reviews": { en: "reviews", uz: "şarh", ru: "отзывов" },
  "badges.tours": { en: "completed tours", uz: "yakunlangan sayohat", ru: "завершённых туров" },
  "badges.min": { en: "min", uz: "daq", ru: "мин" },
  "badges.identity.on": { en: "Email, phone & passport verified", uz: "Email, telefon va pasport tasdiqlangan", ru: "Email, телефон и паспорт подтверждены" },
  "badges.identity.off": { en: "Identity not verified", uz: "Şaxs tasdiqlanmagan", ru: "Личность не подтверждена" },
  "badges.language.on": { en: "AI language test passed (B1+)", uz: "AI til testidan ötgan (B1+)", ru: "Тест AI по языку пройден (B1+)" },
  "badges.language.off": { en: "No verified language", uz: "Tasdiqlangan til yöq", ru: "Нет подтверждённого языка" },
  "badges.reviews.on": { en: "{n} reviews from completed tours", uz: "Yakunlangan sayohatlardan {n} ta şarh", ru: "{n} отзывов с завершённых туров" },
  "badges.reviews.off": { en: "Needs {n}+ verified reviews", uz: "{n}+ tasdiqlangan şarh kerak", ru: "Нужно {n}+ проверенных отзывов" },
  "badges.tours.count": { en: "{n} completed tours", uz: "{n} ta yakunlangan sayohat", ru: "{n} завершённых туров" },
  "badges.response.none": { en: "Not enough data to measure response time", uz: "Javob vaqtini ölçaş uçun ma'lumot yetarli emas", ru: "Недостаточно данных для оценки времени ответа" },
  "badges.response.on": { en: "Median response time {n} min", uz: "Örtaça javob vaqti {n} daq", ru: "Среднее время ответа {n} мин" },
  "badges.response.off": { en: "Median response {n} min (badge requires <{limit})", uz: "Örtaça javob {n} daq (nişon uçun <{limit} kerak)", ru: "Среднее время ответа {n} мин (значок при <{limit})" },
  "badges.transport": { en: "Transport", uz: "Transport", ru: "Транспорт" },
  "badges.transport.seats": { en: "{n} seats", uz: "{n} örin", ru: "{n} мест" },
  "badges.transport.on": { en: "Provides transport ({n} seats)", uz: "Transport bilan ta'minlaydi ({n} örin)", ru: "Предоставляет транспорт ({n} мест)" },
  "badges.transport.onNoSeats": { en: "Provides transport", uz: "Transport bilan ta'minlaydi", ru: "Предоставляет транспорт" },
  "badges.transport.off": { en: "No transport provided", uz: "Transport taqdim etilmaydi", ru: "Транспорт не предоставляется" },

  "bg.tr.title": { en: "Do you provide transport?", uz: "Transport bilan ta'minlaysizmi?", ru: "Предоставляете ли вы транспорт?" },
  "bg.tr.sub": { en: "Tell travelers if you have a car or van for tours.", uz: "Sayohatçilarga avtomobilingiz yoki mikroavtobusingiz borligini bildiring.", ru: "Сообщите путешественникам, есть ли у вас авто или микроавтобус для туров." },
  "bg.tr.yes": { en: "Yes, I provide transport", uz: "Ha, transport bilan ta'minlayman", ru: "Да, предоставляю транспорт" },
  "bg.tr.no": { en: "No transport", uz: "Transport yöq", ru: "Без транспорта" },
  "bg.tr.seats": { en: "Number of passenger seats", uz: "Yölovçilar uçun örinlar soni", ru: "Количество пассажирских мест" },
  "bg.tr.seatsPh": { en: "e.g. 4", uz: "masalan, 4", ru: "например, 4" },
  "bg.rv.transport": { en: "Transport", uz: "Transport", ru: "Транспорт" },
  "bg.cert.title": { en: "Tour-guide certificate", uz: "Gid sertifikati", ru: "Сертификат гида" },
  "bg.cert.sub": { en: "Do you hold an official tour-guide certificate or license? If yes, upload a clear photo or PDF — our team will review it before granting the Licensed badge.", uz: "Sizda rasmiy gid sertifikati yoki litsenziyasi bormi? Bölsa, aniq foto yoki PDF yuklang — jamoamiz Licensed nişonini berişdan oldin tekşiradi.", ru: "У вас есть официальный сертификат или лицензия гида? Если да, загрузите чёткое фото или PDF — наша команда проверит его перед присвоением знака «Licensed»." },
  "bg.cert.yes": { en: "Yes, I have a certificate", uz: "Ha, sertifikatim bor", ru: "Да, у меня есть сертификат" },
  "bg.cert.no": { en: "No, I don't have one yet", uz: "Yöq, hali yöq", ru: "Нет, пока нет" },
  "bg.cert.upload": { en: "Upload certificate (image or PDF)", uz: "Sertifikatni yuklang (rasm yoki PDF)", ru: "Загрузить сертификат (фото или PDF)" },
  "bg.cert.replace": { en: "Replace file", uz: "Faylni almaştiriş", ru: "Заменить файл" },
  "bg.cert.tooBig": { en: "Certificate file is too large (max 10 MB)", uz: "Sertifikat fayli juda katta (maks 10 MB)", ru: "Файл сертификата слишком большой (макс 10 МБ)" },
  "bg.cert.required": { en: "Please upload your certificate or choose «No»", uz: "Sertifikatni yuklang yoki «Yöq» ni tanlang", ru: "Загрузите сертификат или выберите «Нет»" },
  "bg.tax.label": { en: "Tax ID (TIN) — optional", uz: "STIR (INN) — ixtiyoriy", ru: "ИНН — для самозанятых (необязательно)" },
  "bg.tax.hint": { en: "If you are registered as self-employed, please provide your Tax Identification Number.", uz: "Agar siz özini-özi band qiluvçi sifatida röyxatdan ötgan bölsangiz, STIR raqamingizni kiriting.", ru: "Если вы зарегистрированы как самозанятый, укажите ваш ИНН." },
  "bg.tax.ph": { en: "e.g. 12345678901234", uz: "masalan, 12345678901234", ru: "например, 12345678901234" },
  "bg.rv.certificate": { en: "Certificate", uz: "Sertifikat", ru: "Сертификат" },
  "admin.applications.certificate": { en: "Guide certificate", uz: "Gid sertifikati", ru: "Сертификат гида" },
  "admin.applications.noCertificate": { en: "Applicant said no certificate", uz: "Murojaatçi sertifikatim yöq dedi", ru: "Заявитель указал, что сертификата нет" },
  "admin.applications.openCertificate": { en: "Open certificate file", uz: "Sertifikat faylini oçiş", ru: "Открыть файл сертификата" },
  "admin.applications.confirmLicense": { en: "Confirm — license is valid", uz: "Tasdiqlaş — litsenziya haqiqiy", ru: "Подтвердить — лицензия действительна" },
  "admin.applications.licenseConfirmed": { en: "License confirmed", uz: "Litsenziya tasdiqlandi", ru: "Лицензия подтверждена" },
};



const I18nContext = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: (k: keyof typeof translations) => string; tCategory: (slug: string, fallback?: string) => string; tLanguage: (name: string) => string }>({
  lang: "en",
  setLang: () => {},
  t: (k) => translations[k]?.en ?? String(k),
  tCategory: (_slug, fallback) => fallback ?? "",
  tLanguage: (name) => name,
});



export function I18nProvider({ children }: { children: ReactNode }) {
  // A search engine opens the page in its own language by `hl`; the visitor's choice is stronger.
  const hl = hlOf(useRouter().state.location.search);
  const [lang, setLangState] = useState<Lang>(hl);
  const [hydratedFromProfile, setHydratedFromProfile] = useState(false);

  useEffect(() => {
    const saved = (typeof window !== "undefined" && localStorage.getItem("lang")) as Lang | null;
    if (saved === "en" || saved === "uz" || saved === "ru") setLangState(saved);
    else if (hl !== "en") try { localStorage.setItem("lang", hl); } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the address the site was opened with
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  // On login, load locale from profiles as the source of truth for the web.
  useEffect(() => {
    const hydrateFromProfile = async (userId: string) => {
      const { data } = await supabase
        .from("profiles")
        .select("locale")
        .eq("id", userId)
        .maybeSingle();
      const remote = data?.locale as Lang | null | undefined;
      if (remote === "en" || remote === "uz" || remote === "ru") {
        setLangState(remote);
        try { localStorage.setItem("lang", remote); } catch {}
      }
      setHydratedFromProfile(true);
    };

    supabase.auth.getUser().then(({ data }) => {
      if (data.user) hydrateFromProfile(data.user.id);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        hydrateFromProfile(session.user.id);
      }
      if (event === "SIGNED_OUT") setHydratedFromProfile(false);
    });
    return () => { sub.subscription.unsubscribe(); };
  }, []);

  // Sync language to profiles.locale (primary), auth user_metadata (auth emails)
  // and guides.locale (guide accounts). Skipped until profile has been read
  // so we don't overwrite the stored preference with the localStorage guess.
  useEffect(() => {
    if (!hydratedFromProfile) return;
    let cancelled = false;
    const sync = async (l: Lang) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (cancelled || !user) return;

      await supabase
        .from("profiles")
        .upsert({ id: user.id, locale: l }, { onConflict: "id" });

      if (user.user_metadata?.locale !== l) {
        await supabase.auth.updateUser({ data: { locale: l } });
      }

      await supabase.from("guides").update({ locale: l }).eq("user_id", user.id);
    };
    sync(lang);
    return () => { cancelled = true; };
  }, [lang, hydratedFromProfile]);

  const setLang = (l: Lang) => {
    setLangState(l);
    try { localStorage.setItem("lang", l); } catch {}
  };

  const t = (k: keyof typeof translations) => translations[k]?.[lang] ?? translations[k]?.en ?? String(k);
  const tCategory = (slug: string, fallback?: string) => {
    const key = `cat.${slug}` as keyof typeof translations;
    return translations[key]?.[lang] ?? fallback ?? translations[key]?.en ?? slug;
  };
  const tLanguage = (name: string) => {
    const key = `lang.${name.trim().toLowerCase()}` as keyof typeof translations;
    return translations[key]?.[lang] ?? translations[key]?.en ?? name;
  };

  return <I18nContext.Provider value={{ lang, setLang, t, tCategory, tLanguage }}>{children}</I18nContext.Provider>;


}

export const useI18n = () => useContext(I18nContext);
