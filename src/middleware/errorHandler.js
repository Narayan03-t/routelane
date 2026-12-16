const errorHandler = (error, request, response, next) => {
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return response.status(400).json({
      error: "Invalid JSON payload.",
    });
  }

  console.error("Unhandled error:", error.message);

  return response.status(500).json({
    error: "Internal server error.",
  });
};

module.exports = {
  errorHandler,
};
