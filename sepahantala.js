const { Telegraf, Markup, session } = require("telegraf");
const {
  calc_price,
  fetchGoldPrice,
  send_cardNumber,
  status,
} = require("./utils");
const bot = require("./bot");
const axios = require("axios");
const { logToFile } = require("./log");

let goldPrice = 0;
const userData = {};
const userState = {};
const userPhotos = {};
const adminIds = process.env.ADMINIDS;
bot.start((ctx) => {
  console.log("helllo");
  ctx.reply(
    "🎉 به ربات *سپاهان طلا* خوش آمدید.\n\nاز دکمه‌های زیر برای اجرای سریع دستورات استفاده کنید:",
    {
      parse_mode: "Markdown",
      ...Markup.inlineKeyboard([
        [Markup.button.callback("📝 ارسال پست جدید", "newpost")],
        [Markup.button.callback("💰 ارسال قیمت روز طلا و سکه", "sendprice")],
      ]),
    }
  );
});

bot.action("newpost", (ctx) => {
  if (!adminIds.includes(ctx.from.id)) {
    return ctx.reply("شما دسترسی لازم را ندارید");
  }

  ctx.reply(
    "نوع محصول را انتخاب کنید:",
    Markup.inlineKeyboard([
      [Markup.button.callback("محصول جدید", "product_new")],
      [Markup.button.callback("محصول دست دوم", "product_used")],
    ])
  );

  ctx.answerCbQuery();
});
// bot.action("newpost", (ctx) => {
//   if (adminIds.includes(ctx.from.id)) {
//     ctx.reply("لطفا عکس موردنظر خودتون رو ارسال کنید");
//     userState[ctx.chat.id] = "wait_for_photo"; //
//   } else {
//     ctx.reply("شما دسترسی لازم را ندارید");
//   }
// });
bot.action("product_new", async (ctx) => {
  userData[ctx.chat.id] = { productType: "new" };
  ctx.reply("📸 لطفا عکس محصول جدید را ارسال کنید");
  userState[ctx.chat.id] = "wait_for_photo";
  ctx.answerCbQuery();
});

