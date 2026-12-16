require("dotenv").config();

const mongoose = require("mongoose");
const { createApp } = require("./src/app");

const PORT = process.env.PORT || 3000;
const REQUIRED_ENV_VARS = ["MONGO_URI", "JWT_SECRET", "JWT_REFRESH_SECRET"];

const missingEnv = REQUIRED_ENV_VARS.filter((name) => !process.env[name]);
if (missingEnv.length > 0) {
  console.error(
    `Startup failed: missing required environment variables: ${missingEnv.join(", ")}`
  );
  process.exit(1);
}

const app = createApp();

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB connected successfully");

    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  });
