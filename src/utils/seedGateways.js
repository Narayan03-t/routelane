require("dotenv").config();

const mongoose = require("mongoose");

const Gateway = require("../models/Gateway");

const defaultGateways = [
  {
    name: "GatewayA",
    totalAttempts: 0,
    successCount: 0,
    successRate: 100,
    avgLatency: 0,
  },
  {
    name: "GatewayB",
    totalAttempts: 0,
    successCount: 0,
    successRate: 100,
    avgLatency: 0,
  },
  {
    name: "GatewayC",
    totalAttempts: 0,
    successCount: 0,
    successRate: 100,
    avgLatency: 0,
  },
];

const seedGateways = async () => {
  if (!process.env.MONGO_URI) {
    console.error("Gateway seed failed: MONGO_URI is not set.");
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(process.env.MONGO_URI);

    for (const gateway of defaultGateways) {
      await Gateway.findOneAndUpdate(
        { name: gateway.name },
        { $setOnInsert: gateway },
        {
          returnDocument: "after",
          upsert: true,
        }
      );
    }

    console.log("Gateway seed completed successfully.");
  } catch (error) {
    console.error("Gateway seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
};

seedGateways();
