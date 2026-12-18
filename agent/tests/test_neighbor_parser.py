import unittest
from app.main import _ipv4, _mac

class NeighborParserTests(unittest.TestCase):
    def test_ipv4_validation(self):
        self.assertTrue(_ipv4('192.168.1.1'))
        self.assertFalse(_ipv4('999.1.1.1'))
        self.assertFalse(_ipv4('router.local'))

    def test_mac_validation(self):
        self.assertTrue(_mac('a4:5e:60:00:00:21'))
        self.assertTrue(_mac('A4-5E-60-00-00-21'))
        self.assertFalse(_mac('not-a-mac'))

if __name__ == '__main__':
    unittest.main()


class LocalhostBoundaryTests(unittest.TestCase):
    def test_loopback_request_requires_loopback_client_and_host(self):
        from starlette.requests import Request
        from app.main import _is_loopback_request

        def make_request(client_host, request_host):
            scope = {
                "type": "http",
                "http_version": "1.1",
                "method": "GET",
                "scheme": "http",
                "path": "/health",
                "raw_path": b"/health",
                "query_string": b"",
                "headers": [(b"host", request_host.encode())],
                "client": (client_host, 12345),
                "server": ("127.0.0.1", 8765),
            }
            return Request(scope)

        self.assertTrue(_is_loopback_request(make_request("127.0.0.1", "127.0.0.1:8765")))
        self.assertTrue(_is_loopback_request(make_request("::1", "localhost:8765")))
        self.assertFalse(_is_loopback_request(make_request("192.168.1.20", "127.0.0.1:8765")))
        self.assertFalse(_is_loopback_request(make_request("127.0.0.1", "example.com")))
