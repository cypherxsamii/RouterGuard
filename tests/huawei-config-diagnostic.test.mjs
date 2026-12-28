import test from "node:test";
import assert from "node:assert/strict";
import {inspectHuaweiConfigText} from "../src/huaweiConfigDiagnostic.mjs";

const xml = (attributes) => `<?xml version="1.0"?><InternetGatewayDevice><ManagementServer ${attributes}/></InternetGatewayDevice>`;

test("Huawei config inspection extracts safe CWMP fields without exposing the ACS URL", () => {
  const result = inspectHuaweiConfigText(xml('EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="43200" URL="https://private.example/acs"'));
  assert.equal(result.cwmp, "enabled");
  assert.equal(result.periodicInform, "enabled");
  assert.equal(result.periodicInformIntervalSeconds, 43200);
  assert.equal(result.acsUrlConfigured, true);
  assert.equal(result.connectionReady, true);
  assert.equal(JSON.stringify(result).includes("private.example"), false);
});

test("CWMP auxiliary credentials and connection-request fields are exposed only as booleans", () => {
  const result = inspectHuaweiConfigText(xml('EnableCWMP="0" PeriodicInformEnable="1" PeriodicInformInterval="43200" URL="" Username="acs-user" Password="secret-value" ConnectionRequestURL="" ConnectionRequestUsername="cr-user" ConnectionRequestPassword="cr-secret" STUNEnable="0"'));
  assert.equal(result.acsUsernameConfigured, true);
  assert.equal(result.acsPasswordConfigured, true);
  assert.equal(result.connectionRequestUrlConfigured, false);
  assert.equal(result.connectionRequestCredentialsConfigured, true);
  assert.equal(result.stun, "disabled");
  const serialized = JSON.stringify(result);
  for (const secret of ["acs-user", "secret-value", "cr-user", "cr-secret"]) assert.equal(serialized.includes(secret), false);
});

test("disabled CWMP never reports the backup as connection-ready", () => {
  const result = inspectHuaweiConfigText(xml('EnableCWMP="0" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"'));
  assert.equal(result.connectionReady, false);
});

test("disabled Periodic Inform never reports the backup as connection-ready", () => {
  const result = inspectHuaweiConfigText(xml('EnableCWMP="1" PeriodicInformEnable="0" PeriodicInformInterval="600" URL="https://private.example/acs"'));
  assert.equal(result.connectionReady, false);
  assert.ok(result.warnings.some((warning) => warning.includes("Periodic Inform")));
});

test("missing ACS URL or invalid interval never reports the backup as connection-ready", () => {
  const noUrl = inspectHuaweiConfigText(xml('EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL=""'));
  const noInterval = inspectHuaweiConfigText(xml('EnableCWMP="1" PeriodicInformEnable="1" URL="https://private.example/acs"'));
  assert.equal(noUrl.connectionReady, false);
  assert.equal(noInterval.connectionReady, false);
});

test("Huawei config inspection handles child elements and empty ACS URL", () => {
  const source = "<InternetGatewayDevice><ManagementServer><EnableCWMP>1</EnableCWMP><PeriodicInformEnable>1</PeriodicInformEnable><PeriodicInformInterval>600</PeriodicInformInterval><URL></URL></ManagementServer></InternetGatewayDevice>";
  const result = inspectHuaweiConfigText(source);
  assert.equal(result.cwmp, "enabled");
  assert.equal(result.periodicInform, "enabled");
  assert.equal(result.periodicInformIntervalSeconds, 600);
  assert.equal(result.acsUrlConfigured, false);
  assert.equal(result.connectionReady, false);
});

test("unsupported XML and entity declarations fail closed", () => {
  assert.throws(() => inspectHuaweiConfigText("<router/>"), /does not look like/);
  assert.throws(() => inspectHuaweiConfigText("<!DOCTYPE x [<!ENTITY a 'x'>]><InternetGatewayDevice/>"), /DTD\/entity/);
});

test("missing ManagementServer is not treated as ready", () => {
  assert.throws(() => inspectHuaweiConfigText("<InternetGatewayDevice></InternetGatewayDevice>"), /ManagementServer/);
});