bot.action("product_used", async (ctx) => {
  userData[ctx.chat.id] = { productType: "used" };
  ctx.reply("📸 لطفا عکس محصول دست دوم را ارسال کنید");
  userState[ctx.chat.id] = "wait_for_photo";
  ctx.answerCbQuery();
});
let weight = 0;
let wage = 0;
let profit = 0;
let caption = "";
let personalInfo = "";
bot.on("text", async (ctx, next) => {
  const userId = ctx.chat.id;
  const message = ctx.message.text.trim();
// skip if text is not command
  if (message.startsWith("/")) {
    return next();
  }

  const state = userState[userId];
  switch (state) {
    case "wait_for_weight":
      weight = parseFloat(message);
      if (isNaN(weight)) {
        return ctx.reply("❌ لطفاً مقدار وزن را به‌صورت عددی وارد کنید.");
      }
      userData[userId] = { ...userData[userId], weight };
      if (userData[userId].productType === "used") {
        ctx.reply("💰 درصد سود (اجرت + سود) را وارد کنید");
        userState[userId] = "wait_for_profit";
      } else {
        ctx.reply("💰 اجرت محصول را وارد کنید");
        userState[userId] = "wait_for_wage";
      }
      break;
    case "wait_for_wage":
      wage = parseFloat(message);
      if (isNaN(wage)) {
        return ctx.reply("❌ لطفاً مقدار اجرت را به‌صورت عددی وارد کنید.");
      }
      userData[userId] = { ...userData[userId], wage };

      ctx.reply(
        `✅ اجرت محصول ذخیره شد:\n ${wage} درصد \n :حالا مقدار سودت رو ارسال کن`
      );
      userState[userId] = "wait_for_profit";
      break;
    case "wait_for_profit":
      profit = parseFloat(message);
      if (isNaN(profit)) {
        return ctx.reply("❌ لطفاً مقدار اجرت را به‌صورت عددی وارد کنید.");
      }
      if (userData[userId].productType === "used") {
        userData[userId] = {
          ...userData[userId],
          wage: 0,
          profit,
          isUsed: true,
        };

        ctx.reply("✍️ کپشن محصول دست دوم را وارد کنید");
        userState[userId] = "wait_for_caption";
      } else {
        userData[userId] = { ...userData[userId], profit };
        ctx.reply("✍️ کپشن محصول را وارد کنید");
        userState[userId] = "wait_for_caption";
      }
      break;
    case "wait_for_caption":
      caption = message;
      userData[userId] = { ...userData[userId], caption };
      ctx.reply(
        `✅کپشن پست ذخیره شد \n حالا بریم مرحله بعد`,
        Markup.inlineKeyboard([
          [Markup.button.callback("مشاهده پیش نمایش", "preview_post")],
          [Markup.button.callback("📢 ارسال به کانال", "send_to_channel")],
        ])
      );
      delete userState[userId];
      break;
    case "wait_for_new_weight":
      weight = parseFloat(message);
      if (isNaN(weight)) {
        return ctx.reply("❌ لطفاً مقدار وزن را به‌صورت عددی وارد کنید.");
      }
      userData[userId] = { ...userData[userId], weight };
      ctx.reply(
        `✅ وزن محصول ویرایش شد:\n ${weight} گرم\n :مرحله بعدی رو انتخاب کن`,
        Markup.inlineKeyboard([
          [Markup.button.callback("ارسال پست", "send_to_channel")],
          [Markup.button.callback("ویرایش اجرت محصول", "edit_wage")],
          [Markup.button.callback("ویرایش سود محصول", "edit_profit")],
          [Markup.button.callback("ویرایش کپشن محصول", "edit_caption")],
        ])
      );
      delete userState[userId];
      break;
    case "wait_for_new_wage":
      wage = parseFloat(message);
      if (isNaN(wage)) {
        return ctx.reply("❌ لطفاً مقدار اجرت را به‌صورت عددی وارد کنید.");
      }
      userData[userId] = { ...userData[userId], wage };
      ctx.reply(
        `✅ اجرت محصول ویرایش شد:\n ${wage} درصد\n :مرحله بعدی رو انتخاب کن`,
        Markup.inlineKeyboard([
          [Markup.button.callback("ارسال پست", "send_to_channel")],
          [Markup.button.callback("ویرایش وزن محصول", "edit_weight")],
          [Markup.button.callback("ویرایش سود محصول", "edit_profit")],
          [Markup.button.callback("ویرایش کپشن محصول", "edit_caption")],
        ])
      );
      delete userState[userId];
      break;
    case "wait_for_new_profit":
      profit = parseFloat(message);
      if (isNaN(profit)) {
        return ctx.reply("❌ لطفاً مقدار سود را به‌صورت عددی وارد کنید.");
      }
      userData[userId] = { ...userData[userId], profit };
      ctx.reply(
        `✅ سود محصول ویرایش شد:\n ${profit} درصد\n :مرحله بعدی رو انتخاب کن`,
        Markup.inlineKeyboard([
          [Markup.button.callback("ارسال پست", "send_to_channel")],
          [Markup.button.callback("ویرایش وزن محصول", "edit_weight")],
          [Markup.button.callback("ویرایش اجرت محصول", "edit_wage")],
          [Markup.button.callback("ویرایش کپشن محصول", "edit_caption")],
        ])
      );
      delete userState[userId];
      break;
    case "wait_for_new_caption":
      caption = message;
      if (caption == "" || caption == null) {
        return ctx.reply("❌ لطفاً مقدار کپشن را وارد کنید.");
      }
      userData[userId] = { ...userData[userId], caption };
      ctx.reply(
        `✅ کپشن اصلاح شد\n :مرحله بعدی رو انتخاب کن`,
        Markup.inlineKeyboard([
          [Markup.button.callback("ارسال پست", "send_to_channel")],
          [Markup.button.callback("ویرایش وزن محصول", "edit_weight")],
          [Markup.button.callback("ویرایش اجرت محصول", "edit_wage")],
          [Markup.button.callback("ویرایش سود محصول", "edit_profit")],
        ])
      );
      delete userState[userId];
      break;
    case "wait_for_personalInfo":
      personalInfo = message;
      if (personalInfo == "" || personalInfo == null) {
        return ctx.reply("❌اطلاعات خود را وارد کنید");
      }
      userData[userId] = { ...userData[userId], personalInfo };
      await ctx.telegram.sendPhoto("117287945", userPhotos[ctx.chat.id], {
        caption: personalInfo,
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: "🎯 دریافت شد",
                callback_data: `status_received_${ctx.chat.id}`,
              },
              {
                text: "🔄 د ر حال انجام",
                callback_data: `status_inprogress_${ctx.chat.id}`,
              },
            ],
            [
              {
                text: "✅ انجام شد",
                callback_data: `status_done_${ctx.chat.id}`,
              },
              {
                text: "❌ رد شد",
                callback_data: `status_rejected_${ctx.chat.id}`,
              },
            ],
          ],
        },
      });
      await ctx.reply(
        "اطلاعات شما با موفقیت برای ادمین ارسال شد ، تیم پشتیبانی ما به زودی وضعیت سفارش شما را از طریق ربات به شما ارسال میکنن"
      );
      delete userState[userId];
      break;
  }
});

