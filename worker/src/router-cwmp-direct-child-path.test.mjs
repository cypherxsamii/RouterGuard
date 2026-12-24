import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpFaultResponse } from "./router-cwmp.mjs";

test("SOAP Fault detail descendants do not count as direct Fault fields", () => {
  const xml = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ext="urn:vendor:diagnostics">
    <soap:Body>
      <soap:Fault>
        <faultcode>soap:Server</faultcode>
        <faultstring>Temporary failure</faultstring>
        <detail>
          <ext:Fault>
            <ext:faultstring>Vendor diagnostic text</ext:faultstring>
          </ext:Fault>
        </detail>
      </soap:Fault>
    </soap:Body>
  </soap:Envelope>`;

  assert.throws(() => parseCwmpFaultResponse(xml), /invalid_cwmp_fault_response/);
});

test("nested SOAP Body paths do not satisfy direct Envelope child checks", () => {
  const xml = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ext="urn:vendor:diagnostics">
    <soap:Body>
      <soap:Fault>
        <faultcode>soap:Server</faultcode>
        <faultstring>Temporary failure</faultstring>
        <detail>
          <ext:Envelope>
            <ext:Body>
              <ext:Fault>
                <ext:faultstring>Not a SOAP Fault field</ext:faultstring>
              </ext:Fault>
            </ext:Body>
          </ext:Envelope>
        </detail>
      </soap:Fault>
    </soap:Body>
  </soap:Envelope>`;

  assert.equal(parseCwmpFaultResponse(xml), true);
});
