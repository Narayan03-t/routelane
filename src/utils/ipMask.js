/**
 * Masks the host portion of IPv4/IPv6 addresses for privacy-safe logging.
 */
const maskIp = (rawIp) => {
  if (!rawIp || typeof rawIp !== "string") {
    return "unknown";
  }

  const normalized = rawIp.startsWith("::ffff:") ? rawIp.slice(7) : rawIp;

  if (normalized.includes(".")) {
    const octets = normalized.split(".");
    if (octets.length === 4) {
      return `${octets[0]}.${octets[1]}.x.x`;
    }
  }

  if (normalized.includes(":")) {
    const segments = normalized.split(":").filter(Boolean);
    if (segments.length >= 2) {
      return `${segments[0]}:${segments[1]}:x:x`;
    }
    return "::x";
  }

  return "unknown";
};

module.exports = {
  maskIp,
};
