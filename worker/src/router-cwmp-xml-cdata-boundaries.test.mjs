import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpParameterValuesResponse } from "./router-cwmp.mjs";

function response(value) {
  return `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
    <soap:Body><GetParameterValuesResponse xmlns="urn:dslforum-org:cwmp-1-0">
      <ParameterList><ParameterValueStruct>
        <Name>Device.DeviceInfo.ModelName</Name><Value>${value}</Value>
      </ParameterValueStruct></ParameterList>
    </GetParameterValuesResponse></soap:Body>
  </soap:Envelope>`;
}

test("preserves a CDATA-split ]]> sequence and literal entity-looking text", () => {
  const xml = response("prefix &amp; <![CDATA[<literal> &amp; ]]]]><![CDATA[> suffix]]>");
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), {
    model: "prefix & <literal> &amp; ]]> suffix"
  });
});

test("preserves text around multiple adjacent CDATA sections", () => {
  const xml = response("before<![CDATA[<one>]]><![CDATA[& <two>]]>after");
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), {
    model: "before<one>& <two>after"
  });
});
