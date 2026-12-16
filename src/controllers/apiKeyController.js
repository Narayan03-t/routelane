const mongoose = require("mongoose");
const ApiKey = require("../models/ApiKey");
const { generateApiKey } = require("../utils/crypto");
const { recordAuditEvent } = require("../services/auditService");

const formatApiKeySummary = (keyDoc) => ({
  id: keyDoc._id.toString(),
  name: keyDoc.name,
  keyPrefix: keyDoc.keyPrefix,
  mode: keyDoc.mode,
  lastUsedAt: keyDoc.lastUsedAt,
  revokedAt: keyDoc.revokedAt,
  createdAt: keyDoc.createdAt,
});

const createKey = async (request, response, next) => {
  try {
    const { name, mode } = request.body;
    const { rawKey, keyPrefix, keyHash, mode: safeMode } = generateApiKey(mode);

    const apiKeyDoc = await ApiKey.create({
      merchantId: request.merchant.id,
      name,
      keyPrefix,
      keyHash,
      mode: safeMode,
    });

    await recordAuditEvent({
      merchantId: request.merchant.id,
      action: "KEY_CREATED",
      ip: request.ip,
      details: `prefix:${keyPrefix}`,
    });

    return response.status(201).json({
      ...formatApiKeySummary(apiKeyDoc),
      apiKey: rawKey,
    });
  } catch (error) {
    return next(error);
  }
};

const listKeys = async (request, response, next) => {
  try {
    const keys = await ApiKey.find({ merchantId: request.merchant.id }).sort({
      createdAt: -1,
    });

    return response.json(keys.map(formatApiKeySummary));
  } catch (error) {
    return next(error);
  }
};

const revokeKey = async (request, response, next) => {
  try {
    const { id } = request.params;

    if (!mongoose.isValidObjectId(id)) {
      return response.status(400).json({
        message: "Invalid API key ID.",
      });
    }

    const keyDoc = await ApiKey.findOne({
      _id: id,
      merchantId: request.merchant.id,
    });

    if (!keyDoc) {
      return response.status(404).json({
        message: "API key not found.",
      });
    }

    if (keyDoc.revokedAt) {
      return response.status(400).json({
        message: "API key is already revoked.",
      });
    }

    keyDoc.revokedAt = new Date();
    await keyDoc.save();

    await recordAuditEvent({
      merchantId: request.merchant.id,
      action: "KEY_REVOKED",
      ip: request.ip,
      details: `prefix:${keyDoc.keyPrefix}`,
    });

    return response.json(formatApiKeySummary(keyDoc));
  } catch (error) {
    return next(error);
  }
};

const rotateKey = async (request, response, next) => {
  try {
    const { id } = request.params;

    if (!mongoose.isValidObjectId(id)) {
      return response.status(400).json({
        message: "Invalid API key ID.",
      });
    }

    const existingKey = await ApiKey.findOne({
      _id: id,
      merchantId: request.merchant.id,
    });

    if (!existingKey) {
      return response.status(404).json({
        message: "API key not found.",
      });
    }

    if (existingKey.revokedAt) {
      return response.status(400).json({
        message: "Cannot rotate a revoked API key.",
      });
    }

    existingKey.revokedAt = new Date();
    await existingKey.save();

    const { rawKey, keyPrefix, keyHash, mode } = generateApiKey(existingKey.mode);

    const newKeyDoc = await ApiKey.create({
      merchantId: request.merchant.id,
      name: existingKey.name,
      keyPrefix,
      keyHash,
      mode,
    });

    await recordAuditEvent({
      merchantId: request.merchant.id,
      action: "KEY_ROTATED",
      ip: request.ip,
      details: `old:${existingKey.keyPrefix} new:${keyPrefix}`,
    });

    return response.status(201).json({
      ...formatApiKeySummary(newKeyDoc),
      rotatedFromId: existingKey._id.toString(),
      apiKey: rawKey,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createKey,
  listKeys,
  revokeKey,
  rotateKey,
};
