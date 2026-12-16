const crypto = require("crypto");

const API_KEY_PREFIX_LENGTH = 16;

const hashSha256 = (value) => {
  return crypto.createHash("sha256").update(value).digest("hex");
};

const timingSafeEqualHex = (hexA, hexB) => {
  if (typeof hexA !== "string" || typeof hexB !== "string") {
    return false;
  }

  const bufA = Buffer.from(hexA, "hex");
  const bufB = Buffer.from(hexB, "hex");

  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }

  return crypto.timingSafeEqual(bufA, bufB);
};

const generateApiKey = (mode = "test") => {
  const safeMode = mode === "live" ? "live" : "test";
  const secret = crypto.randomBytes(32).toString("hex");
  const rawKey = `pk_${safeMode}_${secret}`;
  const keyPrefix = rawKey.slice(0, API_KEY_PREFIX_LENGTH);
  const keyHash = hashSha256(rawKey);

  return {
    rawKey,
    keyPrefix,
    keyHash,
    mode: safeMode,
  };
};

module.exports = {
  API_KEY_PREFIX_LENGTH,
  hashSha256,
  timingSafeEqualHex,
  generateApiKey,
};