test("unknown booleans and invalid intervals remain unknown", () => {
  const result = inspectHuaweiConfigText(xml('EnableCWMP="maybe" PeriodicInformEnable="1" PeriodicInformInterval="-1"'));
  assert.equal(result.cwmp, "unknown");
  assert.equal(result.periodicInformIntervalSeconds, null);
  assert.equal(result.connectionReady, false);
});

test("malformed and truncated XML exports fail closed", () => {
  assert.throws(() => inspectHuaweiConfigText("<InternetGatewayDevice><ManagementServer EnableCWMP=\"1\"/>"), /incomplete|mismatched|malformed/i);
  assert.throws(() => inspectHuaweiConfigText("<InternetGatewayDevice><ManagementServer></InternetGatewayDevice>"), /mismatched/i);
  assert.throws(() => inspectHuaweiConfigText("<InternetGatewayDevice/><InternetGatewayDevice/>"), /multiple root/i);
});

test("duplicate ManagementServer sections are rejected as ambiguous", () => {
  const source = "<InternetGatewayDevice><ManagementServer EnableCWMP=\"1\"/><ManagementServer EnableCWMP=\"0\"/></InternetGatewayDevice>";
  assert.throws(() => inspectHuaweiConfigText(source), /Multiple ManagementServer/);
});

test("local file inspection accepts a valid file without uploading it", async () => {
  const source = xml('EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"');
  const result = await (await import("../src/huaweiConfigDiagnostic.mjs")).inspectHuaweiConfigFile({
    size: new TextEncoder().encode(source).byteLength,
    text: async () => source
  });
  assert.equal(result.connectionReady, true);
  assert.equal(result.acsUrlConfigured, true);
  assert.equal(JSON.stringify(result).includes("private.example"), false);
});

test("local file inspection rejects oversized and invalid file objects", async () => {
  const {inspectHuaweiConfigFile} = await import("../src/huaweiConfigDiagnostic.mjs");
  await assert.rejects(() => inspectHuaweiConfigFile({size: 5 * 1024 * 1024 + 1, text: async () => ""}), /5 MB/);
  await assert.rejects(() => inspectHuaweiConfigFile({size: 1}), /Select a configuration XML file/);
});


