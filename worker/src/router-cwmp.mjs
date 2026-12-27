function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
export function generateCwmpSecret() {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}
export async function hashCwmpSecret(secret) {
  if (typeof secret !== "string" || secret.length < 32 || secret.length > 128) throw new Error("invalid_cwmp_secret");
  return toBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret))));
}
function constantTimeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  let difference = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) difference |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  return difference === 0;
}
export async function verifyCwmpSecret(secret, expectedHash) {
  if (typeof expectedHash !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(expectedHash)) return false;
  try { return constantTimeEqual(await hashCwmpSecret(secret), expectedHash); } catch { return false; }
}
export function parseBasicAuthorization(header) {
  // A RouterGuard username (max 87 chars), separator, and secret (max 128 chars)
  // fit within 216 decoded bytes / 288 canonical Base64 characters.
  if (typeof header !== "string" || header.length > 294) return null;
  const match = header.match(/^Basic ([A-Za-z0-9+/]+={0,2})$/i);
  if (!match) return null;
  const encoded = match[1];
  if (encoded.length > 288 || encoded.length % 4 !== 0) return null;
  try {
    const binary = atob(encoded);
    if (btoa(binary) !== encoded) return null;
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(
      Uint8Array.from(binary, character => character.charCodeAt(0))
    );
    const separator = decoded.indexOf(":");
    if (separator < 1) return null;
    const username = decoded.slice(0, separator);
    const password = decoded.slice(separator + 1);
    if (!/^rgcwmp_[A-Za-z0-9_-]{20,80}$/.test(username) || password.length < 32 || password.length > 128) return null;
    return { username, password };
  } catch { return null; }
}
function decodeXmlAttributeValue(value) {
  // XML attribute-value normalization maps literal tab, LF, and CR to spaces;
  // character references are expanded afterward and retain their referenced character.
  const normalized = value.replace(/\r\n?/g, "\n").replace(/[\t\n]/g, " ");
  return decodeXmlText(normalized, false);
}
function decodeXmlText(value, trim = true) {
  if (/<[^>]*>/.test(value)) throw new Error("invalid_cwmp_xml_value");
  const normalized = value.replace(/\r\n?/g, "\n");
  const decoded = normalized.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (entity, code) => {
    if (code === "amp") return "&";
    if (code === "lt") return "<";
    if (code === "gt") return ">";
    if (code === "quot") return '"';
    if (code === "apos") return "'";
    const isHex = code.toLowerCase().startsWith("#x");
    const number = isHex ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);
    if (!Number.isInteger(number) || !isValidXmlCharacter(number)) throw new Error("invalid_cwmp_xml_character");
    return String.fromCodePoint(number);
  });
  return trim ? decoded.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "") : decoded;
}
function readElement(xml, localName) {
  const match = xml.match(new RegExp("<((?:[A-Za-z0-9_.-]+:)?" + localName + ")(?:\\s+(?:\"[^\"]*\"|'[^']*'|[^>])*)?>([\\s\\S]*?)<\\/\\1\\s*>", "i"));
  return match ? decodeXmlText(match[2]) : "";
}
function readUniqueIdentityElement(xml, localName, expectedNamespace) {
  const tagPattern = new RegExp("<((?:[A-Za-z0-9_.-]+:)?" + localName + ")(?:\\s+(?:\"[^\"]*\"|'[^']*'|[^>])*)?(?:\\/?>)", "g");
  const elementPattern = new RegExp("<((?:[A-Za-z0-9_.-]+:)?" + localName + ")(?:\\s+(?:\"[^\"]*\"|'[^']*'|[^>])*)?>([\\s\\S]*?)<\\/\\1\\s*>", "g");
  const tags = [...xml.matchAll(tagPattern)];
  const elements = [...xml.matchAll(elementPattern)];
  const namespaces = elementNamespaceUris(xml, localName);
  const identityDepths = [];
  const tokens = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/?[A-Za-z_][A-Za-z0-9_.:-]*(?:\s+(?:"[^"]*"|'[^']*'|[^<>])*)?\s*\/?>(?:)|[^<]+|</g;
  const stack = [];
  for (const match of xml.matchAll(tokens)) {
    const token = match[0];
    if (!token.startsWith("<") || token.startsWith("<!--") || token.startsWith("<?")) continue;
    if (token.startsWith("</")) {
      stack.pop();
      continue;
    }
    const name = token.match(/^<([A-Za-z_][A-Za-z0-9_.:-]*)/)?.[1];
    if (!name) continue;
    if ((name.split(":").at(-1) || "") === localName) {
      identityDepths.push(stack.length);
    }
    if (!/\/>$/.test(token)) stack.push(name);
  }
  if (tags.length > 1 || elements.length > 1 || namespaces.length !== 1 ||
    namespaces[0] !== expectedNamespace || identityDepths.length !== 1 ||
    identityDepths[0] !== 1) {
    throw new Error("cwmp_device_identity_invalid");
  }
  return elements.length === 1 ? decodeXmlText(elements[0][2]) : "";
}
function isValidXmlCharacter(codePoint) {
  return codePoint === 0x9 || codePoint === 0xa || codePoint === 0xd ||
    (codePoint >= 0x20 && codePoint <= 0xd7ff) ||
    (codePoint >= 0xe000 && codePoint <= 0xfffd) ||
    (codePoint >= 0x10000 && codePoint <= 0x10ffff);
}
function validateXmlReferences(value, characterData = false) {
  for (const character of value) {
    if (!isValidXmlCharacter(character.codePointAt(0))) throw new Error("invalid_cwmp_xml_character");
  }
  // XML forbids ]]> in character data, but it is legal inside attribute values.
  if (characterData && value.includes("]]>")) throw new Error("invalid_cwmp_xml_structure");
  let offset = 0;
  while (true) {
    const ampersand = value.indexOf("&", offset);
    if (ampersand === -1) break;
    const semicolon = value.indexOf(";", ampersand + 1);
    if (semicolon === -1) throw new Error("invalid_cwmp_xml_entity");
    const entity = value.slice(ampersand + 1, semicolon);
    if (entity === "amp" || entity === "lt" || entity === "gt" || entity === "quot" || entity === "apos") {
      offset = semicolon + 1;
      continue;
    }
    const numeric = entity.match(/^#(x[0-9a-fA-F]+|[0-9]+)$/);
    if (!numeric) throw new Error("unsupported_cwmp_xml_entity");
    const codePoint = numeric[1][0].toLowerCase() === "x"
      ? Number.parseInt(numeric[1].slice(1), 16)
      : Number.parseInt(numeric[1], 10);
    if (!Number.isSafeInteger(codePoint) || !isValidXmlCharacter(codePoint)) throw new Error("invalid_cwmp_xml_character");
    offset = semicolon + 1;
  }
}
function stripAndValidateXmlComments(xml) {
  let result = "";
  let offset = 0;
  while (offset < xml.length) {
    const commentStart = xml.indexOf("<!--", offset);
    const cdataStart = xml.indexOf("<![CDATA[", offset);
    const starts = [commentStart, cdataStart].filter((index) => index !== -1);
    if (starts.length === 0) {
      result += xml.slice(offset);
      break;
    }
    const start = Math.min(...starts);
    result += xml.slice(offset, start);
    const previousOpen = xml.lastIndexOf("<", start - 1);
    const previousClose = xml.lastIndexOf(">", start - 1);
    if (previousOpen > previousClose) throw new Error("invalid_cwmp_xml_structure");
    if (start === commentStart) {
      const end = xml.indexOf("-->", start + 4);
      if (end === -1) throw new Error("invalid_cwmp_xml_structure");
      const comment = xml.slice(start + 4, end);
      if (comment.includes("--") || comment.endsWith("-")) throw new Error("invalid_cwmp_xml_structure");
      for (const character of comment) {
        if (!isValidXmlCharacter(character.codePointAt(0))) throw new Error("invalid_cwmp_xml_character");
      }
      offset = end + 3;
      continue;
    }
    const end = xml.indexOf("]]>", start + 9);
    if (end === -1) throw new Error("invalid_cwmp_xml_structure");
    const cdata = xml.slice(start + 9, end);
    for (const character of cdata) {
      if (!isValidXmlCharacter(character.codePointAt(0))) throw new Error("invalid_cwmp_xml_character");
    }
    // Convert CDATA content to ordinary escaped character data before structural parsing.
    result += cdata.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    offset = end + 3;
  }
  return result;
}
function isValidXmlQualifiedName(name) {
  return typeof name === "string" &&
    /^[A-Za-z_][A-Za-z0-9_.-]*(?::[A-Za-z_][A-Za-z0-9_.-]*)?$/.test(name);
}

const MAX_CWMP_XML_DEPTH = 64;
const MAX_CWMP_XML_ELEMENTS = 4096;

function validateXmlStructure(xml) {
  const processingInstruction = xml.match(/<\?/g) || [];
  if (processingInstruction.length > 0) {
    const declaration = xml.match(/^<\?xml[ \t\r\n]+version=(["'])1\.0\1(?:[ \t\r\n]+encoding=(["'])[Uu][Tt][Ff]-8\2)?(?:[ \t\r\n]+standalone=(["'])(?:yes|no)\3)?[ \t\r\n]*\?>/);
    if (!declaration || xml.indexOf("<?", declaration[0].length) !== -1) {
      throw new Error("invalid_cwmp_xml_structure");
    }
  }
  const tokens = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/?[A-Za-z_][A-Za-z0-9_.:-]*(?:[ \t\r\n]+(?:"[^"]*"|'[^']*'|[^<>])*)?[ \t\r\n]*\/?>(?:)|[^<]+|</g;
  const stack = [];
  let rootName = "";
  let elementCount = 0;
  let offset = 0;
  for (const match of xml.matchAll(tokens)) {
    if (match.index !== offset) throw new Error("invalid_cwmp_xml_structure");
    const token = match[0];
    offset += token.length;
    if (token.startsWith("<!--") || token.startsWith("<?")) continue;
    if (!token.startsWith("<")) {
      validateXmlReferences(token, true);
      if (stack.length === 0 && /[^ \t\r\n]/.test(token)) throw new Error("invalid_cwmp_xml_structure");
      continue;
    }
    if (token === "<") throw new Error("invalid_cwmp_xml_structure");
    const closing = /^<\//.test(token);
    const selfClosing = /\/>$/.test(token);
    const name = token.match(/^<\/?([A-Za-z_][A-Za-z0-9_.:-]*)/)?.[1];
    if (!name || !isValidXmlQualifiedName(name)) throw new Error("invalid_cwmp_xml_structure");
    if (closing) {
      if (selfClosing || stack.pop()?.name !== name) throw new Error("invalid_cwmp_xml_structure");
      continue;
    }
    elementCount += 1;
    if (elementCount > MAX_CWMP_XML_ELEMENTS || stack.length >= MAX_CWMP_XML_DEPTH) {
      throw new Error("invalid_cwmp_xml_structure");
    }
    if (stack.length === 0) {
      if (rootName) throw new Error("invalid_cwmp_xml_structure");
      rootName = name;
    }
    const namespaces = new Map(stack.length ? stack[stack.length - 1].namespaces : []);
    namespaces.set("xml", "http://www.w3.org/XML/1998/namespace");
    const attributeText = token.slice(name.length + 1).replace(/[ \t\r\n]*\/?>$/, "");
    const attributes = [];
    const attributeNames = new Set();
    let attributeOffset = 0;
    const attributePattern = /[ \t\r\n]+([A-Za-z_][A-Za-z0-9_.:-]*)[ \t\r\n]*=[ \t\r\n]*("[^"]*"|'[^']*')/y;
    while (attributeOffset < attributeText.length) {
      attributePattern.lastIndex = attributeOffset;
      const attribute = attributePattern.exec(attributeText);
      if (!attribute || !isValidXmlQualifiedName(attribute[1])) throw new Error("invalid_cwmp_xml_structure");
      if (attribute[2].slice(1, -1).includes("<")) throw new Error("invalid_cwmp_xml_structure");
      validateXmlReferences(attribute[2].slice(1, -1));
      if (attributeNames.has(attribute[1])) throw new Error("invalid_cwmp_xml_structure");
      attributeNames.add(attribute[1]);
      attributes.push({ name: attribute[1], value: attribute[2].slice(1, -1) });
      attributeOffset = attributePattern.lastIndex;
    }
    for (const attribute of attributes) {
      if (attribute.name === "xmlns") {
        const namespaceValue = decodeXmlAttributeValue(attribute.value);
        if (namespaceValue === "http://www.w3.org/XML/1998/namespace" ||
          namespaceValue === "http://www.w3.org/2000/xmlns/") throw new Error("invalid_cwmp_xml_structure");
        namespaces.set("", namespaceValue);
      } else if (attribute.name.startsWith("xmlns:")) {
        const prefix = attribute.name.slice(6);
        const namespaceValue = decodeXmlAttributeValue(attribute.value);
        if (!prefix || prefix === "xmlns" ||
          (prefix.toLowerCase().startsWith("xml") && prefix !== "xml") ||
          (prefix === "xml" && namespaceValue !== "http://www.w3.org/XML/1998/namespace") ||
          (prefix !== "xml" && namespaceValue === "http://www.w3.org/XML/1998/namespace") ||
          namespaceValue === "http://www.w3.org/2000/xmlns/" ||
          namespaceValue === "") throw new Error("invalid_cwmp_xml_structure");
        namespaces.set(prefix, namespaceValue);
      }
    }
    const elementPrefix = name.includes(":") ? name.slice(0, name.indexOf(":")) : "";
    if (elementPrefix && !namespaces.has(elementPrefix)) throw new Error("invalid_cwmp_xml_structure");
    const expandedAttributes = new Set();
    for (const attribute of attributes) {
      if (attribute.name === "xmlns" || attribute.name.startsWith("xmlns:")) continue;
      const separator = attribute.name.indexOf(":");
      const prefix = separator < 0 ? "" : attribute.name.slice(0, separator);
      if (prefix && !namespaces.has(prefix)) throw new Error("invalid_cwmp_xml_structure");
      const namespace = prefix ? namespaces.get(prefix) : "";
      const localName = separator < 0 ? attribute.name : attribute.name.slice(separator + 1);
      const expandedName = namespace + "\u0000" + localName;
      if (expandedAttributes.has(expandedName)) throw new Error("invalid_cwmp_xml_structure");
      expandedAttributes.add(expandedName);
    }
    if (!selfClosing) stack.push({ name, namespaces });
  }
  if (offset !== xml.length || stack.length !== 0 || !rootName) throw new Error("invalid_cwmp_xml_structure");
  return rootName;
}
function elementNamespaceUris(xml, localName) {
  const tokens = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/?[A-Za-z_][A-Za-z0-9_.:-]*(?:\s+(?:"[^"]*"|'[^']*'|[^<>])*)?\s*\/?>(?:)|[^<]+|</g;
  const stack = [];
  const matches = [];
  for (const match of xml.matchAll(tokens)) {
    const token = match[0];
    if (!token.startsWith("<") || token.startsWith("<!--") || token.startsWith("<?")) continue;
    if (token.startsWith("</")) { stack.pop(); continue; }
    const name = token.match(/^<([A-Za-z_][A-Za-z0-9_.:-]*)/)?.[1];
    if (!name) continue;
    const namespaces = new Map(stack.length ? stack[stack.length - 1].namespaces : []);
    const attributes = token.slice(name.length + 1).replace(/\s*\/?>(?:)$/, "");
    for (const attribute of attributes.matchAll(/([A-Za-z_][A-Za-z0-9_.:-]*)\s*=\s*(["'])(.*?)\2/g)) {
      if (attribute[1] === "xmlns") namespaces.set("", decodeXmlAttributeValue(attribute[3]));
      else if (attribute[1].startsWith("xmlns:")) namespaces.set(attribute[1].slice(6), decodeXmlAttributeValue(attribute[3]));
    }
    const parts = name.split(":");
    if ((parts.at(-1) || "") === localName) matches.push(namespaces.get(parts.length > 1 ? parts[0] : "") || "");
    if (!/\/>$/.test(token)) stack.push({ name, namespaces });
  }
  return matches;
}

function directChildQNameNamespace(xml, parentPath, childLocalName, qname) {
  const prefix = qname.includes(":") ? qname.slice(0, qname.indexOf(":")) : "";
  const tokens = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/?[A-Za-z_][A-Za-z0-9_.:-]*(?:\s+(?:"[^"]*"|'[^']*'|[^<>])*)?\s*\/?>|[^<]+|</g;
  const stack = [];
  for (const match of xml.matchAll(tokens)) {
    const token = match[0];
    if (!token.startsWith("<") || token.startsWith("<!--") || token.startsWith("<?")) continue;
    if (token.startsWith("</")) { stack.pop(); continue; }
    const name = token.match(/^<([A-Za-z_][A-Za-z0-9_.:-]*)/)?.[1];
    if (!name) continue;
    const namespaces = new Map(stack.length ? stack[stack.length - 1].namespaces : []);
    const attributes = token.slice(name.length + 1).replace(/\s*\/>$/, "");
    for (const attribute of attributes.matchAll(/([A-Za-z_][A-Za-z0-9_.:-]*)\s*=\s*(["'])(.*?)\2/g)) {
      if (attribute[1] === "xmlns") namespaces.set("", decodeXmlAttributeValue(attribute[3]));
      else if (attribute[1].startsWith("xmlns:")) namespaces.set(attribute[1].slice(6), decodeXmlAttributeValue(attribute[3]));
    }
    const ancestors = stack.map((item) => item.name.split(":").at(-1));
    const expected = parentPath;
    const parentMatches = ancestors.length === expected.length &&
      expected.every((part, index) => ancestors[ancestors.length - expected.length + index] === part);
    if (parentMatches && name.split(":").at(-1) === childLocalName) {
      if (prefix && !namespaces.has(prefix)) return null;
      return namespaces.get(prefix) || "";
    }
    if (!/\/>$/.test(token)) stack.push({ name, namespaces });
  }
  return null;
}
function directChildNamespaceUris(xml, parentPath, childLocalName) {
  const tokens = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/?[A-Za-z_][A-Za-z0-9_.:-]*(?:\s+(?:"[^"]*"|'[^']*'|[^<>])*)?\s*\/?>(?:)|[^<]+|</g;
  const stack = [];
  const matches = [];
  for (const match of xml.matchAll(tokens)) {
    const token = match[0];
    if (!token.startsWith("<") || token.startsWith("<!--") || token.startsWith("<?")) continue;
    if (token.startsWith("</")) { stack.pop(); continue; }
    const name = token.match(/^<([A-Za-z_][A-Za-z0-9_.:-]*)/)?.[1];
    if (!name) continue;
    const namespaces = new Map(stack.length ? stack[stack.length - 1].namespaces : []);
    const attributes = token.slice(name.length + 1).replace(/\s*\/?>(?:)$/, "");
    for (const attribute of attributes.matchAll(/([A-Za-z_][A-Za-z0-9_.:-]*)\s*=\s*(["'])(.*?)\2/g)) {
      if (attribute[1] === "xmlns") namespaces.set("", decodeXmlAttributeValue(attribute[3]));
      else if (attribute[1].startsWith("xmlns:")) namespaces.set(attribute[1].slice(6), decodeXmlAttributeValue(attribute[3]));
    }
    const ancestorNames = stack.map((item) => item.name.split(":").at(-1));
    const expectedPath = parentPath;
    const pathMatches = ancestorNames.length === expectedPath.length &&
      expectedPath.every((part, index) => ancestorNames[ancestorNames.length - expectedPath.length + index] === part);
    const parts = name.split(":");
    if (pathMatches && (parts.at(-1) || "") === childLocalName) {
      matches.push(namespaces.get(parts.length > 1 ? parts[0] : "") || "");
    }
    if (!/\/>$/.test(token)) stack.push({ name, namespaces });
  }
  return matches;
}
const SOAP_ENVELOPE_NAMESPACE = "http://schemas.xmlsoap.org/soap/envelope/";
const CWMP_NAMESPACE_PATTERN = /^urn:dslforum-org:cwmp-1-[0-3]$/;
function hasValidSoapEnvelopeChildOrder(children) {
  const names = children.map((child) => xmlLocalName(child.name));
  const bodyIndex = names.indexOf("Body");
  const headerIndices = names.flatMap((name, index) => name === "Header" ? [index] : []);
  return bodyIndex !== -1 && names.filter((name) => name === "Body").length === 1 &&
    names.every((name) => name === "Header" || name === "Body") &&
    headerIndices.length <= 1 && (!headerIndices.length || headerIndices[0] < bodyIndex);
}

export function parseCwmpInform(xml) {
  if (typeof xml !== "string" || xml.length > 65536) throw new Error("cwmp_body_too_large");
  const safeXml = stripAndValidateXmlComments(xml);
  if (/<!/i.test(safeXml)) throw new Error("unsupported_cwmp_xml_declaration");
  const rootName = validateXmlStructure(safeXml);
  if (!/^(?:[A-Za-z0-9_.-]+:)?Envelope$/.test(rootName)) throw new Error("invalid_cwmp_envelope");
  const envelopeNamespaces = elementNamespaceUris(safeXml, "Envelope");
  if (envelopeNamespaces.length !== 1 || envelopeNamespaces[0] !== SOAP_ENVELOPE_NAMESPACE) throw new Error("invalid_cwmp_envelope");
  const envelopeRoots = readDirectXmlChildren(safeXml).filter((child) => xmlLocalName(child.name) === "Envelope");
  if (envelopeRoots.length !== 1) throw new Error("invalid_cwmp_envelope");
  const envelopeChildren = readDirectXmlChildren(envelopeRoots[0].content);
  if (!hasValidSoapEnvelopeChildOrder(envelopeChildren)) throw new Error("invalid_cwmp_envelope");
  const bodies = envelopeChildren.filter((child) => xmlLocalName(child.name) === "Body");
  const bodyNamespaces = elementNamespaceUris(safeXml, "Body");
  if (bodies.length !== 1 || bodyNamespaces.length !== 1 || bodyNamespaces[0] !== SOAP_ENVELOPE_NAMESPACE) throw new Error("invalid_cwmp_envelope");
  const bodyChildren = readDirectXmlChildren(bodies[0].content);
  const informOperations = bodyChildren.filter((child) => xmlLocalName(child.name) === "Inform");
  if (informOperations.length === 0) return null;
  const informNamespaces = directChildNamespaceUris(safeXml, ["Envelope", "Body"], "Inform");
  if (informOperations.length !== 1 || informNamespaces.length !== 1) throw new Error("invalid_cwmp_inform_operation");
  if (!CWMP_NAMESPACE_PATTERN.test(informNamespaces[0])) throw new Error("namespace_invalid");
  const headerIdNamespaces = directChildNamespaceUris(safeXml, ["Envelope", "Header"], "ID");
  if (headerIdNamespaces.length !== 1 || headerIdNamespaces[0] !== informNamespaces[0]) {
    throw new Error("cwmp_header_id_or_namespace_invalid");
  }
  const informXml = informOperations[0].content;
  const directDeviceIds = readDirectXmlChildren(informXml)
    .filter((child) => xmlLocalName(child.name) === "DeviceId");
  const deviceIdTags = [...informXml.matchAll(/<(?:[A-Za-z0-9_.-]+:)?DeviceId(?:\s+(?:"[^"]*"|'[^']*'|[^>])*)?(?:\/?>)/g)];
  const deviceIds = [...informXml.matchAll(/<((?:[A-Za-z0-9_.-]+:)?DeviceId)(?:\s+(?:"[^"]*"|'[^']*'|[^>])*)?>([\s\S]*?)<\/\1\s*>/g)];
  const deviceIdNamespaces = elementNamespaceUris(informXml, "DeviceId");
  if (directDeviceIds.length !== 1 || deviceIdTags.length !== 1 ||
    deviceIds.length !== 1 || deviceIdNamespaces.length !== 1) {
    throw new Error("cwmp_device_identity_missing");
  }
  const deviceId = deviceIds[0];
  const deviceIdNamespace = deviceIdNamespaces[0];
  const identity = {
    manufacturer: readUniqueIdentityElement(deviceId[0], "Manufacturer", deviceIdNamespace),
    oui: readUniqueIdentityElement(deviceId[0], "OUI", deviceIdNamespace),
    productClass: readUniqueIdentityElement(deviceId[0], "ProductClass", deviceIdNamespace),
    serialNumber: readUniqueIdentityElement(deviceId[0], "SerialNumber", deviceIdNamespace),
    cwmpId: (() => {
      try { return readCwmpHeaderId(safeXml); }
      catch { throw new Error("cwmp_header_id_or_namespace_invalid"); }
    })(),
    cwmpNamespace: informNamespaces[0]
  };
  if (!identity.cwmpId || identity.cwmpId.length > 128 || !/^urn:dslforum-org:cwmp-1-[0-3]$/.test(identity.cwmpNamespace)) throw new Error("cwmp_header_id_or_namespace_invalid");
  if (!identity.manufacturer || !identity.productClass || !identity.serialNumber || identity.manufacturer.length > 120 || identity.oui.length > 32 || identity.productClass.length > 120 || identity.serialNumber.length > 160) throw new Error("cwmp_device_identity_invalid");
  return identity;
}
function normalizeIdentity(value) { return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]/g, ""); }
export function matchesCwmpIdentity(expected, actual) {
  const eManufacturer = normalizeIdentity(expected?.manufacturer);
  const aManufacturer = normalizeIdentity(actual?.manufacturer);
  const manufacturerMatches = eManufacturer && (eManufacturer === aManufacturer || (eManufacturer.length >= 5 && aManufacturer.startsWith(eManufacturer)) || (aManufacturer.length >= 5 && eManufacturer.startsWith(aManufacturer)));
  const productMatches = normalizeIdentity(expected?.productClass) === normalizeIdentity(actual?.productClass);
  const expectedSerial = normalizeIdentity(expected?.serialNumber);
  return Boolean(manufacturerMatches && productMatches && (!expectedSerial || expectedSerial === normalizeIdentity(actual?.serialNumber)));
}

const CWMP_READONLY_PARAMETERS = Object.freeze({
  "Device.DeviceInfo.Manufacturer": "manufacturer",
  "Device.DeviceInfo.ModelName": "model",
  "Device.DeviceInfo.HardwareVersion": "hardwareVersion",
  "Device.DeviceInfo.SoftwareVersion": "softwareVersion",
  "Device.DeviceInfo.UpTime": "uptime",
  "InternetGatewayDevice.DeviceInfo.Manufacturer": "manufacturer",
  "InternetGatewayDevice.DeviceInfo.ModelName": "model",
  "InternetGatewayDevice.DeviceInfo.HardwareVersion": "hardwareVersion",
  "InternetGatewayDevice.DeviceInfo.SoftwareVersion": "softwareVersion",
  "InternetGatewayDevice.DeviceInfo.UpTime": "uptime"
});
function readDirectXmlChildren(xml) {
  const tokens = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/?[A-Za-z_][A-Za-z0-9_.:-]*(?:\s+(?:"[^"]*"|'[^']*'|[^<>])*)?\s*\/?>(?:)|[^<]+|</g;
  const stack = [];
  const children = [];
  for (const match of xml.matchAll(tokens)) {
    const token = match[0];
    if (!token.startsWith("<") || token.startsWith("<!--") || token.startsWith("<?")) continue;
    if (token.startsWith("</")) {
      const opened = stack.pop();
      if (opened && stack.length === 0) {
        children.push({
          name: opened.name,
          content: xml.slice(opened.contentStart, match.index)
        });
      }
      continue;
    }
    const name = token.match(/^<([A-Za-z_][A-Za-z0-9_.:-]*)/)?.[1];
    if (!name) continue;
    if (/\/>$/.test(token)) {
      if (stack.length === 0) children.push({ name, content: "" });
    } else {
      stack.push({ name, contentStart: match.index + token.length });
    }
  }
  return children;
}
function xmlLocalName(qualifiedName) {
  return qualifiedName.split(":").at(-1);
}

export function parseCwmpParameterValuesResponse(xml, mode = "device_info") {
  if (mode !== "device_info" && mode !== "hosts" && mode !== "hosts_count" && mode !== "traffic" && mode !== "wifi") throw new Error("invalid_cwmp_parameter_mode");
  if (typeof xml !== "string" || xml.length > 65536) throw new Error("cwmp_body_too_large");
  const safeXml = stripAndValidateXmlComments(xml);
  if (/<!/i.test(safeXml)) throw new Error("unsupported_cwmp_xml_declaration");
  let rootName;
  try { rootName = validateXmlStructure(safeXml); } catch (error) {
    if (error?.message === "unsupported_cwmp_xml_entity" || error?.message === "invalid_cwmp_xml_entity" || error?.message === "invalid_cwmp_xml_character") throw error;
    throw new Error("invalid_cwmp_parameter_values_response");
  }
  if (!/^(?:[A-Za-z0-9_.-]+:)?Envelope$/.test(rootName)) throw new Error("invalid_cwmp_parameter_values_response");
  const envelopeNamespaces = elementNamespaceUris(safeXml, "Envelope");
  if (envelopeNamespaces.length !== 1 || envelopeNamespaces[0] !== SOAP_ENVELOPE_NAMESPACE) throw new Error("invalid_cwmp_parameter_values_response");
  const envelopeRoots = readDirectXmlChildren(safeXml).filter((child) => xmlLocalName(child.name) === "Envelope");
  if (envelopeRoots.length !== 1) throw new Error("invalid_cwmp_parameter_values_response");
  const envelopeChildren = readDirectXmlChildren(envelopeRoots[0].content);
  if (!hasValidSoapEnvelopeChildOrder(envelopeChildren)) throw new Error("invalid_cwmp_parameter_values_response");
  const headers = envelopeChildren.filter((child) => xmlLocalName(child.name) === "Header");
  const headerNamespaces = directChildNamespaceUris(safeXml, ["Envelope"], "Header");
  if (headers.length > 1 || (headers.length === 1 && (headerNamespaces.length !== 1 || headerNamespaces[0] !== SOAP_ENVELOPE_NAMESPACE))) {
    throw new Error("invalid_cwmp_parameter_values_response");
  }
  const bodies = envelopeChildren.filter((child) => xmlLocalName(child.name) === "Body");
  const bodyNamespaces = elementNamespaceUris(safeXml, "Body");
  if (bodies.length !== 1 || bodyNamespaces.length !== 1 || bodyNamespaces[0] !== SOAP_ENVELOPE_NAMESPACE) throw new Error("invalid_cwmp_parameter_values_response");
  const bodyChildren = readDirectXmlChildren(bodies[0].content);
  const responseOperations = bodyChildren.filter((child) => xmlLocalName(child.name) === "GetParameterValuesResponse");
  const responseNamespaces = elementNamespaceUris(safeXml, "GetParameterValuesResponse");
  const unexpectedBodyChildren = bodyChildren.filter((child) => {
    const localName = xmlLocalName(child.name);
    return localName !== "GetParameterValuesResponse" && localName !== "ParameterValueStruct";
  });
  if (responseOperations.length !== 1 || responseNamespaces.length !== 1 || unexpectedBodyChildren.length > 0) throw new Error("invalid_cwmp_parameter_values_response");
  if (!CWMP_NAMESPACE_PATTERN.test(responseNamespaces[0])) throw new Error("namespace_invalid");
  const responseChildren = readDirectXmlChildren(responseOperations[0].content);
  const parameterLists = responseChildren.filter((child) => xmlLocalName(child.name) === "ParameterList");
  const parameterListNamespaces = directChildNamespaceUris(safeXml, ["Envelope", "Body", "GetParameterValuesResponse"], "ParameterList");
  if (parameterLists.length > 1 ||
    parameterListNamespaces.some((namespace) => namespace !== "" && namespace !== responseNamespaces[0])) {
    throw new Error("invalid_cwmp_parameter_values_response");
  }
  if (parameterLists.length === 0) return {};
  const parameterListChildren = readDirectXmlChildren(parameterLists[0].content);
  const structs = parameterListChildren
    .filter((child) => xmlLocalName(child.name) === "ParameterValueStruct");
  const structNamespaces = directChildNamespaceUris(safeXml, ["Envelope", "Body", "GetParameterValuesResponse", "ParameterList"], "ParameterValueStruct");
  if (structNamespaces.some((namespace) => namespace !== "" && namespace !== responseNamespaces[0])) {
    throw new Error("invalid_cwmp_parameter_values_response");
  }
  if (structs.length > (mode === "hosts" ? 400 : 100)) throw new Error("cwmp_parameter_count_exceeded");
  const values = {};
  for (const struct of structs) {
    const fields = readDirectXmlChildren(struct.content);
    const names = fields.filter((child) => xmlLocalName(child.name) === "Name");
    const fieldValues = fields.filter((child) => xmlLocalName(child.name) === "Value");
    if (names.length > 1) {
      const decodedNames = names.map((child) => decodeXmlText(child.content));
      const recognizedNames = decodedNames.filter((name) => mode === "traffic" ? isAllowedTr181TrafficParameter(name) : mode === "wifi" ? (isAllowedTr181WifiParameter(name) || isAllowedTr098WifiParameter(name)) : mode === "hosts" || mode === "hosts_count" ? (mode === "hosts_count" ? name === "Device.Hosts.HostNumberOfEntries" || /^InternetGatewayDevice\.LANDevice\.[1-4]\.Hosts\.HostNumberOfEntries$/.test(name) : isAllowedTr181HostParameter(name)) : Object.hasOwn(CWMP_READONLY_PARAMETERS, name));
      if (recognizedNames.some((name, index) => recognizedNames.indexOf(name) !== index)) {
        throw new Error("invalid_cwmp_parameter_values_response");
      }
      continue;
    }
    if (fieldValues.length > 1) throw new Error("invalid_cwmp_parameter_values_response");
    if (names.length !== 1 || fieldValues.length !== 1) continue;
    if (fields.length !== 2) throw new Error("invalid_cwmp_parameter_values_response");
    const name = decodeXmlText(names[0].content);
    const field = mode === "traffic" ? (isAllowedTr181TrafficParameter(name) ? name : "") : mode === "wifi" ? ((isAllowedTr181WifiParameter(name) || isAllowedTr098WifiParameter(name)) ? name : "") : mode === "hosts" || mode === "hosts_count" ? ((mode === "hosts_count" ? name === "Device.Hosts.HostNumberOfEntries" || /^InternetGatewayDevice\.LANDevice\.[1-4]\.Hosts\.HostNumberOfEntries$/.test(name) : isAllowedTr181HostParameter(name)) ? name : "") : CWMP_READONLY_PARAMETERS[name];
    if (!field) continue;
    const value = decodeXmlText(fieldValues[0].content);
    if (Object.hasOwn(values, field)) throw new Error("duplicate_cwmp_parameter_value");
    if (value.length > 512) continue;
    if (field === "uptime" && /^\d{1,12}$/.test(value) === false) continue;
    values[field] = value;
  }
  const nameNamespaces = directChildNamespaceUris(safeXml, ["Envelope", "Body", "GetParameterValuesResponse", "ParameterList", "ParameterValueStruct"], "Name");
  const valueNamespaces = directChildNamespaceUris(safeXml, ["Envelope", "Body", "GetParameterValuesResponse", "ParameterList", "ParameterValueStruct"], "Value");
  if (nameNamespaces.some((namespace) => namespace !== "" && namespace !== responseNamespaces[0]) ||
    valueNamespaces.some((namespace) => namespace !== "" && namespace !== responseNamespaces[0])) {
    throw new Error("invalid_cwmp_parameter_values_response");
  }
  return values;
}


export function parseCwmpFaultResponse(xml) {
  if (typeof xml !== "string" || xml.length > 65536) throw new Error("cwmp_body_too_large");
  let safeXml;
  try { safeXml = stripAndValidateXmlComments(xml); } catch { throw new Error("invalid_cwmp_fault_response"); }
  if (/<!/i.test(safeXml)) throw new Error("unsupported_cwmp_xml_declaration");
  let rootName;
  try { rootName = validateXmlStructure(safeXml); } catch { throw new Error("invalid_cwmp_fault_response"); }
  if (!/^(?:[A-Za-z0-9_.-]+:)?Envelope$/.test(rootName)) throw new Error("invalid_cwmp_fault_response");
  const envelopeNamespaces = elementNamespaceUris(safeXml, "Envelope");
  if (envelopeNamespaces.length !== 1 || envelopeNamespaces[0] !== SOAP_ENVELOPE_NAMESPACE) throw new Error("invalid_cwmp_fault_response");
  const envelopeRoots = readDirectXmlChildren(safeXml).filter((child) => xmlLocalName(child.name) === "Envelope");
  if (envelopeRoots.length !== 1) throw new Error("invalid_cwmp_fault_response");
  const envelopeChildren = readDirectXmlChildren(envelopeRoots[0].content);
  if (!hasValidSoapEnvelopeChildOrder(envelopeChildren)) throw new Error("invalid_cwmp_fault_response");
  const headers = envelopeChildren.filter((child) => xmlLocalName(child.name) === "Header");
  const headerNamespaces = directChildNamespaceUris(safeXml, ["Envelope"], "Header");
  if (headers.length > 1 || (headers.length === 1 &&
      (headerNamespaces.length !== 1 || headerNamespaces[0] !== SOAP_ENVELOPE_NAMESPACE))) {
    throw new Error("invalid_cwmp_fault_response");
  }
  const bodies = envelopeChildren.filter((child) => xmlLocalName(child.name) === "Body");
  const bodyNamespaces = elementNamespaceUris(safeXml, "Body");
  if (bodies.length !== 1 || bodyNamespaces.length !== 1 || bodyNamespaces[0] !== SOAP_ENVELOPE_NAMESPACE) throw new Error("invalid_cwmp_fault_response");
  const bodyChildren = readDirectXmlChildren(bodies[0].content);
  const faults = bodyChildren.filter((child) => xmlLocalName(child.name) === "Fault");
  const faultNamespaces = elementNamespaceUris(safeXml, "Fault");
  const soapFaultNamespaces = faultNamespaces.filter((namespace) => namespace === SOAP_ENVELOPE_NAMESPACE);
  const directFaultNamespaces = directChildNamespaceUris(safeXml, ["Envelope", "Body"], "Fault");
  if (bodyChildren.length !== 1 || faults.length !== 1 || soapFaultNamespaces.length !== 1 || directFaultNamespaces.length !== 1 || directFaultNamespaces[0] !== SOAP_ENVELOPE_NAMESPACE) throw new Error("invalid_cwmp_fault_response");
  const faultFields = readDirectXmlChildren(faults[0].content);
  const fieldNames = faultFields.map((child) => xmlLocalName(child.name));
  const faultCodeFields = faultFields.filter((child) => child.name === "faultcode");
  const faultStringFields = faultFields.filter((child) => child.name === "faultstring");
  const faultActorFields = faultFields.filter((child) => child.name === "faultactor");
  const detailFields = faultFields.filter((child) => child.name === "detail");
  const allowedOrder = ["faultcode", "faultstring", "faultactor", "detail"];
  const orderIndexes = fieldNames.map((name) => allowedOrder.indexOf(name));
  let faultCode = "";
  let faultString = "";
  let faultActor = "";
  try {
    faultCode = faultCodeFields.length === 1 ? decodeXmlText(faultCodeFields[0].content) : "";
    faultString = faultStringFields.length === 1 ? decodeXmlText(faultStringFields[0].content) : "";
    faultActor = faultActorFields.length === 1 ? decodeXmlText(faultActorFields[0].content) : "";
  } catch {
    throw new Error("invalid_cwmp_fault_response");
  }
  if (faultCodeFields.length !== 1 || faultStringFields.length !== 1 ||
      faultActorFields.length > 1 || detailFields.length > 1 ||
      fieldNames.some((name) => !allowedOrder.includes(name)) ||
      orderIndexes.some((value, index) => value < 0 || (index > 0 && value <= orderIndexes[index - 1])) ||
      !/^(?:[A-Za-z_][A-Za-z0-9_.-]*:)?[A-Za-z_][A-Za-z0-9_.-]*$/.test(faultCode) ||
      !faultString || faultActorFields.length === 1 && !faultActor) {
    throw new Error("invalid_cwmp_fault_response");
  }
  if (directChildQNameNamespace(safeXml, ["Envelope", "Body", "Fault"], "faultcode", faultCode) !== SOAP_ENVELOPE_NAMESPACE) {
    throw new Error("invalid_cwmp_fault_response");
  }
  const fieldNamespaces = ["faultcode", "faultstring", "faultactor", "detail"]
    .flatMap((name) => directChildNamespaceUris(safeXml, ["Envelope", "Body", "Fault"], name));
  if (fieldNamespaces.some((namespace) => namespace !== "")) throw new Error("invalid_cwmp_fault_response");
  return true;
}


function isAllowedTr181HostParameter(name) {
  if (name === "Device.Hosts.HostNumberOfEntries" ||
      /^InternetGatewayDevice\.LANDevice\.[1-4]\.Hosts\.HostNumberOfEntries$/.test(name)) return true;
  const match = typeof name === "string" && name.match(/^(?:Device\.Hosts\.Host\.|InternetGatewayDevice\.LANDevice\.[1-4]\.Hosts\.Host\.)(\d+)\.(HostName|IPAddress|MACAddress|Active|InterfaceType)$/);
  return Boolean(match && Number(match[1]) >= 1 && Number(match[1]) <= 64);
}
function isAllowedTr181TrafficParameter(name) {
  if (name === "Device.Ethernet.InterfaceNumberOfEntries") return true;
  const match = typeof name === "string" && name.match(/^Device\.Ethernet\.Interface\.(\d+)\.(Name|Status|Stats\.(BytesSent|BytesReceived|PacketsSent|PacketsReceived))$/);
  return Boolean(match && Number(match[1]) >= 1 && Number(match[1]) <= 16);
}
function isAllowedTr181WifiParameter(name) {
  if (name === "Device.WiFi.RadioNumberOfEntries" ||
      name === "Device.WiFi.SSIDNumberOfEntries" ||
      name === "Device.WiFi.AccessPointNumberOfEntries") return true;
  const match = typeof name === "string" && name.match(/^Device\.WiFi\.(Radio\.(\d+)\.(Enable|Status|Channel|OperatingFrequencyBand)|SSID\.(\d+)\.(Enable|Status)|AccessPoint\.(\d+)\.(Enable|Status))$/);
  if (!match) return false;
  const index = Number(match[2] || match[4] || match[6]);
  const maximum = match[2] ? 8 : 32;
  return Number.isInteger(index) && index >= 1 && index <= maximum;
}
function isAllowedTr098WifiParameter(name) {
  if (name === "InternetGatewayDevice.LANDevice.1.WLANConfigurationNumberOfEntries") return true;
  const match = typeof name === "string" && name.match(/^InternetGatewayDevice\.LANDevice\.1\.WLANConfiguration\.(\d+)\.(Enable|Status|Channel)$/);
  return Boolean(match && Number(match[1]) >= 1 && Number(match[1]) <= 32);
}

export function buildGetParameterValuesRequest(cwmpId, cwmpNamespace, profile = "igd", requestType = "device_info", hostCount = 64, hostInterfaceIndex = 1, wifiMetadataPaths = []) {
 if(typeof cwmpId!=="string"||!/^[A-Za-z0-9_-]{8,128}$/.test(cwmpId)||!/^urn:dslforum-org:cwmp-1-[0-3]$/.test(cwmpNamespace)||!["igd","device2"].includes(profile)||!["device_info","hosts_count","hosts","traffic","wifi","wifi_metadata"].includes(requestType))throw new Error("invalid_cwmp_request_header");

 let paths;
 if(requestType==="device_info"){
  const root=profile==="device2"?"Device":"InternetGatewayDevice";
  paths=["Manufacturer","ModelName","HardwareVersion","SoftwareVersion","UpTime"].map(name=>root+".DeviceInfo."+name);
 }else if(requestType==="hosts_count"){
  paths=profile==="igd"?Array.from({length:4},(_,index)=>"InternetGatewayDevice.LANDevice."+(index+1)+".Hosts.HostNumberOfEntries"):["Device.Hosts.HostNumberOfEntries"];
 }else if(requestType==="wifi"){
  if(profile==="device2")paths=["Device.WiFi.RadioNumberOfEntries","Device.WiFi.SSIDNumberOfEntries","Device.WiFi.AccessPointNumberOfEntries"];
  else if(profile==="igd")paths=["InternetGatewayDevice.LANDevice.1.WLANConfigurationNumberOfEntries"];
  else throw new Error("invalid_cwmp_request_header");
 }else if(requestType==="wifi_metadata"){
  if(!Array.isArray(wifiMetadataPaths)||wifiMetadataPaths.length<1||wifiMetadataPaths.length>160)throw new Error("invalid_cwmp_request_header");
  const allowed=profile==="device2"?isAllowedTr181WifiParameter:isAllowedTr098WifiParameter;
  paths=[...new Set(wifiMetadataPaths)];
  if(paths.length!==wifiMetadataPaths.length||paths.some(path=>!allowed(path)||/NumberOfEntries$/.test(path)))throw new Error("invalid_cwmp_request_header");
 }else if(requestType==="traffic"){
  if(profile!=="device2"||!Number.isInteger(hostCount)||hostCount<0||hostCount>16)throw new Error("invalid_cwmp_request_header");
  paths=["Device.Ethernet.InterfaceNumberOfEntries"];
  for(let index=1;index<=hostCount;index++){
   const root="Device.Ethernet.Interface."+index;
   paths.push(root+".Name",root+".Status",root+".Stats.BytesSent",root+".Stats.BytesReceived",root+".Stats.PacketsSent",root+".Stats.PacketsReceived");
  }
 }else{
  if(!Number.isInteger(hostCount)||hostCount<1||hostCount>64||!Number.isInteger(hostInterfaceIndex)||hostInterfaceIndex<1||hostInterfaceIndex>4)throw new Error("invalid_cwmp_request_header");
  const root=profile==="igd"?"InternetGatewayDevice.LANDevice."+hostInterfaceIndex+".Hosts":"Device.Hosts";
  paths=[root+".HostNumberOfEntries"];
  for(let index=1;index<=hostCount;index++)for(const field of ["HostName","IPAddress","MACAddress","Active","InterfaceType"])paths.push(root+".Host."+index+"."+field);
 }
 return '<?xml version="1.0" encoding="UTF-8"?>'+'<soap-env:Envelope xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="'+cwmpNamespace+'"><soap-env:Header><cwmp:ID soap-env:mustUnderstand="1">'+cwmpId+'</cwmp:ID></soap-env:Header><soap-env:Body><cwmp:GetParameterValues><ParameterNames xmlns:soap-enc="http://schemas.xmlsoap.org/soap/encoding/" xmlns:xsd="http://www.w3.org/2001/XMLSchema" soap-enc:arrayType="xsd:string['+paths.length+']">'+paths.map(path=>'<string>'+path+'</string>').join('')+'</ParameterNames><ParameterKey>RouterGuardReadOnlyInfo</ParameterKey></cwmp:GetParameterValues></soap-env:Body></soap-env:Envelope>';
}
export function readCwmpHeaderId(xml) {
  if (typeof xml !== "string" || xml.length > 65536) throw new Error("invalid_cwmp_xml");
  const safeXml = stripAndValidateXmlComments(xml);
  if (/<!/i.test(safeXml)) throw new Error("invalid_cwmp_xml");
  let rootName;
  try { rootName = validateXmlStructure(safeXml); } catch { throw new Error("invalid_cwmp_xml"); }
  if (!/^(?:[A-Za-z0-9_.-]+:)?Envelope$/.test(rootName)) throw new Error("invalid_cwmp_xml");
  const rootPrefix = rootName.includes(":") ? rootName.slice(0, rootName.indexOf(":")) : "";
  const rootTagMatch = safeXml.match(new RegExp("<" + rootName + "\\b((?:\"[^\"]*\"|'[^']*'|[^>])*)>"));
  const rootAttributes = rootTagMatch?.[1] || "";
  const namespaceMap = new Map();
  const collectNamespaces = (attributes) => {
    for (const match of attributes.matchAll(/(?:^|\s)(xmlns(?::([A-Za-z0-9_.-]+))?)\s*=\s*(["'])(.*?)\3/g)) {
      namespaceMap.set(match[2] || "", decodeXmlAttributeValue(match[4]));
    }
  };
  collectNamespaces(rootAttributes);
  if (namespaceMap.get(rootPrefix) !== "http://schemas.xmlsoap.org/soap/envelope/") throw new Error("invalid_cwmp_xml");
  const allHeaders = [...safeXml.matchAll(/<((?:[A-Za-z0-9_.-]+:)?Header)(\s+(?:"[^"]*"|'[^']*'|[^>])*)?>([\s\S]*?)<\/\1\s*>/g)];
  const envelopeRoots = readDirectXmlChildren(safeXml)
    .filter((child) => xmlLocalName(child.name) === "Envelope");
  if (envelopeRoots.length !== 1) throw new Error("invalid_cwmp_xml");
  const directHeaders = readDirectXmlChildren(envelopeRoots[0].content)
    .filter((child) => xmlLocalName(child.name) === "Header");
  if (allHeaders.length !== 1 || directHeaders.length !== 1) throw new Error("invalid_cwmp_xml");
  const headerName = directHeaders[0].name;
  const headerPrefix = headerName.includes(":") ? headerName.slice(0, headerName.indexOf(":")) : "";
  const headerAttributes = allHeaders[0][2] || "";
  collectNamespaces(headerAttributes);
  if (namespaceMap.get(headerPrefix) !== "http://schemas.xmlsoap.org/soap/envelope/") throw new Error("invalid_cwmp_xml");
  const allIdTags = [...directHeaders[0].content.matchAll(/<((?:[A-Za-z0-9_.-]+:)?ID)(\s+(?:"[^"]*"|'[^']*'|[^>])*)?(?:\/>|>)/g)];
  const directIds = readDirectXmlChildren(directHeaders[0].content)
    .filter((child) => xmlLocalName(child.name) === "ID");
  if (allIdTags.length !== 1 || directIds.length !== 1) throw new Error("invalid_cwmp_xml");
  const idMatch = directHeaders[0].content.match(/<((?:[A-Za-z0-9_.-]+:)?ID)(\s+(?:"[^"]*"|'[^']*'|[^>])*)?>([\s\S]*?)<\/\1\s*>/);
  if (!idMatch) throw new Error("invalid_cwmp_xml");
  const idName = directIds[0].name;
  const idPrefix = idName.includes(":") ? idName.slice(0, idName.indexOf(":")) : "";
  collectNamespaces(idMatch[2] || "");
  if (!idPrefix || !/^urn:dslforum-org:cwmp-1-[0-3]$/.test(namespaceMap.get(idPrefix) || "")) throw new Error("invalid_cwmp_xml");
  const idAttributes = [...(idMatch[2] || "").matchAll(/(?:^|\s)([A-Za-z_][A-Za-z0-9_.:-]*)\s*=\s*(["'])(.*?)\2/g)];
  const mustUnderstandAttributes = idAttributes.filter((attribute) => {
    const separator = attribute[1].indexOf(":");
    if (separator < 0 || attribute[1].slice(separator + 1) !== "mustUnderstand") return false;
    return namespaceMap.get(attribute[1].slice(0, separator)) === "http://schemas.xmlsoap.org/soap/envelope/";
  });
  if (mustUnderstandAttributes.length !== 1 || decodeXmlAttributeValue(mustUnderstandAttributes[0][3]) !== "1") {
    throw new Error("invalid_cwmp_xml");
  }
  const id = decodeXmlText(idMatch[3]);
  if (!id || id.length > 128) throw new Error("invalid_cwmp_xml");
  return id;
}
export function buildInformResponse(cwmpId, cwmpNamespace) {
  if (typeof cwmpId !== "string" || !cwmpId || cwmpId.length > 128 ||
    !Array.from(cwmpId).every((character) => isValidXmlCharacter(character.codePointAt(0))) ||
    !/^urn:dslforum-org:cwmp-1-[0-3]$/.test(cwmpNamespace)) throw new Error("invalid_cwmp_response_header");
  const safeId = cwmpId.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    '<soap-env:Envelope xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="' + cwmpNamespace + '">' +
    '<soap-env:Header><cwmp:ID soap-env:mustUnderstand="1">' + safeId + '</cwmp:ID></soap-env:Header>' +
    '<soap-env:Body><cwmp:InformResponse><MaxEnvelopes>1</MaxEnvelopes></cwmp:InformResponse></soap-env:Body></soap-env:Envelope>';
}
export function cwmpUnauthorizedResponse() {
  return new Response("Unauthorized", { status: 401, headers: {
    "www-authenticate": 'Basic realm="RouterGuard CWMP ACS", charset="UTF-8"',
    "cache-control": "no-store", "content-type": "text/plain; charset=utf-8"
  }});
}
