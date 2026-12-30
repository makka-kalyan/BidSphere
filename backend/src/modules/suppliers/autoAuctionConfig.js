import mongoose from "mongoose";

import User from "../../models/User.js";

const getAutoAuctionConfig = () => {
  const sellerId = process.env.AUTO_AUCTION_SELLER_ID?.trim();

  const botIds = (process.env.AUTO_AUCTION_BOT_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (!sellerId || !mongoose.isValidObjectId(sellerId)) {
    throw new Error("AUTO_AUCTION_SELLER_ID is missing or invalid.");
  }

  if (botIds.length < 2) {
    throw new Error("At least two AUTO_AUCTION_BOT_IDS are required.");
  }

  if (botIds.some((id) => !mongoose.isValidObjectId(id))) {
    throw new Error("One or more AUTO_AUCTION_BOT_IDS are invalid.");
  }

  const normalizedBotIds = botIds.map((id) => id.toLowerCase());

  if (new Set(normalizedBotIds).size !== normalizedBotIds.length) {
    throw new Error("Duplicate bot IDs found in AUTO_AUCTION_BOT_IDS.");
  }

  if (normalizedBotIds.includes(sellerId.toLowerCase())) {
    throw new Error("The automated seller cannot also be a bot bidder.");
  }

  return {
    sellerId,
    botIds,
  };
};

const validateAutoAuctionAccounts = async () => {
  const config = getAutoAuctionConfig();

  const accountIds = [config.sellerId, ...config.botIds];

  const accounts = await User.find({
    _id: { $in: accountIds },
  })
    .select("_id role isActive")
    .lean();

  const accountMap = new Map(
    accounts.map((account) => [account._id.toString(), account]),
  );

  const seller = accountMap.get(config.sellerId);

  if (!seller || seller.role !== "seller" || !seller.isActive) {
    throw new Error(
      "Automated auction seller account is missing, inactive, or has an incorrect role.",
    );
  }

  for (const botId of config.botIds) {
    const bot = accountMap.get(botId);

    if (!bot || bot.role !== "buyer" || !bot.isActive) {
      throw new Error(
        `Automated auction bot account ${botId} is missing, inactive, or has an incorrect role.`,
      );
    }
  }

  return config;
};

const autoAuctionConfig = {
  getAutoAuctionConfig,
  validateAutoAuctionAccounts,
};

export { getAutoAuctionConfig, validateAutoAuctionAccounts };

export default autoAuctionConfig;
