const axios = require("axios");
const dotenv = require("dotenv");
const { logToFile } = require("./log");
const userState = require("./sepahantala");
const bot = require("./bot");

dotenv.config();
let price = null;
let userPhotoOrder = {};
const extractVariables = (caption) => {
  const lines = caption.split("\n").map((line) => line.trim());

  let weightPost = null;
  let wagePost = null;
  let profitPost = null;
  // خط‌ها رو بررسی می‌کنیم
  for (const line of lines) {
    if (line.includes("وزن")) {
      weightPost = parseFloat(line.split(":")[1].replace("گرم", "").trim());
      console.log("weightPost", weightPost);
    } else if (line.includes("اجرت")) {
      wagePost = parseInt(line.split(":")[1].replace("%", "").trim());
    } else if (line.includes("سود")) {
      profitPost = parseInt(line.split(":")[1].replace("%", "").trim());
    }
  }

  return { weightPost, wagePost, profitPost };
};
async function fetchGoldPrice(isInterval) {
  try {
    if (isInterval) {
      let response = await axios.get(process.env.WEBSERVICE);
      if (!response.data || !response.data["YekGram18"]) {
        throw new Error("داده نامعتبر از API دریافت شد");
      }
      price = response.data["YekGram18"];
      return price;
    } else {
      console.log("price: ", price);
      if (price == null || price == 0) {
        setInterval(() => fetchGoldPrice(false), 30000);
      }
      return price;
    }
  } catch (error) {
    console.error("خطا در دریافت نرخ طلا:", error.message);
    logToFile(`fetchGoldPrice : خطا در دریافت نرخ طلا: ${error.message}`);
  }
}

async function calc_price(ctx) {
  try {
    const message = ctx.update.callback_query.message;
    const caption = message?.caption || "";
    const { weightPost, wagePost, profitPost } = extractVariables(caption);
    logToFile(
      `Extracted ➤ وزن: ${weightPost}, اجرت: ${wagePost}, سود: ${profitPost}`
    );

    // const goldPrice = 250000;
    const goldPrice = await fetchGoldPrice(false);
    logToFile(`قیمت طلا: ${goldPrice}`);
    if (goldPrice == null) {
      logToFile("قیمت طلا در calc_price دریافت نشد");
      throw new Error("قیمت طلا دریافت نشد");
    }
    const productPrice = weightPost * goldPrice;
    const wagePrice = parseInt(productPrice * (wagePost / 100));
    const profitPrice = parseInt(productPrice * (profitPost / 100));
    const totalPrice = profitPrice + wagePrice + productPrice;

    logToFile(`🔢 Final: ${totalPrice}`);
    await ctx.answerCbQuery(
      `💰 قیمت محصول: ${totalPrice.toLocaleString()} تومان`,
      { show_alert: true }
    );
  } catch (error) {
    logToFile(`❌ Error: ${error.message}`);
    try {
      await ctx.answerCbQuery(
        "خطا در دریافت قیمت طلا! لطفاً دوباره امتحان کن.",
        { show_alert: true }
      );
    } catch (e) {
      logToFile(`❌ Nested Error: ${e.message}`);
    }
  }
}
async function send_cardNumber(ctx, weight, wage, profit) {
  console.log("ctx", ctx);
  let productPrice = await checkProductPrice(weight, wage, profit);
  console.log("productPrice", productPrice);
  const userId = ctx.from.id;
  await bot.telegram.sendMessage(
    userId,
    `لطفاً مبلغ ${productPrice} تومان را به یکی از روش‌های زیر واریز نمایید:

💳 شماره کارت: ${process.env.CARDNUMBER}
🏦 شماره شبا: ${process.env.CARDSHEBA}
👤 به نام: ${process.env.CARDOWNER}

پس از واریز، لطفاً تصویر فیش واریزی به همراه اطلاعات مورد نیاز خود را همین‌جا برای ما ارسال نمایید.

  ✅ پس از بررسی و تأیید فیش توسط تیم پشتیبانی، نتیجه به شما اعلام خواهد شد.`
  );

  userState[userId] = "wait_for_pay_photo";
  console.log("hahahahaha", userState[userId]);
}

async function checkProductPrice(weight, wage, profit) {
  let goldPrice = await fetchGoldPrice(false);
  let productPrice = weight * goldPrice;
  let wagePrice = parseInt(productPrice * (wage / 100));
  let profitPrice = parseInt(productPrice * (profit / 100));
  let totalPrice = profitPrice + wagePrice + productPrice;
  return totalPrice;
}
bot.action(/status_(.+)_(.+)/, async (ctx) => {
  console.log(ctx.match);
  const status = ctx.match[1]; // مثلا received یا done
  const userChatId = ctx.match[2]; // آیدی چت کاربر

  let statusMessage = "";

  switch (status) {
    case "received":
      statusMessage = "✅ سفارش شما دریافت شد و در صف بررسی قرار گرفت.";
      break;
    case "inprogress":
      statusMessage = "🔄 سفارش شما در حال انجام است. لطفا شکیبا باشید.";
      break;
    case "done":
      statusMessage =
        "✅  سفارش شما با موفقیت ثبت شد لطفا برای گرفتن سفارش خود با ادمین تلگرام در ارتباط باشید";
      break;
    case "rejected":
      statusMessage =
        "❌ متاسفیم، سفارش شما رد شد. برای اطلاعات بیشتر با پشتیبانی تماس بگیرید.";
      break;
    default:
      statusMessage = "❓ وضعیت نامشخص است.";
      break;
  }

  // ارسال پیام به کاربر
  try {
    await bot.telegram.sendMessage(userChatId, statusMessage);
    await ctx.answerCbQuery("✅ وضعیت برای کاربر ارسال شد", {
      show_alert: true,
    });
  } catch (error) {
    console.error("❌ خطا در ارسال پیام به کاربر:", error);
    await ctx.answerCbQuery("❌ ارسال پیام به کاربر ناموفق بود", {
      show_alert: true,
    });
  }
});

module.exports = {
  fetchGoldPrice,
  extractVariables,
  send_cardNumber,
  calc_price,
  status: userState,
};
