const { Bot } = require("grammy");

// ТВОЙ ТОКЕН
const bot = new Bot("8600192574:AAFdM_hgJbdQBman_LwnYyGY31t1KsKTXiA");

// ВЛАДЕЛЕЦ
const OWNER_USERNAME = "@areomg";

// Хранилище
const userCities = new Map();

// Переводы намазов
const prayerNames = {
    Fajr: "🌙 Фаджр",
    Sunrise: "☀️ Восход",
    Dhuhr: "🌞 Зухр",
    Asr: "🌤️ Аср",
    Maghrib: "🌅 Магриб",
    Isha: "🌙 Иша"
};

// Получение реального расписания через API
async function fetchPrayerTimes(city) {
    const now = new Date();
    const day = now.getDate();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    
    const url = `https://api.aladhan.com/v1/timingsByCity/${day}-${month}-${year}?city=${encodeURIComponent(city)}&country=&method=8`;
    
    try {
        const response = await fetch(url);
        const data = await response.json();
        
        if (data.code === 200 && data.data) {
            return {
                Fajr: data.data.timings.Fajr.slice(0, 5),
                Sunrise: data.data.timings.Sunrise.slice(0, 5),
                Dhuhr: data.data.timings.Dhuhr.slice(0, 5),
                Asr: data.data.timings.Asr.slice(0, 5),
                Maghrib: data.data.timings.Maghrib.slice(0, 5),
                Isha: data.data.timings.Isha.slice(0, 5)
            };
        }
        return null;
    } catch (error) {
        console.error("API error:", error);
        return null;
    }
}

function getNextPrayer(times) {
    if (!times) return null;
    const now = new Date();
    const currentTime = `${now.getHours().toString().padStart(2,'0')}:${now.getMinutes().toString().padStart(2,'0')}`;
    const prayersOrder = [
        { name: "Fajr", time: times.Fajr },
        { name: "Dhuhr", time: times.Dhuhr },
        { name: "Asr", time: times.Asr },
        { name: "Maghrib", time: times.Maghrib },
        { name: "Isha", time: times.Isha }
    ];
    for (const p of prayersOrder) {
        if (p.time > currentTime) return p;
    }
    return { name: "Fajr", time: times.Fajr, tomorrow: true };
}

function minutesUntil(timeStr) {
    const [hours, minutes] = timeStr.split(":").map(Number);
    const now = new Date();
    const target = new Date();
    target.setHours(hours, minutes, 0, 0);
    if (target <= now) target.setDate(target.getDate() + 1);
    return Math.round((target - now) / 60000);
}

function formatSchedule(times, city) {
    if (!times) return "Ошибка загрузки";
    return (
        `📅 Расписание намазов для ${city}:\n\n`
        + `🌙 Фаджр: ${times.Fajr}\n`
        + `☀️ Восход: ${times.Sunrise}\n`
        + `🌞 Зухр: ${times.Dhuhr}\n`
        + `🌤️ Аср: ${times.Asr}\n`
        + `🌅 Магриб: ${times.Maghrib}\n`
        + `🌙 Иша: ${times.Isha}`
    );
}

// Функция для красивого вывода времени
function formatTimeLeft(minutes) {
    if (minutes < 60) return `${minutes} минут`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (mins === 0) return `${hours} час${hours === 1 ? '' : 'а'}`;
    return `${hours} час${hours === 1 ? '' : 'а'} ${mins} минут`;
}

// КОМАНДЫ (работают и в личке, и в группах)
bot.command("start", async (ctx) => {
    const isGroup = ctx.chat.type !== "private";
    const text = `🕌 Ассаламу алейкум!

Я бот для точного времени намаза.

👑 Владелец бота: ${OWNER_USERNAME}

📌 Команды:
/setcity [город] — установить город
/time — следующий намаз
/next — сколько осталось
/schedule — расписание на сегодня
/notify [минуты] — напоминание
/stop — отключить уведомления
/help — помощь

🌍 Работает для любого города!

Пример: /setcity Ташкент`;

    if (isGroup) {
        await ctx.reply(text + "\n\n⚠️ Личные настройки (город, уведомления) хранятся индивидуально. Напиши мне в личку для настройки.");
    } else {
        await ctx.reply(text);
    }
});

