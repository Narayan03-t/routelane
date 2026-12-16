const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const Merchant = require("../models/Merchant");
const RefreshToken = require("../models/RefreshToken");
const { hashSha256 } = require("../utils/crypto");
const { recordAuditEvent } = require("../services/auditService");

const BCRYPT_COST = 12;
const ACCESS_TOKEN_TTL = "15m";
const REFRESH_TOKEN_TTL = "7d";
const REFRESH_TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const REFRESH_COOKIE_NAME = "refreshToken";

const getRefreshCookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/api/auth",
  maxAge: REFRESH_TOKEN_MAX_AGE_MS,
});

const issueTokenPair = async (merchant, response) => {
  const merchantId = merchant._id.toString();

  const accessToken = jwt.sign(
    {
      sub: merchantId,
      email: merchant.email,
      type: "access",
    },
    process.env.JWT_SECRET,
    {
      expiresIn: ACCESS_TOKEN_TTL,
      algorithm: "HS256",
    }
  );

  const refreshToken = jwt.sign(
    {
      sub: merchantId,
      jti: crypto.randomUUID(),
      type: "refresh",
    },
    process.env.JWT_REFRESH_SECRET,
    {
      expiresIn: REFRESH_TOKEN_TTL,
      algorithm: "HS256",
    }
  );

  await RefreshToken.create({
    merchantId: merchant._id,
    tokenHash: hashSha256(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_MAX_AGE_MS),
  });

  response.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());

  return accessToken;
};

const formatMerchantPayload = (merchant) => ({
  id: merchant._id.toString(),
  name: merchant.name,
  email: merchant.email,
  createdAt: merchant.createdAt,
});

const register = async (request, response, next) => {
  try {
    const { name, email, password } = request.body;

    const existingMerchant = await Merchant.findOne({ email }).lean();
    if (existingMerchant) {
      return response.status(409).json({
        message: "An account with this email already exists.",
      });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    const merchant = await Merchant.create({
      name,
      email,
      passwordHash,
    });

    const accessToken = await issueTokenPair(merchant, response);

    await recordAuditEvent({
      merchantId: merchant._id,
      action: "REGISTER",
      ip: request.ip,
    });

    return response.status(201).json({
      accessToken,
      merchant: formatMerchantPayload(merchant),
    });
  } catch (error) {
    if (error.code === 11000) {
      return response.status(409).json({
        message: "An account with this email already exists.",
      });
    }
    return next(error);
  }
};

const login = async (request, response, next) => {
  try {
    const { email, password } = request.body;

    const merchant = await Merchant.findOne({ email }).select("+passwordHash");

    if (!merchant) {
      await recordAuditEvent({
        merchantId: null,
        action: "LOGIN_FAILED",
        ip: request.ip,
        details: "unknown_merchant",
      });
      return response.status(401).json({
        message: "Invalid credentials.",
      });
    }

    const passwordMatches = await bcrypt.compare(password, merchant.passwordHash);

    if (!passwordMatches) {
      await recordAuditEvent({
        merchantId: merchant._id,
        action: "LOGIN_FAILED",
        ip: request.ip,
        details: "invalid_password",
      });
      return response.status(401).json({
        message: "Invalid credentials.",
      });
    }

    const accessToken = await issueTokenPair(merchant, response);

    await recordAuditEvent({
      merchantId: merchant._id,
      action: "LOGIN_SUCCESS",
      ip: request.ip,
    });

    return response.json({
      accessToken,
      merchant: formatMerchantPayload(merchant),
    });
  } catch (error) {
    return next(error);
  }
};

const refresh = async (request, response, next) => {
  const incomingToken = request.cookies?.[REFRESH_COOKIE_NAME];

  if (!incomingToken || typeof incomingToken !== "string") {
    return response.status(401).json({
      message: "Refresh token missing.",
    });
  }

  try {
    const decoded = jwt.verify(incomingToken, process.env.JWT_REFRESH_SECRET, {
      algorithms: ["HS256"],
    });

    if (decoded.type !== "refresh" || !decoded.sub) {
      response.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
      return response.status(401).json({
        message: "Invalid refresh token.",
      });
    }

    const incomingHash = hashSha256(incomingToken);
    const storedToken = await RefreshToken.findOne({ tokenHash: incomingHash });

    if (!storedToken || storedToken.revokedAt) {
      // Token reuse or unknown token: revoke all active sessions for this merchant
      await RefreshToken.updateMany(
        { merchantId: decoded.sub, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      response.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
      return response.status(401).json({
        message: "Refresh token is invalid or revoked.",
      });
    }

    const merchant = await Merchant.findById(decoded.sub);
    if (!merchant) {
      response.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
      return response.status(401).json({
        message: "Merchant account not found.",
      });
    }

    storedToken.revokedAt = new Date();
    await storedToken.save();

    const accessToken = await issueTokenPair(merchant, response);

    return response.json({
      accessToken,
      merchant: formatMerchantPayload(merchant),
    });
  } catch {
    response.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
    return response.status(401).json({
      message: "Invalid or expired refresh token.",
    });
  }
};

const logout = async (request, response, next) => {
  try {
    const incomingToken = request.cookies?.[REFRESH_COOKIE_NAME];

    if (incomingToken && typeof incomingToken === "string") {
      await RefreshToken.updateOne(
        { tokenHash: hashSha256(incomingToken), revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }

    response.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
    return response.json({
      message: "Logged out successfully.",
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  register,
  login,
  refresh,
  logout,
};
