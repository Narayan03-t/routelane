require("dotenv").config();

const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

const Merchant = require("../models/Merchant");
const Transaction = require("../models/Transaction");

const DEMO_EMAIL = process.env.DEMO_MERCHANT_EMAIL || "demo@routelane.local";

const migrateLegacyTransactions = async () => {
  if (!process.env.MONGO_URI) {
    console.error("Migration failed: MONGO_URI is not set.");
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(process.env.MONGO_URI);

    let demoMerchant = await Merchant.findOne({ email: DEMO_EMAIL.toLowerCase() });

    if (!demoMerchant) {
      const generatedPassword =
        process.env.DEMO_MERCHANT_PASSWORD || crypto.randomBytes(24).toString("hex");
      const passwordHash = await bcrypt.hash(generatedPassword, 12);

      demoMerchant = await Merchant.create({
        name: "Routelane Demo Merchant",
        email: DEMO_EMAIL.toLowerCase(),
        passwordHash,
      });
      console.log(`Created demo merchant (${demoMerchant.email}) for legacy data.`);
    }

    // Drop legacy single-field unique index on transactionId if it exists
    try {
      await Transaction.collection.dropIndex("transactionId_1");
      console.log("Dropped legacy transactionId_1 unique index.");
    } catch (indexError) {
      if (indexError.codeName !== "IndexNotFound") {
        throw indexError;
      }
    }

    const result = await Transaction.updateMany(
      {
        $or: [{ merchantId: { $exists: false } }, { merchantId: null }],
      },
      {
        $set: { merchantId: demoMerchant._id },
      }
    );

    await Transaction.syncIndexes();

    console.log(
      `Migration completed. Updated ${result.modifiedCount} legacy transaction(s).`
    );
  } catch (error) {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
};

migrateLegacyTransactions();
