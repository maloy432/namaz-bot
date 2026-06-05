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
    return { name: "Fajr", time: times.Fajr, tomorrow: true };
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

// Форматирование времени
function formatTime(minutes) {
    if (minutes < 60) return `${minutes} минут`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (m === 0) return `${h} час${h === 1 ? '' : 'а'}`;
    return `${h} час${h === 1 ? '' : 'а'} ${m} минут`;
}

// Промежуточный слой для проверки подписки
bot.use(async (ctx, next) => {
    if (ctx.chat.type === "private" && !(await isSubscribed(ctx.from.id))) {
        await ctx.reply(`🔒 Подпишись на канал: ${REQUIRED_CHANNEL}`);
        return;
    }
    await next();
});

// КОМАНДЫ
bot.command("start", async (ctx) => {
    await ctx.reply(`🕌 Ассаламу алейкум!

Бот для точного времени намаза.

👑 Владелец: ${OWNER}

Команды:
/setcity [город] - установить город
/time - следующий намаз
/next - сколько осталось
/schedule - расписание
/notify [минуты] - напоминание
/stop - отключить уведомления
/help - помощь`);
});

bot.command("help", async (ctx) => {
    await ctx.reply(`/setcity Ташкент
/time
/next
/schedule
/notify 10
/stop`);
});

bot.command("setcity", async (ctx) => {
    const city = ctx.message.text.split(" ").slice(1).join(" ");
    if (!city) return ctx.reply("❌ Пример: /setcity Ташкент");
    await ctx.reply(`⏳ Проверяю город ${city}...`);
    const times = await getPrayerTimes(city);
    if (!times) return ctx.reply("❌ Город не найден. Попробуй на английском.");
    userCities.set(ctx.from.id, city);
    await ctx.reply(`✅ Город: ${city}\n\n🌙 Фаджр: ${times.Fajr}\n🌞 Зухр: ${times.Dhuhr}\n🌤 Аср: ${times.Asr}\n🌅 Магриб: ${times.Maghrib}\n🌙 Иша: ${times.Isha}`);
});

bot.command("time", async (ctx) => {
    const city = userCities.get(ctx.from.id);
    if (!city) return ctx.reply("❌ Сначала /setcity");
    const times = await getPrayerTimes(city);
    if (!times) return ctx.reply("❌ Ошибка API");
    const next = getNextPrayer(times);
    if (!next) return ctx.reply("❌ Ошибка");
    await ctx.reply(`🕌 Следующий намаз: ${next.name} в ${next.time}`);
});

bot.command("next", async (ctx) => {
    const city = userCities.get(ctx.from.id);
    if (!city) return ctx.reply("❌ Сначала /setcity");
    const times = await getPrayerTimes(city);
    if (!times) return ctx.reply("❌ Ошибка API");
    const next = getNextPrayer(times);
    if (!next) return ctx.reply("❌ Ошибка");
    const minutes = minutesUntil(next.time);
    await ctx.reply(`⏳ До ${next.name} осталось ${formatTime(minutes)}`);
});

bot.command("schedule", async (ctx) => {
    const city = userCities.get(ctx.from.id);
    if (!city) return ctx.reply("❌ Сначала /setcity");
    const times = await getPrayerTimes(city);
    if (!times) return ctx.reply("❌ Ошибка API");
    await ctx.reply(`📅 Расписание для ${city}:\n\n🌙 Фаджр: ${times.Fajr}\n🌞 Зухр: ${times.Dhuhr}\n🌤 Аср: ${times.Asr}\n🌅 Магриб: ${times.Maghrib}\n🌙 Иша: ${times.Isha}`);
});

bot.command("notify", async (ctx) => {
    const min = parseInt(ctx.message.text.split(" ")[1]);
    if (isNaN(min)) return ctx.reply("❌ Пример: /notify 10");
    await ctx.reply(`✅ Напоминание за ${min} минут. Уведомления в разработке.`);
});

bot.command("stop", async (ctx) => {
    await ctx.reply("✅ Уведомления отключены");
});

bot.start();
console.log("✅ Бот намаза запущен");