//get photo
bot.on("photo", async (ctx) => {
  console.log("userState", status[ctx.chat.id]);
  const userId = ctx.chat.id;
  const photo = ctx.message.photo.pop();
  userPhotos[userId] = photo.file_id;
  if (
    userState[userId] == "wait_for_pay_photo" ||
    status[ctx.chat.id] == "wait_for_pay_photo"
  ) {
    ctx.reply(
      `✅تصویر با موفقیت دریافت شد\n حالا نام و نام خانوادگی خود ، کد ملی و شماره موبایل خود را وارد کنید `
    );
    userState[userId] = "wait_for_personalInfo";
  } else {
    ctx.reply(`✅تصویر با موفقیت دریافت شد\n حالا وزن محصول رو وارد کن`);
    userState[userId] = "wait_for_weight";
  }
});

// ارسال اطلاعات محصول به کانال
bot.action("send_to_channel", async (ctx) => {
  const user = userData[ctx.chat.id];
  const photo = userPhotos[ctx.chat.id];
  if (!user || !photo) {
    return ctx.answerCbQuery("❌ اطلاعاتی ثبت نشده است!", { show_alert: true });
  }
  const message = `
<b>${user.caption}</b>

وزن: ${user.weight} گرم
${
  user.isUsed
    ? `درصد نهایی: ${user.profit}%`
    : `اجرت: ${user.wage}%\nسود: ${user.profit}%`
}
  `;

  await ctx.telegram.sendPhoto("@testChannel", photo, {
    caption: message,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [{ text: "💰 محاسبه قیمت روز", callback_data: "calc_price" }],
        [{ text: "🪙 استعلام قیمت طلا", callback_data: "fetch_goldPrice" }],
      ],
    },
  });

  ctx.reply("✅ پست با موفقیت به کانال ارسال شد.");
  ctx.answerCbQuery();
});