test("malformed, duplicate, unquoted and invalid-entity attributes fail closed", () => {
  assert.throws(() => inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP=1/></InternetGatewayDevice>'), /malformed or unquoted attribute/i);
  assert.throws(() => inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="1" EnableCWMP="0"/></InternetGatewayDevice>'), /duplicate attribute/i);
  assert.throws(() => inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="1 &bogus;"/></InternetGatewayDevice>'), /invalid entity reference/i);
  assert.throws(() => inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="1"></ManagementServer bad></InternetGatewayDevice>'), /invalid closing tag/i);
});

test("invalid XML numeric character references and literal control characters are rejected", () => {
  for (const reference of ["&#0;", "&#x1F;", "&#xD800;", "&#xFFFE;", "&#x110000;"]) {
    assert.throws(
      () => inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="1" URL="' + reference + '"/></InternetGatewayDevice>'),
      /invalid entity reference/i
    );
  }
  const controlCharacter = String.fromCharCode(1);
  assert.throws(
    () => inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="1" URL="' + controlCharacter + '"/></InternetGatewayDevice>'),
    /invalid entity reference/i
  );
});

test("well-formed namespaced attributes and standard XML entities remain accepted", () => {
  const result = inspectHuaweiConfigText('<InternetGatewayDevice xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><ManagementServer EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://acs.example/a&amp;b"/></InternetGatewayDevice>');
  assert.equal(result.connectionReady, true);
  assert.equal(JSON.stringify(result).includes("acs.example"), false);
});


test("commented-out and CDATA ManagementServer markup is never treated as live configuration", () => {
  const source = '<InternetGatewayDevice><!-- <ManagementServer EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://fake.example/"/> --><ManagementServer EnableCWMP="0" PeriodicInformEnable="0" PeriodicInformInterval="600" URL=""/></InternetGatewayDevice>';
  const result = inspectHuaweiConfigText(source);
  assert.equal(result.cwmp, "disabled");
  assert.equal(result.connectionReady, false);
  const cdata = '<InternetGatewayDevice><![CDATA[<ManagementServer EnableCWMP="1"/>]]><ManagementServer EnableCWMP="0" PeriodicInformEnable="0" PeriodicInformInterval="600" URL=""/></InternetGatewayDevice>';
  const cdataResult = inspectHuaweiConfigText(cdata);
  assert.equal(cdataResult.cwmp, "disabled");
  assert.equal(cdataResult.connectionReady, false);
});

test("malformed XML comments are rejected instead of silently stripped", () => {
  const source = '<InternetGatewayDevice><!-- malformed -- comment --><ManagementServer EnableCWMP="1"/></InternetGatewayDevice>';
  assert.throws(() => inspectHuaweiConfigText(source), /malformed/i);
});


test("literal XML-forbidden control characters are rejected in comments and CDATA", () => {
  const controlCharacter = String.fromCharCode(1);
  const comment = '<InternetGatewayDevice><!-- diagnostic ' + controlCharacter + ' text --><ManagementServer EnableCWMP="1"/></InternetGatewayDevice>';
  const cdata = '<InternetGatewayDevice><![CDATA[diagnostic ' + controlCharacter + ' text]]><ManagementServer EnableCWMP="1"/></InternetGatewayDevice>';
  assert.throws(() => inspectHuaweiConfigText(comment), /invalid XML character/i);
  assert.throws(() => inspectHuaweiConfigText(cdata), /invalid XML character/i);
});

test("CDATA terminator is rejected in ordinary XML character data", () => {
  const source = "<InternetGatewayDevice><ManagementServer EnableCWMP=\"1\"/>text]]>outside</InternetGatewayDevice>";
  assert.throws(() => inspectHuaweiConfigText(source), /malformed/i);
});


test("UTF-8 BOM at the start of a Huawei XML export is accepted", () => {
  const source = "\uFEFF" + xml('EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"');
  const result = inspectHuaweiConfigText(source);
  assert.equal(result.connectionReady, true);
  assert.equal(result.acsUrlConfigured, true);
  assert.equal(JSON.stringify(result).includes("private.example"), false);
});


test("malformed and unsupported XML declarations are rejected", () => {
  for (const declaration of [
    '<?xml version="1.1"?>',
    '<?xml garbage?>',
    '<?xml version="1.0" encoding="ISO-8859-1"?>',
    '<?xml version="1.0" standalone="maybe"?>'
  ]) {
    assert.throws(
      () => inspectHuaweiConfigText(declaration + '<InternetGatewayDevice><ManagementServer EnableCWMP="1"/></InternetGatewayDevice>'),
      /malformed or unsupported XML declaration/i
    );
  }
});

test("supported UTF-8 XML declarations remain accepted", () => {
  const source = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><InternetGatewayDevice><ManagementServer EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"/></InternetGatewayDevice>';
  const result = inspectHuaweiConfigText(source);
  assert.equal(result.connectionReady, true);
  assert.equal(JSON.stringify(result).includes("private.example"), false);
});

test("XML names and predefined entity references remain case-sensitive", () => {
  assert.throws(
    () => inspectHuaweiConfigText('<InternetGatewayDevice><managementserver EnableCWMP="1"/></InternetGatewayDevice>'),
    /ManagementServer/
  );
  const wrongCaseField = inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer enablecwmp="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"/></InternetGatewayDevice>');
  assert.equal(wrongCaseField.cwmp, "unknown");
  assert.equal(wrongCaseField.connectionReady, false);
  for (const entity of ["&AMP;", "&Lt;", "&#X41;"]) {
    assert.throws(
      () => inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="1" URL="' + entity + '"/></InternetGatewayDevice>'),
      /invalid entity reference/i
    );
  }
});

test("uppercase hexadecimal digits remain valid in XML numeric references", () => {
  const result = inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="1" URL="https://private.example/&#x3F;"/></InternetGatewayDevice>');
  assert.equal(result.acsUrlConfigured, true);
  assert.equal(JSON.stringify(result).includes("private.example"), false);
});

test("XML declaration keywords and standalone values use required lowercase spelling", () => {
  for (const declaration of [
    '<?XML version="1.0"?>',
    '<?xml VERSION="1.0"?>',
    '<?xml version="1.0" standalone="YES"?>'
  ]) {
    assert.throws(
      () => inspectHuaweiConfigText(declaration + '<InternetGatewayDevice><ManagementServer EnableCWMP="1"/></InternetGatewayDevice>'),
      /malformed or unsupported XML declaration/i
    );
  }
});

test("UTF-8 encoding name is accepted case-insensitively", () => {
  const source = '<?xml version="1.0" encoding="utf-8"?><InternetGatewayDevice><ManagementServer EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"/></InternetGatewayDevice>';
  const result = inspectHuaweiConfigText(source);
  assert.equal(result.connectionReady, true);
  assert.equal(JSON.stringify(result).includes("private.example"), false);
});


test("XML attributes must be separated by whitespace", () => {
  assert.throws(
    () => inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="1"PeriodicInformEnable="1"/></InternetGatewayDevice>'),
    /malformed or unquoted attribute/i
  );
  const valid = inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"/></InternetGatewayDevice>');
  assert.equal(valid.cwmp, "enabled");
  assert.equal(valid.periodicInform, "enabled");
});


test("XML closing tags do not allow whitespace after the element name", () => {
  assert.throws(
    () => inspectHuaweiConfigText("<InternetGatewayDevice><ManagementServer EnableCWMP=\"1\"/></InternetGatewayDevice >"),
    /invalid closing tag/i
  );
  assert.throws(
    () => inspectHuaweiConfigText("<InternetGatewayDevice><ManagementServer EnableCWMP=\"1\"/></InternetGatewayDevice   >"),
    /invalid closing tag/i
  );
  const valid = inspectHuaweiConfigText("<InternetGatewayDevice><ManagementServer EnableCWMP=\"1\"/></InternetGatewayDevice>");
  assert.equal(valid.cwmp, "enabled");
});


test("XML comments cannot end with a hyphen before the closing delimiter", () => {
  const invalid = "<InternetGatewayDevice><!-- trailing hyphen ---><ManagementServer EnableCWMP=\"1\"/></InternetGatewayDevice>";
  assert.throws(() => inspectHuaweiConfigText(invalid), /malformed/i);
  const valid = "<InternetGatewayDevice><!-- valid comment --><ManagementServer EnableCWMP=\"1\"/></InternetGatewayDevice>";
  assert.equal(inspectHuaweiConfigText(valid).cwmp, "enabled");
});


test("XML attribute syntax accepts only XML whitespace characters", () => {
  for (const whitespace of ["\v", "\f", "\u00a0"]) {
    const invalidSeparator = '<InternetGatewayDevice><ManagementServer EnableCWMP="1"' + whitespace + 'PeriodicInformEnable="1"/></InternetGatewayDevice>';
    assert.throws(() => inspectHuaweiConfigText(invalidSeparator), /malformed or unquoted attribute|invalid XML character/i);
    const invalidAroundEquals = '<InternetGatewayDevice><ManagementServer EnableCWMP' + whitespace + '="1"/></InternetGatewayDevice>';
    assert.throws(() => inspectHuaweiConfigText(invalidAroundEquals), /malformed or unquoted attribute|invalid XML character/i);
  }
  const valid = inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="1"\tPeriodicInformEnable\n=\r"1"/></InternetGatewayDevice>');
  assert.equal(valid.cwmp, "enabled");
  assert.equal(valid.periodicInform, "enabled");
});

test("XML declarations accept only the four XML whitespace characters", () => {
  for (const whitespace of ["\v", "\f", "\u00a0"]) {
    const afterTarget = '<?xml' + whitespace + 'version="1.0"?><InternetGatewayDevice><ManagementServer EnableCWMP="1"/></InternetGatewayDevice>';
    const aroundEquals = '<?xml version' + whitespace + '="1.0"?><InternetGatewayDevice><ManagementServer EnableCWMP="1"/></InternetGatewayDevice>';
    const betweenFields = '<?xml version="1.0"' + whitespace + 'encoding="UTF-8"?><InternetGatewayDevice><ManagementServer EnableCWMP="1"/></InternetGatewayDevice>';
    for (const source of [afterTarget, aroundEquals, betweenFields]) {
      assert.throws(() => inspectHuaweiConfigText(source), /malformed or unsupported XML declaration|invalid XML character/i);
    }
  }
  const valid = inspectHuaweiConfigText('<?xml\tversion\n=\r"1.0"\tencoding = "UTF-8"?><InternetGatewayDevice><ManagementServer EnableCWMP="1"/></InternetGatewayDevice>');
  assert.equal(valid.cwmp, "enabled");
});

test("nested ManagementServer sections are rejected instead of being treated as the router management object", () => {
  const nested = '<InternetGatewayDevice><DeviceInfo><ManagementServer EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://fake.example/acs"/></DeviceInfo></InternetGatewayDevice>';
  assert.throws(() => inspectHuaweiConfigText(nested), /ManagementServer section must be a direct child/i);
  const direct = '<InternetGatewayDevice><ManagementServer EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://real.example/acs"/></InternetGatewayDevice>';
  assert.equal(inspectHuaweiConfigText(direct).connectionReady, true);
});

test("XML field normalization trims only XML whitespace and rejects NBSP outside the document element", () => {
  const padded = inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="\t1\r" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"/></InternetGatewayDevice>');
  assert.equal(padded.cwmp, "enabled");
  const nonBreakingSpaceValue = inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="\u00a01\u00a0" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"/></InternetGatewayDevice>');
  assert.equal(nonBreakingSpaceValue.cwmp, "unknown");
  assert.equal(nonBreakingSpaceValue.connectionReady, false);
  assert.throws(
    () => inspectHuaweiConfigText('\u00a0<InternetGatewayDevice><ManagementServer EnableCWMP="1"/></InternetGatewayDevice>'),
    /malformed/i
  );
});


test("numeric XML character references are decoded in Huawei attribute and element values", () => {
  const attribute = inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="&#49;" PeriodicInformEnable="&#x31;" PeriodicInformInterval="&#54;&#48;&#48;" URL="https://private.example/&#x61;cs"/></InternetGatewayDevice>');
  assert.equal(attribute.cwmp, "enabled");
  assert.equal(attribute.periodicInform, "enabled");
  assert.equal(attribute.periodicInformIntervalSeconds, 600);
  assert.equal(attribute.acsUrlConfigured, true);
  assert.equal(JSON.stringify(attribute).includes("private.example"), false);

  const elements = inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer><EnableCWMP>&#49;</EnableCWMP><PeriodicInformEnable>&#x31;</PeriodicInformEnable><PeriodicInformInterval>&#54;&#48;&#48;</PeriodicInformInterval><URL>https://private.example/&#x61;cs</URL></ManagementServer></InternetGatewayDevice>');
  assert.equal(elements.cwmp, "enabled");
  assert.equal(elements.periodicInform, "enabled");
  assert.equal(elements.periodicInformIntervalSeconds, 600);
  assert.equal(elements.acsUrlConfigured, true);
  assert.equal(JSON.stringify(elements).includes("private.example"), false);
});


test("XML entity decoding is single-pass and never reinterprets escaped numeric references", () => {
  const attribute = inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="&amp;#49;" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"/></InternetGatewayDevice>');
  assert.equal(attribute.cwmp, "unknown");
  assert.equal(attribute.connectionReady, false);

  const hexadecimal = inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer EnableCWMP="&amp;#x31;" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"/></InternetGatewayDevice>');
  assert.equal(hexadecimal.cwmp, "unknown");
  assert.equal(hexadecimal.connectionReady, false);

  const element = inspectHuaweiConfigText('<InternetGatewayDevice><ManagementServer><EnableCWMP>&amp;#49;</EnableCWMP><PeriodicInformEnable>1</PeriodicInformEnable><PeriodicInformInterval>600</PeriodicInformInterval><URL>https://private.example/acs</URL></ManagementServer></InternetGatewayDevice>');
  assert.equal(element.cwmp, "unknown");
  assert.equal(element.connectionReady, false);
});


test("Huawei ManagementServer fields are read only from direct text-only child elements", () => {
  const nestedOnly = '<InternetGatewayDevice><ManagementServer><DeviceInfo><EnableCWMP>1</EnableCWMP><PeriodicInformEnable>1</PeriodicInformEnable><PeriodicInformInterval>600</PeriodicInformInterval><URL>https://fake.example/acs</URL></DeviceInfo></ManagementServer></InternetGatewayDevice>';
  const nestedResult = inspectHuaweiConfigText(nestedOnly);
  assert.equal(nestedResult.cwmp, "unknown");
  assert.equal(nestedResult.periodicInform, "unknown");
  assert.equal(nestedResult.periodicInformIntervalSeconds, null);
  assert.equal(nestedResult.acsUrlConfigured, false);
  assert.equal(nestedResult.connectionReady, false);

  const directWins = '<InternetGatewayDevice><ManagementServer><DeviceInfo><EnableCWMP>1</EnableCWMP></DeviceInfo><EnableCWMP>0</EnableCWMP><PeriodicInformEnable>1</PeriodicInformEnable><PeriodicInformInterval>600</PeriodicInformInterval><URL>https://real.example/acs</URL></ManagementServer></InternetGatewayDevice>';
  const directResult = inspectHuaweiConfigText(directWins);
  assert.equal(directResult.cwmp, "disabled");
  assert.equal(directResult.connectionReady, false);

  const nestedValue = '<InternetGatewayDevice><ManagementServer><EnableCWMP><Value>1</Value></EnableCWMP><PeriodicInformEnable>1</PeriodicInformEnable><PeriodicInformInterval>600</PeriodicInformInterval><URL>https://fake.example/acs</URL></ManagementServer></InternetGatewayDevice>';
  const nestedValueResult = inspectHuaweiConfigText(nestedValue);
  assert.equal(nestedValueResult.cwmp, "unknown");
  assert.equal(nestedValueResult.connectionReady, false);
});


test("Huawei ManagementServer attribute lookup ignores field-like text inside another quoted attribute", () => {
  const misleading = `<InternetGatewayDevice><ManagementServer Note=" EnableCWMP='1' PeriodicInformEnable='1' PeriodicInformInterval='600' URL='https://fake.example/acs'"/></InternetGatewayDevice>`;
  const result = inspectHuaweiConfigText(misleading);
  assert.equal(result.cwmp, "unknown");
  assert.equal(result.periodicInform, "unknown");
  assert.equal(result.periodicInformIntervalSeconds, null);
  assert.equal(result.acsUrlConfigured, false);
  assert.equal(result.connectionReady, false);
});

test("real Huawei ManagementServer attributes are parsed after unrelated quoted attribute content", () => {
  const source = `<InternetGatewayDevice><ManagementServer Note="EnableCWMP='0'" EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://real.example/acs"/></InternetGatewayDevice>`;
  const result = inspectHuaweiConfigText(source);
  assert.equal(result.cwmp, "enabled");
  assert.equal(result.periodicInform, "enabled");
  assert.equal(result.periodicInformIntervalSeconds, 600);
  assert.equal(result.connectionReady, true);
});


test("XML greater-than characters inside quoted attributes do not terminate markup", () => {
  const source = '<InternetGatewayDevice Note="a > b"><ManagementServer Note="threshold > limit" EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"/></InternetGatewayDevice>';
  const result = inspectHuaweiConfigText(source);
  assert.equal(result.cwmp, "enabled");
  assert.equal(result.periodicInform, "enabled");
  assert.equal(result.periodicInformIntervalSeconds, 600);
  assert.equal(result.connectionReady, true);
  assert.equal(JSON.stringify(result).includes("private.example"), false);

  const elements = '<InternetGatewayDevice><ManagementServer><Other Note="a > b">ignored</Other><EnableCWMP>1</EnableCWMP><PeriodicInformEnable>1</PeriodicInformEnable><PeriodicInformInterval>600</PeriodicInformInterval><URL>https://private.example/acs</URL></ManagementServer></InternetGatewayDevice>';
  const elementResult = inspectHuaweiConfigText(elements);
  assert.equal(elementResult.cwmp, "enabled");
  assert.equal(elementResult.connectionReady, true);
});
