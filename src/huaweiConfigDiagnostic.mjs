const MAX_CONFIG_BYTES = 5 * 1024 * 1024;

function decodeXmlAttribute(value) {
  return value.replace(/&(quot|apos|lt|gt|amp|#x[0-9a-fA-F]+|#[0-9]+);/g, (entity, reference) => {
    if (reference[0] === "#") {
      const codePoint = reference[1] === "x"
        ? Number.parseInt(reference.slice(2), 16)
        : Number.parseInt(reference.slice(1), 10);
      return String.fromCodePoint(codePoint);
    }
    return {quot: '"', apos: "'", lt: "<", gt: ">", amp: "&"}[reference];
  });
}

function trimXmlWhitespace(value) {
  return value.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");
}

function readAttribute(attributes, name) {
  let remaining = attributes;
  while (remaining.length) {
    const whitespace = remaining.match(/^[ \t\r\n]+/);
    if (whitespace) remaining = remaining.slice(whitespace[0].length);
    if (!remaining) break;
    const match = remaining.match(/^([A-Za-z_][A-Za-z0-9_.:-]*)[ \t\r\n]*=[ \t\r\n]*(["'])([\s\S]*?)\2/);
    if (!match) return null;
    if (match[1] === name) return trimXmlWhitespace(decodeXmlAttribute(match[3]));
    remaining = remaining.slice(match[0].length);
  }
  return null;
}
function readElement(xml, name) {
  const tokens = xml.match(/<(?:[^"'<>]|"[^"]*"|'[^']*')+>|[^<]+/g) || [];
  let depth = 0;
  let candidate = null;
  for (const token of tokens) {
    if (!token.startsWith("<")) {
      if (candidate && !candidate.hasNestedElements) candidate.value += token;
      continue;
    }
    const tag = token.match(/^<(\/)?([A-Za-z_][A-Za-z0-9_.:-]*)(?:\s(?:"[^"]*"|'[^']*'|[^"'<>])*)?(\/?)>$/);
    if (!tag) continue;
    const closing = Boolean(tag[1]);
    const tagName = tag[2];
    const selfClosing = Boolean(tag[3]);
    if (closing) {
      if (candidate && depth === 1 && tagName === name) {
        const value = candidate.hasNestedElements ? null : candidate.value;
        return value === null ? null : trimXmlWhitespace(decodeXmlAttribute(value));
      }
      depth -= 1;
      continue;
    }
    if (depth === 0 && tagName === name && !selfClosing) {
      candidate = {value: "", hasNestedElements: false};
    } else if (candidate) {
      candidate.hasNestedElements = true;
    }
    if (!selfClosing) depth += 1;
  }
  return null;
}

function isValidXmlCodePoint(codePoint) {
  return codePoint === 0x9 || codePoint === 0xa || codePoint === 0xd
    || (codePoint >= 0x20 && codePoint <= 0xd7ff)
    || (codePoint >= 0xe000 && codePoint <= 0xfffd)
    || (codePoint >= 0x10000 && codePoint <= 0x10ffff);
}

function hasInvalidXmlCharacters(value) {
  for (const character of value) {
    if (!isValidXmlCodePoint(character.codePointAt(0))) return true;
  }
  return false;
}

function hasInvalidXmlEntityReference(value) {
  if (/&(?!#(?:[0-9]+|x[0-9a-fA-F]+);|amp;|lt;|gt;|quot;|apos;)/.test(value)) return true;
  for (const match of value.matchAll(/&#(x[0-9a-fA-F]+|[0-9]+);/g)) {
    const codePoint = match[1][0] === "x"
      ? Number.parseInt(match[1].slice(1), 16)
      : Number.parseInt(match[1], 10);
    if (!Number.isSafeInteger(codePoint) || !isValidXmlCodePoint(codePoint)) return true;
  }
  return false;
}

function validateTagSyntax(token, name, closing, selfClosing) {
  if (closing) {
    if (!token.endsWith(">") || token.slice(2, -1) !== name) {
      throw new Error("The configuration XML contains an invalid closing tag.");
    }
    return;
  }
  const start = token.indexOf(name) + name.length;
  let attributes = token.slice(start, token.length - (selfClosing ? 2 : 1));
  const seen = new Set();
  while (attributes.length) {
    const whitespace = attributes.match(/^[ \t\r\n]+/);
    if (whitespace) attributes = attributes.slice(whitespace[0].length);
    if (!attributes) break;
    const attribute = attributes.match(/^([A-Za-z_][A-Za-z0-9_.:-]*)[ \t\r\n]*=[ \t\r\n]*(["'])(.*?)\2/s);
    if (!attribute) throw new Error("The configuration XML contains a malformed or unquoted attribute.");
    if (seen.has(attribute[1])) throw new Error("The configuration XML contains a duplicate attribute.");
    if (hasInvalidXmlCharacters(attribute[3]) || hasInvalidXmlEntityReference(attribute[3])) {
      throw new Error("The configuration XML contains an invalid entity reference.");
    }
    seen.add(attribute[1]);
    attributes = attributes.slice(attribute[0].length);
    if (attributes.length && !/^[ \t\r\n]/.test(attributes)) {
      throw new Error("The configuration XML contains a malformed or unquoted attribute.");
    }
  }
}

function validateXmlDocument(xml) {
  // XML 1.0 forbids these literal code points in every markup context, including comments and CDATA.
  if (hasInvalidXmlCharacters(xml)) throw new Error("The configuration XML contains an invalid XML character or invalid entity reference.");
  const hasXmlDeclaration = /^<\?xml(?:\s|\?)/i.test(xml);
  const declaration = xml.match(/^(<\?xml[ \t\r\n]+([^?]*)\?>)/);
  if (hasXmlDeclaration) {
    const validDeclaration = declaration
      && /^version[ \t\r\n]*=[ \t\r\n]*(["'])1\.0\1(?:[ \t\r\n]+encoding[ \t\r\n]*=[ \t\r\n]*(["'])[Uu][Tt][Ff]-8\2)?(?:[ \t\r\n]+standalone[ \t\r\n]*=[ \t\r\n]*(["'])(?:yes|no)\3)?[ \t\r\n]*$/.test(declaration[2]);
    if (!validDeclaration) throw new Error("The configuration XML has a malformed or unsupported XML declaration.");
  }
  const withoutDeclaration = declaration
    ? xml.replace(declaration[1], (match) => " ".repeat(match.length))
    : xml;
  if (/<!DOCTYPE|<!ENTITY/i.test(withoutDeclaration)) throw new Error("DTD/entity declarations are not accepted for local inspection.");
  if (/<\?/.test(withoutDeclaration)) throw new Error("Unsupported processing instruction in configuration XML.");
  const tokens = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\/?[A-Za-z_][A-Za-z0-9_.:-]*(?:(?:"[^"]*"|'[^']*'|[^"'<>])*)\/?>|[^<]+|</g;
  const stack = [];
  let rootName = null;
  let offset = 0;
  for (const match of withoutDeclaration.matchAll(tokens)) {
    if (match.index !== offset) throw new Error("The configuration XML is malformed.");
    const token = match[0];
    offset += token.length;
    if (token.startsWith("<!--")) {
      const comment = token.slice(4, -3);
      if (!token.endsWith("-->") || comment.includes("--") || comment.endsWith("-")) throw new Error("The configuration XML is malformed.");
      continue;
    }
    if (token.startsWith("<![CDATA[")) {
      if (stack.length === 0 || !token.endsWith("]]>")) throw new Error("The configuration XML is malformed.");
      continue;
    }
    if (!token.startsWith("<")) {
      if (stack.length === 0 && /[^ \t\r\n]/.test(token)) throw new Error("The configuration XML is malformed.");
      // The CDATA terminator is reserved and cannot appear in ordinary character data.
      if (token.includes("]]>")) throw new Error("The configuration XML is malformed.");
      if (hasInvalidXmlCharacters(token) || hasInvalidXmlEntityReference(token)) {
        throw new Error("The configuration XML contains an invalid entity reference.");
      }
      continue;
    }
    if (token === "<") throw new Error("The configuration XML is malformed.");
    const closing = token.startsWith("</");
    const selfClosing = token.endsWith("/>");
    const name = token.match(/^<\/?([A-Za-z_][A-Za-z0-9_.:-]*)/)?.[1];
    if (!name) throw new Error("The configuration XML is malformed.");
    validateTagSyntax(token, name, closing, selfClosing);
    if (!closing && name === "ManagementServer" && stack.length !== 1) {
      throw new Error("The Huawei ManagementServer section must be a direct child of InternetGatewayDevice.");
    }
    if (closing) {
      if (selfClosing || stack.pop() !== name) throw new Error("The configuration XML has mismatched tags.");
      continue;
    }
    if (stack.length === 0) {
      if (rootName !== null) throw new Error("The configuration XML contains multiple root elements.");
      rootName = name;
    }
    if (!selfClosing) stack.push(name);
  }
  if (rootName !== null && rootName !== "InternetGatewayDevice") {
    throw new Error("The selected file does not look like a Huawei InternetGatewayDevice XML export.");
  }
  if (offset !== withoutDeclaration.length || stack.length !== 0 || rootName !== "InternetGatewayDevice") {
    throw new Error("The configuration XML is incomplete or does not have an InternetGatewayDevice root.");
  }
}

function normalizeBoolean(value) {
  if (value === null) return "unknown";
  if (/^(1|true|yes)$/i.test(value)) return "enabled";
  if (/^(0|false|no)$/i.test(value)) return "disabled";
  return "unknown";
}

export function inspectHuaweiConfigText(input) {
  if (typeof input !== "string" || !input.trim()) throw new Error("The selected file is empty.");
  if (new TextEncoder().encode(input).byteLength > MAX_CONFIG_BYTES) throw new Error("Configuration file exceeds the 5 MB local inspection limit.");
  // UTF-8 XML exports may begin with a BOM; accept it only at the document start.
  if (input.charCodeAt(0) === 0xfeff) input = input.slice(1);
  validateXmlDocument(input);
  const xml = input.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  const sections = [...xml.matchAll(/<ManagementServer\b(?:(?:"[^"]*"|'[^']*'|[^"'<>])*)\/?[ \t\r\n]*>/g)];
  if (sections.length !== 1) throw new Error(sections.length ? "Multiple ManagementServer sections are ambiguous and are not accepted." : "The Huawei ManagementServer / TR-069 section was not found in this export.");
  const sectionMatch = xml.match(/<ManagementServer\b((?:"[^"]*"|'[^']*'|[^"'<>])*)>(?:([\s\S]*?)<\/ManagementServer[ \t\r\n]*>)?/);
  if (!sectionMatch) throw new Error("The Huawei ManagementServer / TR-069 section was not found in this export.");
  const attrs = (sectionMatch[1] || "").replace(/\/[ \t\r\n]*$/, "");
  const body = sectionMatch[2] || "";
  const read = (name) => readAttribute(attrs, name) ?? readElement(body, name);
  const cwmp = normalizeBoolean(read("EnableCWMP"));
  const periodicInform = normalizeBoolean(read("PeriodicInformEnable"));
  const rawInterval = read("PeriodicInformInterval");
  const interval = rawInterval !== null && /^\d{1,9}$/.test(rawInterval) ? Number(rawInterval) : null;
  const validInterval = Number.isSafeInteger(interval) && interval > 0 ? interval : null;
  const acsUrlConfigured = Boolean(read("URL"));
  const acsUsernameConfigured = Boolean(read("Username"));
  const acsPasswordConfigured = Boolean(read("Password"));
  const connectionRequestUrlConfigured = Boolean(read("ConnectionRequestURL"));
  const connectionRequestCredentialsConfigured = Boolean(read("ConnectionRequestUsername")) && Boolean(read("ConnectionRequestPassword"));
  const stun = normalizeBoolean(read("STUNEnable"));
  const connectionReady = cwmp === "enabled" && periodicInform === "enabled" && validInterval !== null && acsUrlConfigured;
  return {
    format: "huawei-internet-gateway-device",
    cwmp,
    periodicInform,
    periodicInformIntervalSeconds: validInterval,
    acsUrlConfigured,
    acsUsernameConfigured,
    acsPasswordConfigured,
    connectionRequestUrlConfigured,
    connectionRequestCredentialsConfigured,
    stun,
    managementServerFound: true,
    safeToRestore: false,
    connectionReady,
    warnings: [
      "This is a local diagnostic only; RouterGuard does not upload, store, decrypt or apply the configuration file.",
      cwmp !== "enabled" ? "CWMP is not confirmed enabled in this backup; a live RouterGuard connection is not established." : "",
      periodicInform !== "enabled" ? "Periodic Inform is not confirmed enabled; the router may not initiate its scheduled ACS contact." : "",
      validInterval === null ? "A valid positive Periodic Inform interval was not detected." : "",
      acsUrlConfigured ? "An ACS URL is already configured. Do not replace it unless you have confirmed it is customer-controlled and authorized." : "No ACS URL is configured in the detected ManagementServer section.",
      "ACS username/password values are reported only as configured or blank; their contents are never returned.",
      "All required backup indicators being present still does not prove authenticated live ACS connectivity or restore compatibility."
    ].filter(Boolean)
  };
}

export function inspectHuaweiConfigFile(file) {
  if (!file || typeof file.text !== "function") return Promise.reject(new Error("Select a configuration XML file."));
  if (!Number.isFinite(file.size) || file.size > MAX_CONFIG_BYTES) return Promise.reject(new Error("Configuration file exceeds the 5 MB local inspection limit."));
  return file.text().then(inspectHuaweiConfigText);
}
