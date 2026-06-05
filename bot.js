const { Bot } = require("grammy");

const bot = new Bot("8600192574:AAFdM_hgJbdQBman_LwnYyGY31t1KsKTXiA");

const OWNER = "@areomg";
const REQUIRED_CHANNEL = "@chanel_timesnamaz";

const userCities = new Map();

// Проверка подписки
async function isSubscribed(userId) {
    try {
        const member = await bot.api.getChatMember(REQUIRED_CHANNEL, userId);
        return ["member", "administrator", "creator"].includes(member.status);
    } catch {
        return false;
    }
}

// Получение времени намаза через API
async function getPrayerTimes(city) {
    const now = new Date();
    const url = `https://api.aladhan.com/v1/timingsByCity/${now.getDate()}-${now.getMonth()+1}-${now.getFullYear()}?city=${encodeURIComponent(city)}&country=&method=8`;
    try {
        const res = await fetch(url);
        const data = await res.json();
        if (data.code === 200 && data.data) {
            const t = data.data.timings;
            return {
                Fajr: t.Fajr.slice(0,5),
                Dhuhr: t.Dhuhr.slice(0,5),
                Asr: t.Asr.slice(0,5),
                Maghrib: t.Maghrib.slice(0,5),
                Isha: t.Isha.slice(0,5)
            };
        }
        return null;
    } catch {
        return null;
    }
}

// Следующий намаз
function getNextPrayer(times) {
    if (!times) return null;
    const now = new Date();
    const current = `${now.getHours().toString().padStart(2,'0')}:${now.getMinutes().toString().padStart(2,'0')}`;
    const order = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
    for (const name of order) {
        if (times[name] > current) return { name, time: times[name] };
    }
    return { name: "Fajr", time: times.Fajr };
}

// Минуты до намаза
function minutesUntil(timeStr) {
    const [h,m] = timeStr.split(":").map(Number);
    const now = new Date();
    const target = new Date();
    target.setHours(h, m, 0, 0);
    if (target <= now) target.setDate(target.getDate() + 1);
    return Math.round((target - now) / 60000);
}

function formatTime(minutes) {
    if (minutes < 60) return `${minutes} минут`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (m === 0) return `${h} час${h === 1 ? '' : 'а'}`;
    return `${h} час${h === 1 ? '' : 'а'} ${m} минут`;
}

// Клавиатура с кнопками
const mainKeyboard = {
    reply_markup: {
        keyboard: [
            [{ text: "🕌 Следующий намаз" }, { text: "⏳ Сколько осталось" }],
            [{ text: "📅 Расписание на сегодня" }, { text: "📍 Установить город" }],
            [{ text: "🔔 Напоминание" }, { text: "❌ Отключить уведомления" }],
            [{ text: "📖 Помощь" }, { text: "👑 О боте" }]
        ],
        resize_keyboard: true
    }
};

const backKeyboard = {
    reply_markup: {
        keyboard: [[{ text: "🔙 Главное меню" }]],
        resize_keyboard: true
    }
};

// Промежуточный слой для проверки подписки
bot.use(async (ctx, next) => {
    if (ctx.chat.type === "private" && !(await isSubscribed(ctx.from.id))) {
        await ctx.reply(`🔒 Подпишись на канал: ${REQUIRED_CHANNEL}`);
        return;
    }
    await next();
});

// Обработка кнопок
bot.hears("🔙 Главное меню", async (ctx) => {
    await ctx.reply("🔽 Выберите действие:", mainKeyboard);
});

bot.hears("👑 О боте", async (ctx) => {
    await ctx.reply(`🤖 Бот точного времени намаза\n👑 Владелец: ${OWNER}\n\n📍 Работает для любого города\n🔒 Обязательная подписка на канал\n💡 Команды также доступны через меню`, mainKeyboard);
});

bot.hears("📖 Помощь", async (ctx) => {
    await ctx.reply(`📋 Доступные команды:\n\n/setcity [город] — установить город\n/time — следующий намаз\n/next — сколько осталось\n/schedule — расписание\n/notify [минуты] — напоминание\n/stop — отключить уведомления`, mainKeyboard);
});

bot.hears("📍 Установить город", async (ctx) => {
    await ctx.reply("🏙️ Напишите название города.\n\nПример: `/setcity Ташкент`", { parse_mode: "Markdown", ...backKeyboard });
});

bot.hears("🕌 Следующий намаз", async (ctx) => {
    const city = userCities.get(ctx.from.id);
    if (!city) {
        await ctx.reply("❌ Сначала установите город через кнопку или команду /setcity", backKeyboard);
        return;
    }
    const times = await getPrayerTimes(city);
    if (!times) {
        await ctx.reply("❌ Ошибка получения времени. Попробуйте позже", backKeyboard);
        return;
    }
    const next = getNextPrayer(times);
    await ctx.reply(`🕌 Следующий намаз: ${next.name}\n⏰ Время: ${next.time}`, mainKeyboard);
});