bot.action("preview_post", async (ctx) => {
  const userId = ctx.chat.id;
  const user = userData[userId];
  const photo = userPhotos[ctx.chat.id];
  console.log("user", user);

  if (
    user?.weight === undefined ||
    user?.wage === undefined ||
    user?.profit === undefined ||
    !user?.caption ||
    !photo
  ) {
    return ctx.answerCbQuery("❌ اطلاعاتی ثبت نشده است!", { show_alert: true });
  }

  const message = `
      *${user.caption}* 
     
     وزن: ${user.weight} گرم
     اجرت: ${user.wage}%
     سود: ${user.profit}%
     `;

  await ctx.replyWithPhoto(photo, {
    caption: message,
    ...Markup.inlineKeyboard([
      Markup.button.callback("💰 محاسبه قیمت روز", "calc_price"),
    ]),
  });
  await ctx.reply(
    "❓ آیا می‌خواهید اطلاعات را ویرایش کنید یا پست را ارسال کنیم؟",
    Markup.inlineKeyboard([
      [Markup.button.callback("✏️ ویرایش اطلاعات", "edit_post")],
      [Markup.button.callback("📢 ارسال به کانال", "send_to_channel")],
    ])
  );
  await ctx
    .answerCbQuery()
    .catch((err) => console.error("Error in answerCbQuery:", err));
});
bot.action("edit_post", async (ctx) => {
  await ctx.reply(
    "چه چیزی رو مایلی ویرایش کنی؟",
    Markup.inlineKeyboard([
      [Markup.button.callback("وزن محصول", "edit_weight")],
      [Markup.button.callback("اجرت محصول", "edit_wage")],
      [Markup.button.callback("سود محصول", "edit_profit")],
      [Markup.button.callback("کپشن محصول", "edit_caption")],
    ])
  );

  ctx.answerCbQuery();
});
bot.action("edit_weight", async (ctx) => {
  await ctx.reply("وزن جدید محصول رو وارد کن");
  userState[ctx.chat.id] = "wait_for_new_weight";
  ctx.answerCbQuery();
});
bot.action("edit_wage", async (ctx) => {
  await ctx.reply("اجرت جدید محصول رو وارد کن");
  userState[ctx.chat.id] = "wait_for_new_wage";
  ctx.answerCbQuery();
});
bot.action("edit_profit", async (ctx) => {
  await ctx.reply("سود جدید محصول رو وارد کن");
  userState[ctx.chat.id] = "wait_for_new_profit";
  ctx.answerCbQuery();
});
bot.action("edit_caption", async (ctx) => {
  await ctx.reply("کپشن جدید را وارد کن");
  userState[ctx.chat.id] = "wait_for_new_caption";
  ctx.answerCbQuery();
});

bot.action("calc_price", async (ctx) => {
  await calc_price(ctx);
});

bot.action("fetch_goldPrice", async (ctx) => {
  try {
    const goldPrice = await fetchGoldPrice(false);
    if (goldPrice == null) {
      throw new Error("خطا در دریافت قیمت لحظه ای ");
    }
    await ctx.answerCbQuery(
      `🪙 قیمت لحظه ای طلا : ${goldPrice.toLocaleString()} تومان`,
      { show_alert: true }
    );
  } catch (error) {
    logToFile(`fetch_goldPrice : ${error.message}`);
  }
});

bot.action("sendprice", async (ctx) => {
  try {
    let response = await axios.get(process.env.WEBSERVICE);
    console.log("response.data", response.data["Error"]);
    if (response.data["Error"]) {
      console.log("response.data");
      logToFile("خطا در دریافت اطلاعات sendprice");
      throw new Error("خطا در دریافت اطلاعات sendprice");
    }
    const message = `📌 آخرین قیمت‌ها:

🟡 هر گرم طلای ۱۸ عیار: ${response.data["YekGram18"].toLocaleString()} تومان
💎 هر مثقال طلا: ${response.data["YekMesghal18"].toLocaleString()} تومان
🪙 سکه امامی: ${response.data["SekehEmam"].toLocaleString()} تومان
🪙 نیم سکه: ${response.data["SekehNim"].toLocaleString()} تومان
🪙 ربع سکه: ${response.data["SekehRob"].toLocaleString()} تومان
🪙 سکه گرمی: ${response.data["SekehGerami"].toLocaleString()} تومان

🪙 انس طلا: ${response.data["OunceTala"].toLocaleString()} تومان

💵 دلار: ${response.data[
      "Dollar"
    ].toLocaleString()} تومان | 💶 یورو: ${response.data[
      "Euro"
    ].toLocaleString()} تومان

🕓 بروزرسانی: ${response.data["TimeRead"]}
`;

    await bot.sendMessage("@sepahantala", message);

    logToFile(`نرخ دریافت‌شده`);
  } catch (error) {
    logToFile(`❌ خطا در دریافت یا ارسال پیام: ${error.message}`);
  }
});

setInterval(() => fetchGoldPrice(true), 4 * 60 * 1000);
bot.launch();
console.log("🤖 Bot is running...");
module.exports = userState;
