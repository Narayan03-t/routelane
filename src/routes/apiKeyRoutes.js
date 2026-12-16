const express = require("express");

const {
  createKey,
  listKeys,
  revokeKey,
  rotateKey,
} = require("../controllers/apiKeyController");
const { requireAuth } = require("../middleware/authMiddleware");
const { validateCreateApiKey } = require("../middleware/authValidation");

const router = express.Router();

router.use(requireAuth);

router.post("/", validateCreateApiKey, createKey);
router.get("/", listKeys);
router.post("/:id/revoke", revokeKey);
router.post("/:id/rotate", rotateKey);

module.exports = router;
