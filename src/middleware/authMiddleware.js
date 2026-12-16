const jwt = require("jsonwebtoken");
const Merchant = require("../models/Merchant");

const requireAuth = async (request, response, next) => {
  const authHeader = request.header("Authorization");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return response.status(401).json({
      message: "Authentication required.",
    });
  }

  const token = authHeader.slice(7).trim();

  if (!token) {
    return response.status(401).json({
      message: "Authentication required.",
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });

    if (decoded.type !== "access" || !decoded.sub) {
      return response.status(401).json({
        message: "Invalid access token.",
      });
    }

    const merchant = await Merchant.findById(decoded.sub).lean();

    if (!merchant) {
      return response.status(401).json({
        message: "Merchant account not found.",
      });
    }

    request.merchant = {
      id: merchant._id.toString(),
      name: merchant.name,
      email: merchant.email,
    };

    return next();
  } catch {
    return response.status(401).json({
      message: "Invalid or expired access token.",
    });
  }
};

module.exports = {
  requireAuth,
};
