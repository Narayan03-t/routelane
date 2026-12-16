const express = require("express");

const {
  register,
  login,
  refresh,
  logout,
} = require("../controllers/authController");
const {
  validateRegister,
  validateLogin,
} = require("../middleware/authValidation");
const { loginLimiter } = require("../middleware/rateLimiter");

const router = express.Router();

router.post("/register", validateRegister, register);
router.post("/login", loginLimiter, validateLogin, login);
router.post("/refresh", refresh);
router.post("/logout", logout);

module.exports = router;