bot.hears("⏳ Сколько осталось", async (ctx) => {
    const city = userCities.get(ctx.from.id);
    if (!city) {
        await ctx.reply("❌ Сначала установите город через кнопку или команду /setcity", backKeyboard);
        return;
    }
    const times = await getPrayerTimes(city);
    if (!times) {
        await ctx.reply("❌ Ошибка получения времени", backKeyboard);
        return;
    }
    const next = getNextPrayer(times);
    const minutes = minutesUntil(next.time);
    await ctx.reply(`⏳ До ${next.name} осталось ${formatTime(minutes)}`, mainKeyboard);
});

bot.hears("📅 Расписание на сегодня", async (ctx) => {
    const city = userCities.get(ctx.from.id);
    if (!city) {
        await ctx.reply("❌ Сначала установите город через кнопку или команду /setcity", backKeyboard);
        return;
    }
    const times = await getPrayerTimes(city);
    if (!times) {
        await ctx.reply("❌ Ошибка получения расписания", backKeyboard);
        return;
    }
    await ctx.reply(`📅 Расписание для города ${city}:\n\n🌙 Фаджр: ${times.Fajr}\n🌞 Зухр: ${times.Dhuhr}\n🌤 Аср: ${times.Asr}\n🌅 Магриб: ${times.Maghrib}\n🌙 Иша: ${times.Isha}`, mainKeyboard);
});

bot.hears("🔔 Напоминание", async (ctx) => {
    await ctx.reply("🔔 Напишите `/notify 10` (где 10 — минуты до намаза)\n\nПример: `/notify 10`", { parse_mode: "Markdown", ...backKeyboard });
});

bot.hears("❌ Отключить уведомления", async (ctx) => {
    await ctx.reply("✅ Уведомления отключены", mainKeyboard);
});

// Команды (для обратной совместимости)
bot.command("start", async (ctx) => {
    await ctx.reply(`🕌 Ассаламу алейкум, ${ctx.from.first_name}!\n\nЯ бот для точного времени намаза.\n\nВыберите действие на кнопках ниже 👇`, mainKeyboard);
});

bot.command("setcity", async (ctx) => {
    const city = ctx.message.text.split(" ").slice(1).join(" ");
    if (!city) return ctx.reply("❌ Пример: /setcity Ташкент", backKeyboard);
    await ctx.reply(`⏳ Проверяю город ${city}...`);
    const times = await getPrayerTimes(city);
    if (!times) return ctx.reply("❌ Город не найден. Попробуйте на английском", backKeyboard);
    userCities.set(ctx.from.id, city);
    await ctx.reply(`✅ Город установлен: ${city}\n\n🌙 Фаджр: ${times.Fajr}\n🌞 Зухр: ${times.Dhuhr}\n🌤 Аср: ${times.Asr}\n🌅 Магриб: ${times.Maghrib}\n🌙 Иша: ${times.Isha}`, mainKeyboard);
});

bot.command("time", async (ctx) => {
    const city = userCities.get(ctx.from.id);
    if (!city) return ctx.reply("❌ Сначала /setcity", mainKeyboard);
    const times = await getPrayerTimes(city);
    if (!times) return ctx.reply("❌ Ошибка API", mainKeyboard);
    const next = getNextPrayer(times);
    await ctx.reply(`🕌 Следующий намаз: ${next.name}\n⏰ Время: ${next.time}`, mainKeyboard);
});

bot.command("next", async (ctx) => {
    const city = userCities.get(ctx.from.id);
    if (!city) return ctx.reply("❌ Сначала /setcity", mainKeyboard);
    const times = await getPrayerTimes(city);
    if (!times) return ctx.reply("❌ Ошибка API", mainKeyboard);
    const next = getNextPrayer(times);
    const minutes = minutesUntil(next.time);
    await ctx.reply(`⏳ До ${next.name} осталось ${formatTime(minutes)}`, mainKeyboard);
});

bot.command("schedule", async (ctx) => {
    const city = userCities.get(ctx.from.id);
    if (!city) return ctx.reply("❌ Сначала /setcity", mainKeyboard);
    const times = await getPrayerTimes(city);
    if (!times) return ctx.reply("❌ Ошибка API", mainKeyboard);
    await ctx.reply(`📅 Расписание для ${city}:\n\n🌙 Фаджр: ${times.Fajr}\n🌞 Зухр: ${times.Dhuhr}\n🌤 Аср: ${times.Asr}\n🌅 Магриб: ${times.Maghrib}\n🌙 Иша: ${times.Isha}`, mainKeyboard);
});

bot.command("notify", async (ctx) => {
    const min = parseInt(ctx.message.text.split(" ")[1]);
    if (isNaN(min)) return ctx.reply("❌ Пример: /notify 10", backKeyboard);
    await ctx.reply(`✅ Напоминание за ${min} минут (в разработке)`, mainKeyboard);
});

bot.command("stop", async (ctx) => {
    await ctx.reply("✅ Уведомления отключены", mainKeyboard);
});

bot.start();
console.log("✅ Бот с кнопками запущен");
