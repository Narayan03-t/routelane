const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 72;

const ensureJsonObject = (request, response) => {
  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    response.status(400).json({
      message: "Request body must be a JSON object.",
    });
    return false;
  }
  return true;
};

const validateRegister = (request, response, next) => {
  if (!ensureJsonObject(request, response)) {
    return;
  }

  const { name, email, password } = request.body;

  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100) {
    return response.status(400).json({
      message: "Name must be between 2 and 100 characters.",
    });
  }

  if (typeof email !== "string") {
    return response.status(400).json({
      message: "Valid email is required.",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail) || normalizedEmail.length > 254) {
    return response.status(400).json({
      message: "Valid email is required.",
    });
  }

  if (typeof password !== "string") {
    return response.status(400).json({
      message: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
    });
  }

  const trimmedPassword = password.trim();
  if (
    trimmedPassword.length < MIN_PASSWORD_LENGTH ||
    trimmedPassword.length > MAX_PASSWORD_LENGTH
  ) {
    return response.status(400).json({
      message: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
    });
  }

  request.body.name = name.trim();
  request.body.email = normalizedEmail;
  request.body.password = trimmedPassword;
  return next();
};

const validateLogin = (request, response, next) => {
  if (!ensureJsonObject(request, response)) {
    return;
  }

  const { email, password } = request.body;

  if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim().toLowerCase())) {
    return response.status(400).json({
      message: "Valid email is required.",
    });
  }

  if (typeof password !== "string" || password.trim().length === 0 || password.trim().length > MAX_PASSWORD_LENGTH) {
    return response.status(400).json({
      message: "Password is required.",
    });
  }

  request.body.email = email.trim().toLowerCase();
  request.body.password = password.trim();
  return next();
};

const validateCreateApiKey = (request, response, next) => {
  if (!ensureJsonObject(request, response)) {
    return;
  }

  const { name, mode } = request.body;

  if (typeof name !== "string" || name.trim().length < 1 || name.trim().length > 64) {
    return response.status(400).json({
      message: "API key name must be between 1 and 64 characters.",
    });
  }

  if (mode !== undefined && mode !== "test" && mode !== "live") {
    return response.status(400).json({
      message: "API key mode must be 'test' or 'live'.",
    });
  }

  request.body.name = name.trim();
  request.body.mode = mode || "test";
  return next();
};

module.exports = {
  validateRegister,
  validateLogin,
  validateCreateApiKey,
};
