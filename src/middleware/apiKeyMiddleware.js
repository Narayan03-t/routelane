const ApiKey = require("../models/ApiKey");
const Merchant = require("../models/Merchant");
const {
  API_KEY_PREFIX_LENGTH,
  hashSha256,
  timingSafeEqualHex,
} = require("../utils/crypto");

const requireApiKey = async (request, response, next) => {
  const rawKey = request.header("X-API-Key");

  if (!rawKey || typeof rawKey !== "string") {
    return response.status(401).json({
      message: "Missing X-API-Key header.",
    });
  }

  const trimmedKey = rawKey.trim();

  if (
    (!trimmedKey.startsWith("pk_test_") && !trimmedKey.startsWith("pk_live_")) ||
    trimmedKey.length < API_KEY_PREFIX_LENGTH + 16
  ) {
    return response.status(401).json({
      message: "Invalid API key.",
    });
  }

  try {
    const keyPrefix = trimmedKey.slice(0, API_KEY_PREFIX_LENGTH);
    const incomingHash = hashSha256(trimmedKey);

    const candidates = await ApiKey.find({ keyPrefix }).select("+keyHash");

    const matchedKey = candidates.find((candidate) =>
      timingSafeEqualHex(incomingHash, candidate.keyHash)
    );

    if (!matchedKey) {
      return response.status(401).json({
        message: "Invalid API key.",
      });
    }

    if (matchedKey.revokedAt) {
      return response.status(401).json({
        message: "API key has been revoked.",
      });
    }

    const merchant = await Merchant.findById(matchedKey.merchantId).lean();

    if (!merchant) {
      return response.status(401).json({
        message: "Merchant account not found.",
      });
    }

    await ApiKey.updateOne(
      { _id: matchedKey._id },
      { $set: { lastUsedAt: new Date() } }
    );

    request.merchant = {
      id: merchant._id.toString(),
      name: merchant.name,
      email: merchant.email,
    };
    request.apiKey = {
      id: matchedKey._id.toString(),
      keyPrefix: matchedKey.keyPrefix,
      mode: matchedKey.mode,
    };

    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  requireApiKey,
};