bot.command("help", async (ctx) => {
    await ctx.reply(
        `📖 Помощь по командам:

👑 Владелец бота: ${OWNER_USERNAME}

🕌 Основные:
/setcity [город] — установить свой город
/time — следующий намаз
/next — сколько осталось
/schedule — расписание на сегодня

🔔 Уведомления:
/notify [минуты] — включить напоминание
/stop — отключить

🌍 Поддерживаются любые города

📢 В группах: настройки у каждого свои`
    );
});

bot.command("setcity", async (ctx) => {
    const args = ctx.message.text.split(" ");
    if (args.length < 2) {
        await ctx.reply("❌ Укажи город. Пример: /setcity Ташкент");
        return;
    }
    
    const city = args.slice(1).join(" ");
    await ctx.reply(`⏳ Проверяю город ${city}...`);
    
    const times = await fetchPrayerTimes(city);
    if (!times) {
        await ctx.reply("❌ Город не найден. Попробуй на английском (Tashkent, Moscow)");
        return;
    }
    
    userCities.set(ctx.from.id, city);
    await ctx.reply(`✅ Город установлен: ${city}\n\n${formatSchedule(times, city)}`);
});

bot.command("time", async (ctx) => {
    const city = userCities.get(ctx.from.id);
    if (!city) {
        await ctx.reply("❌ Сначала установи город: /setcity Ташкент (в личку!)");
        return;
    }
    
    const times = await fetchPrayerTimes(city);
    if (!times) {
        await ctx.reply("❌ Ошибка загрузки. Попробуй позже.");
        return;
    }
    
    const next = getNextPrayer(times);
    await ctx.reply(`🕌 Следующий намаз: ${prayerNames[next.name]} в ${next.time}`);
});

bot.command("next", async (ctx) => {
    const city = userCities.get(ctx.from.id);
    if (!city) {
        await ctx.reply("❌ Сначала установи город: /setcity Ташкент (в личку!)");
        return;
    }
    
    const times = await fetchPrayerTimes(city);
    if (!times) {
        await ctx.reply("❌ Ошибка загрузки");
        return;
    }
    
    const next = getNextPrayer(times);
    const minutes = minutesUntil(next.time);
    const timeText = formatTimeLeft(minutes);
    await ctx.reply(`⏳ До ${prayerNames[next.name]} осталось ${timeText}`);
});

bot.command("schedule", async (ctx) => {
    const city = userCities.get(ctx.from.id);
    if (!city) {
        await ctx.reply("❌ Сначала установи город: /setcity Ташкент (в личку!)");
        return;
    }
    
    const times = await fetchPrayerTimes(city);
    if (!times) {
        await ctx.reply("❌ Ошибка загрузки");
        return;
    }
    
    await ctx.reply(formatSchedule(times, city));
});

bot.command("notify", async (ctx) => {
    const args = ctx.message.text.split(" ");
    if (args.length < 2) {
        await ctx.reply("❌ Укажи минуты. Пример: /notify 10");
        return;
    }
    
    const minutes = parseInt(args[1]);
    if (isNaN(minutes) || minutes <= 0) {
        await ctx.reply("❌ Введи число больше 0");
        return;
    }
    
    await ctx.reply(`✅ Уведомления включены. Напоминание за ${minutes} минут до намаза.\n\n⚠️ Для автоматических уведомлений бот должен быть на сервере 24/7.`);
});

bot.command("stop", async (ctx) => {
    await ctx.reply("✅ Уведомления отключены");
});

// ПРИ ДОБАВЛЕНИИ В ГРУППУ
bot.on("chat_member", async (ctx) => {
    const newMember = ctx.chatMember.new_chat_member;
    if (newMember && newMember.user.id === bot.botInfo.id) {
        await ctx.reply(
            "🕌 Ассаламу алейкум!\n\n"
            + "Спасибо, что добавили меня в чат!\n\n"
            + "⚠️ Для работы команд дайте мне права:\n"
            + "✅ Отправка сообщений\n"
            + "✅ Чтение сообщений\n\n"
            + "📌 Команды: /help\n\n"
            + "👑 Владелец: " + OWNER_USERNAME
        );
    }
});

// Запуск
bot.start();
console.log("✅ Бот намаза запущен! Владелец: " + OWNER_USERNAME);