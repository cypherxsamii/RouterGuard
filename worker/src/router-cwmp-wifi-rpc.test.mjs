import test from "node:test";
import assert from "node:assert/strict";
import { buildGetParameterValuesRequest, parseCwmpParameterValuesResponse } from "./router-cwmp.mjs";

const response = entries => "<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body><GetParameterValuesResponse xmlns=\"urn:dslforum-org:cwmp-1-0\"><ParameterList>"+entries+"</ParameterList></GetParameterValuesResponse></soap:Body></soap:Envelope>";
const entry = (name,value) => "<ParameterValueStruct><Name>"+name+"</Name><Value>"+value+"</Value></ParameterValueStruct>";

test("builds a bounded read-only TR-181 Wi-Fi count request", () => {
  const xml=buildGetParameterValuesRequest("rg-12345678","urn:dslforum-org:cwmp-1-0","device2","wifi");
  for(const path of ["Device.WiFi.RadioNumberOfEntries","Device.WiFi.SSIDNumberOfEntries","Device.WiFi.AccessPointNumberOfEntries"])assert.ok(xml.includes("<string>"+path+"</string>"));
  assert.equal((xml.match(/<string>/g)||[]).length,3);
  assert.ok(!/Password|Passphrase|PreSharedKey|SetParameterValues/i.test(xml));
  const legacy=buildGetParameterValuesRequest("rg-12345678","urn:dslforum-org:cwmp-1-0","igd","wifi");
  assert.ok(legacy.includes("<string>InternetGatewayDevice.LANDevice.1.WLANConfigurationNumberOfEntries</string>"));
  assert.equal((legacy.match(/<string>/g)||[]).length,1);
  assert.ok(!legacy.includes("Device.WiFi"));
});

test("parses allowlisted TR-181 Wi-Fi counts and safe metadata while excluding key material", () => {
  const xml=response(
    entry("Device.WiFi.RadioNumberOfEntries","2")+
    entry("Device.WiFi.SSIDNumberOfEntries","4")+
    entry("Device.WiFi.AccessPointNumberOfEntries","4")+
    entry("Device.WiFi.AccessPoint.1.Security.KeyPassphrase","must-not-be-returned")
  );
  assert.deepEqual(parseCwmpParameterValuesResponse(xml,"wifi"),{
    "Device.WiFi.RadioNumberOfEntries":"2",
    "Device.WiFi.SSIDNumberOfEntries":"4",
    "Device.WiFi.AccessPointNumberOfEntries":"4"
  });
  assert.deepEqual(parseCwmpParameterValuesResponse(response(entry("Device.WiFi.Radio.1.Channel","6")),"wifi"),{"Device.WiFi.Radio.1.Channel":"6"});
  assert.deepEqual(parseCwmpParameterValuesResponse(response(entry("Device.WiFi.SSID.1.Enable","true")+entry("Device.WiFi.AccessPoint.1.Status","Up")+entry("Device.WiFi.AccessPoint.1.Security.KeyPassphrase","secret")),"wifi"),{"Device.WiFi.SSID.1.Enable":"true","Device.WiFi.AccessPoint.1.Status":"Up"});
  assert.deepEqual(parseCwmpParameterValuesResponse(response(entry("Device.WiFi.Radio.9.Channel","44")+entry("Device.WiFi.SSID.33.Status","Up")),"wifi"),{});
  assert.deepEqual(parseCwmpParameterValuesResponse(response(entry("InternetGatewayDevice.LANDevice.1.WLANConfigurationNumberOfEntries","8")),"wifi"),{
    "InternetGatewayDevice.LANDevice.1.WLANConfigurationNumberOfEntries":"8"
  });
});
