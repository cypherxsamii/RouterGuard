import test from "node:test";
import assert from "node:assert/strict";
import {
  parseCwmpFaultResponse,
  parseCwmpParameterValuesResponse,
  readCwmpHeaderId
} from "./router-cwmp.mjs";

const soapNamespace = "http://schemas.xmlsoap.org/soap/envelope/";

test("parameter values parser preserves literal CDATA characters", () => {
  const xml = `<soap:Envelope xmlns:soap="${soapNamespace}"><soap:Body>
    <GetParameterValuesResponse xmlns="urn:dslforum-org:cwmp-1-0"><ParameterList>
      <ParameterValueStruct><Name>Device.DeviceInfo.ModelName</Name><Value><![CDATA[Model <Pro> & Partners]]></Value></ParameterValueStruct>
    </ParameterList></GetParameterValuesResponse>
  </soap:Body></soap:Envelope>`;
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), { model: "Model <Pro> & Partners" });
});

test("fault response parser accepts CDATA in SOAP fault text", () => {
  const xml = `<soap:Envelope xmlns:soap="${soapNamespace}"><soap:Body>
    <soap:Fault>
      <faultcode>soap:Client</faultcode>
      <faultstring><![CDATA[Bad <request> & retry]]></faultstring>
    </soap:Fault>
  </soap:Body></soap:Envelope>`;
  assert.equal(parseCwmpFaultResponse(xml), true);
});

test("header ID parser decodes CDATA as literal ID text", () => {
  const xml = `<soap:Envelope xmlns:soap="${soapNamespace}"><soap:Header>
    <cwmp:ID xmlns:cwmp="urn:dslforum-org:cwmp-1-2" soap:mustUnderstand="1"><![CDATA[request<&>12345678]]></cwmp:ID>
  </soap:Header><soap:Body /></soap:Envelope>`;
  assert.equal(readCwmpHeaderId(xml), "request<&>12345678");
});
