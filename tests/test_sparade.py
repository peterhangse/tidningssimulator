"""Prov av Flask-servern. Kör: python -m unittest discover tests"""
import json
import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app as simulator  # noqa: E402


class SparadeProv(unittest.TestCase):
    def setUp(self):
        mapp = tempfile.TemporaryDirectory()
        self.addCleanup(mapp.cleanup)
        lapp = mock.patch.object(simulator, "SAVED_DIR", mapp.name)
        lapp.start()
        self.addCleanup(lapp.stop)
        for i in range(5):
            fil = os.path.join(mapp.name, f"Grupp{i}.json")
            with open(fil, "w", encoding="utf-8") as f:
                json.dump({"groupName": f"Grupp {i}", "slots": {"puff1": str(i)}}, f)
            os.utime(fil, (1000 + i, 1000 + i))
        self.klient = simulator.app.test_client()

    def namn(self, adress):
        return [f["groupName"] for f in self.klient.get(adress).json]

    def test_utan_antal_kommer_alla_nyast_forst(self):
        self.assertEqual(self.namn("/list-saved"), [f"Grupp {i}" for i in (4, 3, 2, 1, 0)])

    def test_antal_och_fore_ger_en_omgang_i_taget(self):
        forsta = self.klient.get("/list-saved?antal=2").json
        self.assertEqual([f["groupName"] for f in forsta], ["Grupp 4", "Grupp 3"])
        self.assertEqual(self.namn(f"/list-saved?antal=2&fore={forsta[-1]['mtime']}"), ["Grupp 2", "Grupp 1"])

    def test_bara_filerna_i_omgangen_oppnas(self):
        with mock.patch.object(simulator.json, "load", side_effect=json.load) as las:
            self.namn("/list-saved?antal=2")
        self.assertEqual(las.call_count, 2)

    def test_en_trasig_fil_stoppar_inte_listan(self):
        with open(os.path.join(simulator.SAVED_DIR, "Grupp2.json"), "w") as f:
            f.write("{")
        self.assertIn("Okänd", self.namn("/list-saved"))
        self.assertEqual(len(self.namn("/list-saved")), 5)


if __name__ == "__main__":
    unittest.main()
