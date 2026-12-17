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
